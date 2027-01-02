"""财报抓取与指标计算（东财 datacenter）。

放在 infra 的原因：本模块只做「取外部数据 + 按市场口径归一」，不含业务决策。
上游字段名、口径差异（A股累计/美股单季/港股半年）全部封闭在此。

三套市场适配器已拆到 financials_a_share / financials_hk / financials_us，
本模块保留 EastMoneyFetcher 门面与通用指标计算，外部依赖的接口不变。
各适配器接收 fetcher 实例，因此测试原有的 session.get / _request patch 点仍有效。
"""

from typing import Dict, Any, List

import requests
from loguru import logger

from app.infra.financials_a_share import fetch_a_share
from app.infra.financials_hk import fetch_hk
from app.infra.financials_us import fetch_us


class EastMoneyFetcher:
    """东方财富财务数据抓取。

    支持 A 股（.SH/.SZ/.BJ）、港股（.HK）和美股（.O/.N 等）。
    不同市场的报表口径不同：
    - A 股：季报为累计口径，需要逐季相减；
    - 美股：接口直接提供单季度数据；
    - 港股：只有年报和中报，按半年度展示。
    """

    DATA_URL = "https://datacenter.eastmoney.com/securities/api/data/v1/get"
    A_SHARE_URL = "https://datacenter.eastmoney.com/securities/api/data/get"

    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update({
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            "Referer": "https://data.eastmoney.com/"
        })

    # ------------------------------------------------------------------
    # 通用工具
    # ------------------------------------------------------------------
    @staticmethod
    def _number(value):
        if value is None:
            return None
        try:
            return float(value)
        except (TypeError, ValueError):
            return None

    @staticmethod
    def _currency_code(value, default="CNY"):
        if value is None:
            return default
        text = str(value).strip().upper()
        mapping = {
            "人民币": "CNY",
            "CNY": "CNY",
            "美元": "USD",
            "USD": "USD",
            "港元": "HKD",
            "港币": "HKD",
            "HKD": "HKD",
        }
        return mapping.get(text, default)

    @staticmethod
    def _quarter_name(quarter):
        return {
            1: "第一季度",
            2: "第二季度",
            3: "第三季度",
            4: "第四季度",
        }.get(quarter, "第%s季度" % quarter)

    def _request(self, report_name, stock_code, page_size=200, extra_filter=""):
        # extra_filter 直接拼接在 SECUCODE 过滤之后，如
        # '(REPORT_TYPE="年报")(STD_ITEM_CODE in (...))'——现金流量表按
        # 报告类型/科目过滤后才能在 pageSize 上限内拿到完整年报序列。
        params = {
            "reportName": report_name,
            "columns": "ALL",
            "filter": '(SECUCODE="%s")%s' % (stock_code, extra_filter),
            "pageNumber": 1,
            "pageSize": page_size,
            "sortColumns": "REPORT_DATE",
            "sortTypes": "-1",
            "source": "F10",
            "client": "PC",
        }
        try:
            resp = self.session.get(self.DATA_URL, params=params, timeout=30)
            if resp.status_code != 200:
                logger.warning("请求 {} 失败，状态码 {}", report_name, resp.status_code)
                return []
            data = resp.json()
            result = data.get("result")
            if isinstance(result, dict):
                return result.get("data") or []
            return []
        except Exception as e:
            logger.error("请求 {} 失败: {}", report_name, e)
            return []

    def _append_period(self, result, label, year, quarter, revenue, gross_profit,
                       net_profit, period_type):
        revenue_f = self._number(revenue)
        if revenue_f is None or revenue_f <= 0:
            return
        gross_profit_f = self._number(gross_profit)
        net_profit_f = self._number(net_profit)
        result["income_quarter"][label] = {
            "year": year,
            "quarter": quarter,
            "revenue": revenue_f,
            "gross_profit": gross_profit_f if gross_profit_f is not None else 0.0,
            "net_profit": net_profit_f if net_profit_f is not None else 0.0,
            "period_type": period_type,
        }

    @staticmethod
    def _diff(current, previous):
        current_f = EastMoneyFetcher._number(current)
        previous_f = EastMoneyFetcher._number(previous)
        if current_f is None or previous_f is None:
            return None
        return current_f - previous_f

    def _build_annual_cashflow(self, rows, capex_codes):
        cash_by_year = {}
        for row in rows:
            if row.get("REPORT_TYPE") != "年报":
                continue
            # 优先使用 STD_REPORT_DATE 提取财年（美股 FY 与自然年不同，
            # 如英伟达 FY2025 年报 REPORT_DATE=2026-01-25，但 STD_REPORT_DATE=2025-12-31）
            std_date = row.get("STD_REPORT_DATE") or ""
            report_date = row.get("REPORT_DATE") or ""
            date_str = std_date if len(std_date) >= 4 else report_date
            if len(date_str) < 4:
                continue
            year = int(date_str[:4])
            if year < 2015:
                continue
            entry = cash_by_year.get(year)
            if entry is None or report_date > entry["date"]:
                entry = {"date": report_date, "items": {}}
                cash_by_year[year] = entry
            if report_date == entry["date"]:
                entry["items"][row.get("STD_ITEM_CODE")] = self._number(row.get("AMOUNT"))

        cashflow = {}
        for year, entry in cash_by_year.items():
            items = entry["items"]
            operating = items.get("003999")
            capex = 0.0
            has_capex = False
            for code in capex_codes:
                value = items.get(code)
                if value is not None:
                    capex += abs(value)
                    has_capex = True
            cashflow[year] = {
                "经营活动产生的现金流量净额": operating,
                "购建固定资产、无形资产和其他长期资产支付的现金": capex if has_capex else None,
            }
        return cashflow

    # ------------------------------------------------------------------
    # 季度自由现金流（FCF = 经营现金流净额 − 资本开支绝对值）
    # ------------------------------------------------------------------
    @staticmethod
    def _fcf(operating, capex):
        """按科目金额算单期 FCF；两者都缺返回 None，与年度口径一致。"""
        if operating is None and capex is None:
            return None
        return (operating or 0) - abs(capex or 0)

    @staticmethod
    def _single_quarter_fcf(cumulative: Dict[str, float]) -> Dict[str, float]:
        """A 股：把 Q1/H1/Q3/FY 累计 FCF 逐段相减成单季 FCF。

        依赖关系与利润表逐季相减完全一致：Q2 依赖 Q1，Q3 依赖 H1，
        Q4 依赖 Q3——缺中间披露只断对应一档，不影响可推导的其他季度。
        """
        result = {}
        for year in sorted({int(key[:4]) for key in cumulative}):
            q1 = cumulative.get("%sQ1" % year)
            h1 = cumulative.get("%sH1" % year)
            q3 = cumulative.get("%sQ3" % year)
            fy = cumulative.get("%sFY" % year)
            if q1 is not None:
                result["%sQ1" % year] = q1
            if q1 is not None and h1 is not None:
                result["%sQ2" % year] = h1 - q1
            if h1 is not None and q3 is not None:
                result["%sQ3" % year] = q3 - h1
            if q3 is not None and fy is not None:
                result["%sQ4" % year] = fy - q3
        return result

    @staticmethod
    def _half_year_fcf(rows: List[Dict[str, Any]], capex_codes) -> Dict[str, float]:
        """港股：中报累计为 H1，年报累计减中报为 H2。"""
        latest = {}  # (year, is_annual) -> {"date", "items"}
        for row in rows:
            report_type = str(row.get("REPORT_TYPE") or "")
            is_annual = "年报" in report_type
            if not is_annual and "中报" not in report_type:
                continue
            date = str(row.get("REPORT_DATE") or "")
            if len(date) < 4:
                continue
            year = int(date[:4])
            if year < 2015:
                continue
            key = (year, is_annual)
            entry = latest.get(key)
            if entry is None or date > entry["date"]:
                entry = {"date": date, "items": {}}
                latest[key] = entry
            if date == entry["date"]:
                entry["items"][row.get("STD_ITEM_CODE")] = EastMoneyFetcher._number(row.get("AMOUNT"))

        def fcf_of(items):
            capex = 0.0
            has_capex = False
            for code in capex_codes:
                value = items.get(code)
                if value is not None:
                    capex += abs(value)
                    has_capex = True
            return EastMoneyFetcher._fcf(items.get("003999"), capex if has_capex else None)

        result = {}
        for (year, is_annual), entry in latest.items():
            if not is_annual:
                h1 = fcf_of(entry["items"])
                if h1 is not None:
                    result["%sH1" % year] = h1
        for (year, is_annual), entry in latest.items():
            if not is_annual:
                continue
            h2 = fcf_of(entry["items"])
            h1 = result.get("%sH1" % year)
            if h2 is not None and h1 is not None:
                result["%sH2" % year] = h2 - h1
        return result

    @staticmethod
    def _us_quarter_fcf(rows, capex_codes, date_to_label) -> Dict[str, float]:
        """美股：单季报科目直接给出单季 OCF 与资本开支。

        现金流接口的 REPORT_DATE 是日历日期，而全站季度标签用财年编号
        （如英伟达 FY2026Q1 截止 2026-01-25），因此用利润表行建立的
        「日期 → 财季标签」映射对齐，避免财年错位。
        """
        buckets = {}
        for row in rows:
            label = date_to_label.get(str(row.get("REPORT_DATE") or "")[:10])
            if not label:
                continue
            code = row.get("STD_ITEM_CODE")
            amount = EastMoneyFetcher._number(row.get("AMOUNT"))
            if amount is None:
                continue
            bucket = buckets.setdefault(label, {"ocf": None, "capex": 0.0})
            if code == "003999":
                bucket["ocf"] = amount
            elif code in capex_codes:
                bucket["capex"] += abs(amount)
        result = {}
        for label, bucket in buckets.items():
            fcf = EastMoneyFetcher._fcf(bucket["ocf"], bucket["capex"] or None)
            if fcf is not None:
                result[label] = fcf
        return result

    # ------------------------------------------------------------------
    # 数据入口
    # ------------------------------------------------------------------
    def get_financial_data(self, stock_code: str, years: int = 10) -> Dict[str, Any]:
        code = stock_code.upper()
        if code.endswith((".SH", ".SZ", ".BJ")):
            return self._get_a_share_data(code)
        if code.endswith(".HK"):
            return self._get_hk_data(code)
        return self._get_us_data(code)

    # ------------------------------------------------------------------
    # A 股
    # ------------------------------------------------------------------
    def _get_a_share_data(self, stock_code):
        return fetch_a_share(self, stock_code)

    # ------------------------------------------------------------------
    # 港股（年报 + 中报）
    # ------------------------------------------------------------------
    def _get_hk_data(self, stock_code):
        return fetch_hk(self, stock_code)

    # ------------------------------------------------------------------
    # 美股（单季度）
    def _get_us_data(self, stock_code):
        return fetch_us(self, stock_code)

    # ------------------------------------------------------------------
    # 年度指标
    # ------------------------------------------------------------------
    def calculate_core_metrics(self, financial_data: Dict[str, Any]) -> List[Dict[str, Any]]:
        metrics = []
        income_data = financial_data.get('income', {})
        cashflow_data = financial_data.get('cashflow', {})

        for year in sorted(income_data.keys(), reverse=True):
            if year < 2015:
                continue
            income = income_data.get(year, {})
            cashflow = cashflow_data.get(year, {})

            revenue = income.get('营业收入')
            gross_profit = income.get('毛利润')
            net_profit = income.get('归属于母公司股东的净利润')

            try:
                revenue_f = float(revenue)
                gross_profit_f = float(gross_profit) if gross_profit is not None else 0.0
                net_profit_f = float(net_profit) if net_profit is not None else 0.0
            except (TypeError, ValueError):
                continue
            if revenue_f <= 0:
                continue

            operating_cash = self._number(cashflow.get('经营活动产生的现金流量净额'))
            capex = self._number(cashflow.get('购建固定资产、无形资产和其他长期资产支付的现金'))
            if operating_cash is None and capex is None:
                free_cash_flow = None
            else:
                free_cash_flow = (operating_cash or 0) - abs(capex or 0)

            gross_margin = (gross_profit_f / revenue_f * 100) if revenue_f else 0
            net_margin = (net_profit_f / revenue_f * 100) if revenue_f else 0

            metrics.append({
                'report_year': year,
                'report_type': 'annual',
                'revenue': revenue_f,
                'gross_profit': gross_profit_f,
                'net_profit': net_profit_f,
                'gross_margin': round(gross_margin, 2),
                'net_margin': round(net_margin, 2),
                'free_cash_flow': free_cash_flow
            })

        return sorted(metrics, key=lambda x: x['report_year'], reverse=True)

    # ------------------------------------------------------------------
    # 季度/半年度指标
    # ------------------------------------------------------------------
    def get_quarterly_metrics(self, financial_data: Dict[str, Any]) -> List[Dict[str, Any]]:
        mode = financial_data.get('quarter_mode', 'cumulative')
        if mode in ('single', 'half_year'):
            return self._format_existing_periods(financial_data, mode)

        # A 股：把累计季报逐季相减，得到单季度数据。
        quarters = financial_data.get('income_quarter', {})
        annual_income = financial_data.get('income', {})
        # 各适配器已把单季 FCF 按同一套标签算好，这里只按标签取值
        quarter_fcf = financial_data.get('cashflow_quarter', {})

        def build(year, quarter, quarter_name, revenue, gross_profit, net_profit):
            revenue_f = self._number(revenue)
            if revenue_f is None or revenue_f <= 0:
                return None
            gross_profit_f = self._number(gross_profit) or 0.0
            net_profit_f = self._number(net_profit) or 0.0
            gross_margin = (gross_profit_f / revenue_f * 100) if revenue_f else 0
            net_margin = (net_profit_f / revenue_f * 100) if revenue_f else 0
            return {
                'label': "%sQ%s" % (year, quarter),
                'year': year,
                'quarter': quarter_name,
                'revenue': revenue_f,
                'gross_profit': gross_profit_f,
                'net_profit': net_profit_f,
                'gross_margin': round(gross_margin, 2),
                'net_margin': round(net_margin, 2),
                'free_cash_flow': quarter_fcf.get("%sQ%s" % (year, quarter)),
                'period_type': 'quarter',
            }

        years = sorted({
            q.get('year') for q in quarters.values() if q.get('year')
        })

        result = []
        for year in years:
            q1 = quarters.get('%sQ1' % year)
            q2 = quarters.get('%sQ2' % year)
            q3 = quarters.get('%sQ3' % year)
            annual = annual_income.get(year)

            # 第一季度：一季报本身就是单季度数据
            if q1:
                row = build(
                    year, 1, '第一季度',
                    q1.get('revenue'), q1.get('gross_profit'), q1.get('net_profit')
                )
                if row:
                    result.append(row)

            # 第二季度：中报（上半年累计）- 一季报
            if q1 and q2:
                row = build(
                    year, 2, '第二季度',
                    self._diff(q2.get('revenue'), q1.get('revenue')),
                    self._diff(q2.get('gross_profit'), q1.get('gross_profit')),
                    self._diff(q2.get('net_profit'), q1.get('net_profit')),
                )
                if row:
                    result.append(row)

            # 第三季度：三季报（前三季度累计）- 中报（上半年累计）
            if q2 and q3:
                row = build(
                    year, 3, '第三季度',
                    self._diff(q3.get('revenue'), q2.get('revenue')),
                    self._diff(q3.get('gross_profit'), q2.get('gross_profit')),
                    self._diff(q3.get('net_profit'), q2.get('net_profit')),
                )
                if row:
                    result.append(row)

            # 第四季度：全年 - 三季报（前三季度累计）
            if q3 and annual:
                row = build(
                    year, 4, '第四季度',
                    self._diff(annual.get('营业收入'), q3.get('revenue')),
                    self._diff(annual.get('毛利润'), q3.get('gross_profit')),
                    self._diff(annual.get('归属于母公司股东的净利润'), q3.get('net_profit')),
                )
                if row:
                    result.append(row)

        return result

    def _format_existing_periods(self, financial_data, mode):
        periods = financial_data.get('income_quarter', {})
        quarter_fcf = financial_data.get('cashflow_quarter', {})
        result = []
        default_type = 'half_year' if mode == 'half_year' else 'quarter'
        for key in sorted(periods.keys()):
            period = periods[key]
            revenue_f = self._number(period.get('revenue')) or 0.0
            gross_profit_f = self._number(period.get('gross_profit')) or 0.0
            net_profit_f = self._number(period.get('net_profit')) or 0.0
            gross_margin = (gross_profit_f / revenue_f * 100) if revenue_f else 0
            net_margin = (net_profit_f / revenue_f * 100) if revenue_f else 0
            result.append({
                'label': key,
                'year': period.get('year'),
                'quarter': period.get('quarter'),
                'revenue': revenue_f,
                'gross_profit': gross_profit_f,
                'net_profit': net_profit_f,
                'gross_margin': round(gross_margin, 2),
                'net_margin': round(net_margin, 2),
                'free_cash_flow': quarter_fcf.get(key),
                'period_type': period.get('period_type', default_type),
            })
        return result
