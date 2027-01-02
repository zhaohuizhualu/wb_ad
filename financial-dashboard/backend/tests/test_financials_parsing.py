"""东财财报解析契约测试（固定报文）。

覆盖 `app/infra/financials.py` 门面与其三条市场适配器路径：

- A 股：利润表取自 `A_SHARE_URL`，现金流量表取自 `DATA_URL`，季报为**累计**口径
- 港股：`RPT_HKF10_FN_MAININDICATOR` + `RPT_HKSK_FN_CASHFLOW`，只有年报与中报
- 美股：`RPT_USF10_FN_GMAININDICATOR` + `RPT_USSK_FN_CASHFLOW`，接口直接给**单季**

这里的目的不是「验证东财今天返回什么」，而是把**字段名与口径约定钉死**。
上游一旦改字段名，`.get()` 会安静地返回 None，`_number(None)` 变成 0，
页面照常渲染、数字全是 0、不抛任何异常——这类故障只能靠固定报文测试发现。

三条实现细节决定了本文件的写法：

1. A 股路径**不走** `_request`，而是直接用 `self.session.get`，所以必须替换
   `session.get`；港股/美股走 `_request`，替换 `_request` 即可。
2. 每条路径都有 `time.sleep(1)`（共 2 次），不屏蔽的话每个用例要多花 2 秒。
3. A 股的 `income` 存**原始字符串**，`income_quarter` 存 `_number()` 后的 float。
   这个不对称是既有行为，测试如实锁住，避免有人「顺手统一」后下游算错。
"""

import pytest

from app.infra.financials import EastMoneyFetcher


class _FakeResponse:
    """最小化的 requests.Response 替身，只需要 status_code 与 json()。"""

    def __init__(self, payload, status=200):
        self._payload = payload
        self.status_code = status

    def json(self):
        return self._payload


@pytest.fixture
def fetcher(monkeypatch):
    """带 sleep 屏蔽的 fetcher。构造 Session 不会发请求，可安全实例化。"""
    # 直接 patch time 模块本身：sleep 调用分布在 financials / _a_share / _hk / _us
    # 四个模块里，按模块属性打补丁会随拆分失效。
    monkeypatch.setattr("time.sleep", lambda *_: None)
    return EastMoneyFetcher()


def _wire_a_share(monkeypatch, fetcher, income_rows, cashflow_rows, income_status=200):
    """把 A 股路径的两个 HTTP 调用按 URL 分流到固定报文。"""

    def fake_get(url, params=None, timeout=None):
        if url == EastMoneyFetcher.A_SHARE_URL:
            return _FakeResponse({"result": {"data": income_rows}}, income_status)
        if url == EastMoneyFetcher.DATA_URL:
            return _FakeResponse({"result": {"data": cashflow_rows}})
        raise AssertionError("未预期的请求 URL：%s" % url)

    monkeypatch.setattr(fetcher.session, "get", fake_get)


def _wire_reports(monkeypatch, fetcher, by_report_name):
    """把港股/美股路径的 `_request` 按 reportName 分流到固定报文。"""

    def fake_request(report_name, stock_code, page_size=200, extra_filter=""):
        return by_report_name.get(report_name, [])

    monkeypatch.setattr(fetcher, "_request", fake_request)


# ----------------------------------------------------------------------
# A 股固定报文
# ----------------------------------------------------------------------
# 四个报告期刻意让累计毛利率各不相同（30% / 30% / 35% / 40%），
# 这样「逐季相减」一旦算错，单季毛利率就会跟着错，测试立刻发现。
A_SHARE_INCOME_ROWS = [
    {
        "REPORT_DATE": "2024-12-31 00:00:00",
        "REPORT_TYPE": "年报",
        "TOTALOPERATEREVE": "1000000",
        "MLR": "400000",
        "PARENTNETPROFIT": "150000",
    },
    {
        "REPORT_DATE": "2024-09-30 00:00:00",
        "REPORT_TYPE": "三季报",
        "TOTALOPERATEREVE": "700000",
        "MLR": "245000",
        "PARENTNETPROFIT": "105000",
    },
    {
        "REPORT_DATE": "2024-06-30 00:00:00",
        "REPORT_TYPE": "中报",
        "TOTALOPERATEREVE": "450000",
        "MLR": "135000",
        "PARENTNETPROFIT": "66000",
    },
    {
        "REPORT_DATE": "2024-03-31 00:00:00",
        "REPORT_TYPE": "一季报",
        "TOTALOPERATEREVE": "200000",
        "MLR": "60000",
        "PARENTNETPROFIT": "30000",
    },
]

A_SHARE_CASHFLOW_ROWS = [
    {
        "REPORT_DATE": "2024-12-31 00:00:00",
        "REPORT_TYPE": "年报",
        "NETCASH_OPERATE": "180000",
        "CONSTRUCT_LONG_ASSET": "70000",
    },
    # 2023 年只有 BUY_FIXED_ASSET，用来覆盖 capex 的 fallback 分支
    {
        "REPORT_DATE": "2023-12-31 00:00:00",
        "REPORT_TYPE": "年报",
        "NETCASH_OPERATE": "150000",
        "BUY_FIXED_ASSET": "60000",
    },
]

# 2024 年四个报告期的累计现金流（Q1/H1/9M/FY），FCF 累计值依次为
# 10000 / 40000 / 60000 / 110000 → 单季 FCF 应为 10000/30000/20000/50000
A_SHARE_CASHFLOW_QUARTER_ROWS = A_SHARE_CASHFLOW_ROWS[:1] + [
    {
        "REPORT_DATE": "2024-09-30 00:00:00",
        "REPORT_TYPE": "三季报",
        "NETCASH_OPERATE": "70000",
        "CONSTRUCT_LONG_ASSET": "10000",
    },
    {
        "REPORT_DATE": "2024-06-30 00:00:00",
        "REPORT_TYPE": "中报",
        "NETCASH_OPERATE": "50000",
        "CONSTRUCT_LONG_ASSET": "10000",
    },
    {
        "REPORT_DATE": "2024-03-31 00:00:00",
        "REPORT_TYPE": "一季报",
        "NETCASH_OPERATE": "15000",
        "CONSTRUCT_LONG_ASSET": "5000",
    },
]


class TestAShareIncome:
    def _load(self, monkeypatch, fetcher, income_rows=None, cashflow_rows=None):
        _wire_a_share(
            monkeypatch,
            fetcher,
            A_SHARE_INCOME_ROWS if income_rows is None else income_rows,
            A_SHARE_CASHFLOW_ROWS if cashflow_rows is None else cashflow_rows,
        )
        return fetcher._get_a_share_data("600519.SH")

    def test_annual_income_keeps_raw_strings_and_derives_cost(self, monkeypatch, fetcher):
        data = self._load(monkeypatch, fetcher)
        annual = data["income"][2024]

        # 营业收入/毛利润/归母净利润是接口原值，不做类型转换
        assert annual["营业收入"] == "1000000"
        assert annual["毛利润"] == "400000"
        assert annual["归属于母公司股东的净利润"] == "150000"
        # 营业成本是本地推导出来的 float：收入 - 毛利
        assert annual["营业成本"] == 600000.0

    def test_quarterly_buckets_are_keyed_by_report_type(self, monkeypatch, fetcher):
        data = self._load(monkeypatch, fetcher)

        assert set(data["income_quarter"]) == {"2024Q1", "2024Q2", "2024Q3"}
        assert data["income_quarter"]["2024Q1"]["revenue"] == 200000.0  # 一季报
        assert data["income_quarter"]["2024Q2"]["revenue"] == 450000.0  # 中报（上半年累计）
        assert data["income_quarter"]["2024Q3"]["revenue"] == 700000.0  # 三季报（前三季累计）

    def test_rows_before_2015_are_dropped(self, monkeypatch, fetcher):
        rows = A_SHARE_INCOME_ROWS + [
            {
                "REPORT_DATE": "2014-12-31 00:00:00",
                "REPORT_TYPE": "年报",
                "TOTALOPERATEREVE": "999",
                "MLR": "1",
                "PARENTNETPROFIT": "1",
            }
        ]
        data = self._load(monkeypatch, fetcher, income_rows=rows)

        assert 2014 not in data["income"]
        assert 2024 in data["income"]

    def test_malformed_report_date_is_skipped(self, monkeypatch, fetcher):
        rows = A_SHARE_INCOME_ROWS + [
            {"REPORT_DATE": "", "REPORT_TYPE": "年报", "TOTALOPERATEREVE": "1"},
            {"REPORT_DATE": "20", "REPORT_TYPE": "年报", "TOTALOPERATEREVE": "1"},
        ]
        data = self._load(monkeypatch, fetcher, income_rows=rows)

        # 空日期与不足 4 位的日期都不能变成 0 或 20 这样的年份
        assert set(data["income"]) == {2024}

    def test_net_profit_falls_back_to_netprofit_field(self, monkeypatch, fetcher):
        rows = [
            {
                "REPORT_DATE": "2024-12-31 00:00:00",
                "REPORT_TYPE": "年报",
                "TOTALOPERATEREVE": "1000",
                "MLR": "400",
                "NETPROFIT": "111",  # 没有 PARENTNETPROFIT，回退到 NETPROFIT
            }
        ]
        data = self._load(monkeypatch, fetcher, income_rows=rows)

        assert data["income"][2024]["归属于母公司股东的净利润"] == "111"

    def test_http_error_yields_empty_income_but_keeps_structure(self, monkeypatch, fetcher):
        _wire_a_share(monkeypatch, fetcher, [], A_SHARE_CASHFLOW_ROWS, income_status=500)
        data = fetcher._get_a_share_data("600519.SH")

        assert data["income"] == {}
        assert data["income_quarter"] == {}
        # 结构必须完整，下游直接 .get() 才不会炸
        assert data["quarter_mode"] == "cumulative"
        assert data["currency"] == "CNY"
        # 利润表失败不应连累现金流量表
        assert data["cashflow"][2024]["经营活动产生的现金流量净额"] == "180000"


class TestAShareCashflow:
    def _load(self, monkeypatch, fetcher, cashflow_rows):
        _wire_a_share(monkeypatch, fetcher, A_SHARE_INCOME_ROWS, cashflow_rows)
        return fetcher._get_a_share_data("600519.SH")

    def test_latest_report_date_wins_for_same_year(self, monkeypatch, fetcher):
        # 顺序刻意放成「旧在前、新在后」：若实现退化成「后到者覆盖」，
        # 结果会变成旧值；若退化成「先到者胜出」，正确值同样拿不到。
        # 只有真正比较 REPORT_DATE 的实现才能得到 180000。
        rows = [
            {
                "REPORT_DATE": "2024-06-30 00:00:00",
                "REPORT_TYPE": "年报",
                "NETCASH_OPERATE": "1",
                "CONSTRUCT_LONG_ASSET": "1",
            },
            {
                "REPORT_DATE": "2024-12-31 00:00:00",
                "REPORT_TYPE": "年报",
                "NETCASH_OPERATE": "180000",
                "CONSTRUCT_LONG_ASSET": "70000",
            },
        ]
        data = self._load(monkeypatch, fetcher, rows)

        assert data["cashflow"][2024]["经营活动产生的现金流量净额"] == "180000"

    def test_capex_falls_back_to_buy_fixed_asset(self, monkeypatch, fetcher):
        data = self._load(monkeypatch, fetcher, A_SHARE_CASHFLOW_ROWS)

        assert data["cashflow"][2023]["购建固定资产、无形资产和其他长期资产支付的现金"] == "60000"
        assert data["cashflow"][2024]["购建固定资产、无形资产和其他长期资产支付的现金"] == "70000"

    def test_missing_capex_fields_yield_none_not_zero(self, monkeypatch, fetcher):
        rows = [
            {
                "REPORT_DATE": "2024-12-31 00:00:00",
                "REPORT_TYPE": "年报",
                "NETCASH_OPERATE": "180000",
            }
        ]
        data = self._load(monkeypatch, fetcher, rows)

        # None 表示「没这个数据」，0 表示「确实是 0」，两者不能混
        assert data["cashflow"][2024]["购建固定资产、无形资产和其他长期资产支付的现金"] is None


class TestAShareQuarterlyDerivation:
    def test_single_quarters_are_cumulative_differences(self, monkeypatch, fetcher):
        _wire_a_share(monkeypatch, fetcher, A_SHARE_INCOME_ROWS, A_SHARE_CASHFLOW_ROWS)
        data = fetcher._get_a_share_data("600519.SH")
        quarters = fetcher.get_quarterly_metrics(data)

        by_label = {row["label"]: row for row in quarters}
        assert set(by_label) == {"2024Q1", "2024Q2", "2024Q3", "2024Q4"}

        # Q1 直接取一季报
        assert by_label["2024Q1"]["revenue"] == 200000.0
        # Q2 = 中报累计 - 一季报
        assert by_label["2024Q2"]["revenue"] == 250000.0
        # Q3 = 三季报累计 - 中报累计
        assert by_label["2024Q3"]["revenue"] == 250000.0
        # Q4 = 年报 - 三季报累计
        assert by_label["2024Q4"]["revenue"] == 300000.0

    def test_single_quarter_margins_are_recomputed(self, monkeypatch, fetcher):
        _wire_a_share(monkeypatch, fetcher, A_SHARE_INCOME_ROWS, A_SHARE_CASHFLOW_ROWS)
        data = fetcher._get_a_share_data("600519.SH")
        quarters = {row["label"]: row for row in fetcher.get_quarterly_metrics(data)}

        # 毛利率必须用「相减后的单季值」重算，不能沿用累计毛利率
        assert quarters["2024Q1"]["gross_margin"] == 30.0
        assert quarters["2024Q2"]["gross_margin"] == 30.0
        assert quarters["2024Q3"]["gross_margin"] == 44.0
        assert quarters["2024Q4"]["gross_margin"] == 51.67

    def test_missing_interim_breaks_middle_but_q4_survives(self, monkeypatch, fetcher):
        # 缺中报 → Q2 无法推导，Q3 依赖 Q2 也跟着缺失；
        # 但 Q4 只依赖「年报 - 三季报累计」，与中报无关，仍应算得出来。
        # 这条测试锁的是「按需依赖」而非「顺序依赖」——若哪天改成
        # 顺序推进的写法，Q4 会一并消失，这里立刻变红。
        rows = [row for row in A_SHARE_INCOME_ROWS if row["REPORT_TYPE"] != "中报"]
        _wire_a_share(monkeypatch, fetcher, rows, A_SHARE_CASHFLOW_QUARTER_ROWS)
        data = fetcher._get_a_share_data("600519.SH")
        quarters = {row["label"]: row for row in fetcher.get_quarterly_metrics(data)}

        assert set(quarters) == {"2024Q1", "2024Q4"}
        assert quarters["2024Q4"]["revenue"] == 300000.0

    def test_quarterly_free_cash_flow_is_cumulative_difference(self, monkeypatch, fetcher):
        _wire_a_share(monkeypatch, fetcher, A_SHARE_INCOME_ROWS, A_SHARE_CASHFLOW_QUARTER_ROWS)
        data = fetcher._get_a_share_data("600519.SH")
        quarters = {row["label"]: row for row in fetcher.get_quarterly_metrics(data)}

        # 累计 FCF（Q1/H1/9M/FY = 10000/40000/60000/110000）逐段相减
        assert quarters["2024Q1"]["free_cash_flow"] == 10000.0
        assert quarters["2024Q2"]["free_cash_flow"] == 30000.0
        assert quarters["2024Q3"]["free_cash_flow"] == 20000.0
        assert quarters["2024Q4"]["free_cash_flow"] == 50000.0

    def test_missing_cashflow_period_yields_none_fcf_not_zero(self, monkeypatch, fetcher):
        # 只有年报累计，缺 Q1 → Q1/Q2/Q3 的 FCF 都是 None（推不出来），
        # Q4 依赖 FY 与 9M，也推不出来；None 与 0 不能混。
        rows = [A_SHARE_CASHFLOW_ROWS[0]]
        _wire_a_share(monkeypatch, fetcher, A_SHARE_INCOME_ROWS, rows)
        data = fetcher._get_a_share_data("600519.SH")
        quarters = {row["label"]: row for row in fetcher.get_quarterly_metrics(data)}

        assert quarters["2024Q1"]["free_cash_flow"] is None
        assert quarters["2024Q4"]["free_cash_flow"] is None


# ----------------------------------------------------------------------
# 港股固定报文
# ----------------------------------------------------------------------
HK_INDICATOR_ROWS = [
    {
        "REPORT_DATE": "2024-12-31",
        "DATE_TYPE_CODE": "001",
        "REPORT_TYPE": "年报",
        "OPERATE_INCOME": "800000",
        "GROSS_PROFIT": "320000",
        "HOLDER_PROFIT": "96000",
    },
    {
        "REPORT_DATE": "2024-06-30",
        "DATE_TYPE_CODE": "002",
        "REPORT_TYPE": "中报",
        "OPERATE_INCOME": "380000",
        "GROSS_PROFIT": "152000",
        "HOLDER_PROFIT": "44000",
    },
]

HK_CASHFLOW_ROWS = [
    {
        "REPORT_DATE": "2024-12-31",
        "REPORT_TYPE": "年报",
        "CURRENCY": "港元",
        "STD_ITEM_CODE": "003999",
        "AMOUNT": "120000",
    },
    {
        "REPORT_DATE": "2024-12-31",
        "REPORT_TYPE": "年报",
        "CURRENCY": "港元",
        "STD_ITEM_CODE": "005005",
        "AMOUNT": "-45000",
    },
]


class TestHKShare:
    def _load(self, monkeypatch, fetcher, indicator=None, cashflow=None):
        _wire_reports(
            monkeypatch,
            fetcher,
            {
                "RPT_HKF10_FN_MAININDICATOR": HK_INDICATOR_ROWS if indicator is None else indicator,
                "RPT_HKSK_FN_CASHFLOW": HK_CASHFLOW_ROWS if cashflow is None else cashflow,
            },
        )
        return fetcher._get_hk_data("00700.HK")

    def test_annual_income_uses_hk_field_names(self, monkeypatch, fetcher):
        data = self._load(monkeypatch, fetcher)

        assert data["income"][2024] == {
            "营业收入": "800000",
            "毛利润": "320000",
            "归属于母公司股东的净利润": "96000",
        }
        # 港股没有「营业成本」字段，不应凭空补 0
        assert "营业成本" not in data["income"][2024]

    def test_half_year_split_subtracts_interim_from_annual(self, monkeypatch, fetcher):
        data = self._load(monkeypatch, fetcher)

        assert data["quarter_mode"] == "half_year"
        assert data["income_quarter"]["2024H1"]["revenue"] == 380000.0
        # 下半年 = 全年 - 上半年
        assert data["income_quarter"]["2024H2"]["revenue"] == 420000.0
        assert data["income_quarter"]["2024H2"]["gross_profit"] == 168000.0
        assert data["income_quarter"]["2024H2"]["net_profit"] == 52000.0

    def test_only_interim_available_yields_h1_only(self, monkeypatch, fetcher):
        data = self._load(monkeypatch, fetcher, indicator=HK_INDICATOR_ROWS[1:])

        assert set(data["income_quarter"]) == {"2024H1"}

    def test_currency_comes_from_cashflow_row(self, monkeypatch, fetcher):
        data = self._load(monkeypatch, fetcher)

        assert data["currency"] == "HKD"

    def test_cashflow_capex_uses_hk_item_codes(self, monkeypatch, fetcher):
        data = self._load(monkeypatch, fetcher)

        # 005005 是负数，取绝对值计入 capex
        assert data["cashflow"][2024]["购建固定资产、无形资产和其他长期资产支付的现金"] == 45000.0
        assert data["cashflow"][2024]["经营活动产生的现金流量净额"] == 120000.0

    def test_cashflow_keeps_latest_when_rows_arrive_out_of_order(self, monkeypatch, fetcher):
        # `_build_annual_cashflow` 是港股与美股共用的现金流归集函数，
        # 它与 A 股那段内联逻辑**不是同一份代码**，必须各自覆盖。
        # 这里放「旧在前」的顺序，专门打「同年多份年报取最新」这个分支。
        rows = [
            {
                "REPORT_DATE": "2024-06-30",
                "STD_REPORT_DATE": "2024-06-30",
                "REPORT_TYPE": "年报",
                "STD_ITEM_CODE": "003999",
                "AMOUNT": "1",
            },
            {
                "REPORT_DATE": "2024-12-31",
                "STD_REPORT_DATE": "2024-12-31",
                "REPORT_TYPE": "年报",
                "STD_ITEM_CODE": "003999",
                "AMOUNT": "120000",
            },
        ]
        data = self._load(monkeypatch, fetcher, cashflow=rows)

        assert data["cashflow"][2024]["经营活动产生的现金流量净额"] == 120000.0

    def test_cashflow_ignores_non_annual_report_type(self, monkeypatch, fetcher):
        # `_build_annual_cashflow` 只收 REPORT_TYPE == "年报"，
        # 中报的现金流不能混进年度口径。
        rows = HK_CASHFLOW_ROWS + [
            {
                "REPORT_DATE": "2024-06-30",
                "REPORT_TYPE": "中报",
                "STD_ITEM_CODE": "003999",
                "AMOUNT": "999",
            }
        ]
        data = self._load(monkeypatch, fetcher, cashflow=rows)

        assert data["cashflow"][2024]["经营活动产生的现金流量净额"] == 120000.0

    def test_half_year_free_cash_flow_subtracts_interim_from_annual(self, monkeypatch, fetcher):
        # 中报累计 OCF 50000 / capex 20000 → H1 FCF 30000；
        # 年报累计 FCF 75000 − H1 30000 → H2 FCF 45000
        rows = HK_CASHFLOW_ROWS + [
            {"REPORT_DATE": "2024-06-30", "REPORT_TYPE": "中报",
             "STD_ITEM_CODE": "003999", "AMOUNT": "50000"},
            {"REPORT_DATE": "2024-06-30", "REPORT_TYPE": "中报",
             "STD_ITEM_CODE": "005005", "AMOUNT": "-20000"},
        ]
        data = self._load(monkeypatch, fetcher, cashflow=rows)
        quarters = {row["label"]: row for row in fetcher.get_quarterly_metrics(data)}

        assert quarters["2024H1"]["free_cash_flow"] == 30000.0
        assert quarters["2024H2"]["free_cash_flow"] == 45000.0

    def test_half_year_fcf_without_interim_yields_h2_none(self, monkeypatch, fetcher):
        # 没有中报现金流 → H1 推不出，H2 也随之缺失，而不是拿年报冒充
        data = self._load(monkeypatch, fetcher, cashflow=HK_CASHFLOW_ROWS)
        quarters = {row["label"]: row for row in fetcher.get_quarterly_metrics(data)}

        assert quarters["2024H1"]["free_cash_flow"] is None
        assert quarters["2024H2"]["free_cash_flow"] is None

    def test_cashflow_request_filters_items_to_avoid_page_truncation(self, monkeypatch, fetcher):
        seen = {}

        def fake_request(report_name, stock_code, page_size=200, extra_filter=""):
            seen[report_name] = extra_filter
            return HK_CASHFLOW_ROWS

        monkeypatch.setattr(fetcher, "_request", fake_request)
        fetcher._get_hk_data("00700.HK")

        assert 'STD_ITEM_CODE in ("003999","005005","005007")' in seen["RPT_HKSK_FN_CASHFLOW"]


# ----------------------------------------------------------------------
# 美股固定报文
# ----------------------------------------------------------------------
# 刻意复刻英伟达式的财年错位：FY2025 截止 2026-01-25，
# REPORT_DATE 落在 2026 年，但财年编号是 2025。
US_ROWS = [
    {
        "REPORT_TYPE": "2025/FY",
        "REPORT_DATE": "2026-01-25",
        "DATE_TYPE_CODE": "001",
        "OPERATE_INCOME": "130000",
        "GROSS_PROFIT": "78000",
        "PARENT_HOLDER_NETPROFIT": "52000",
        "CURRENCY_ABBR": "USD",
    },
    {
        "REPORT_TYPE": "2025/Q4",
        "REPORT_DATE": "2026-01-25",
        "OPERATE_INCOME": "39000",
        "GROSS_PROFIT": "23400",
        "PARENT_HOLDER_NETPROFIT": "15600",
    },
    {
        "REPORT_TYPE": "2025/Q3",
        "REPORT_DATE": "2025-10-26",
        "OPERATE_INCOME": "35000",
        "GROSS_PROFIT": "21000",
        "PARENT_HOLDER_NETPROFIT": "14000",
    },
]

US_CASHFLOW_ROWS = [
    {
        "REPORT_DATE": "2025-12-31",
        "STD_REPORT_DATE": "2025-12-31",
        "REPORT_TYPE": "年报",
        "STD_ITEM_CODE": "003999",
        "AMOUNT": "60000",
    },
    {
        "REPORT_DATE": "2025-12-31",
        "STD_REPORT_DATE": "2025-12-31",
        "REPORT_TYPE": "年报",
        "STD_ITEM_CODE": "005002",
        "AMOUNT": "-18000",
    },
]


class TestUSShare:
    def _load(self, monkeypatch, fetcher, rows=None, cashflow=None):
        _wire_reports(
            monkeypatch,
            fetcher,
            {
                "RPT_USF10_FN_GMAININDICATOR": US_ROWS if rows is None else rows,
                "RPT_USSK_FN_CASHFLOW": US_CASHFLOW_ROWS if cashflow is None else cashflow,
            },
        )
        return fetcher._get_us_data("NVDA.O")

    def test_fiscal_year_comes_from_report_type_not_report_date(self, monkeypatch, fetcher):
        data = self._load(monkeypatch, fetcher)

        # 这条是整个文件里最关键的一条：若改回从 REPORT_DATE 取年份，
        # 英伟达 FY2025 会被记成 2026 年，跨年对比全错。
        assert 2025 in data["income"], "财年必须取自 REPORT_TYPE 前缀，而非 REPORT_DATE"
        assert 2026 not in data["income"]

    def test_fy_row_becomes_annual_income(self, monkeypatch, fetcher):
        data = self._load(monkeypatch, fetcher)

        assert data["income"][2025] == {
            "营业收入": "130000",
            "毛利润": "78000",
            "归属于母公司股东的净利润": "52000",
        }

    def test_quarter_rows_become_single_periods(self, monkeypatch, fetcher):
        data = self._load(monkeypatch, fetcher)

        assert data["quarter_mode"] == "single"
        assert set(data["income_quarter"]) == {"2025Q4", "2025Q3"}
        assert data["income_quarter"]["2025Q4"]["revenue"] == 39000.0
        assert data["income_quarter"]["2025Q4"]["quarter"] == "第四季度"

    def test_single_mode_passes_periods_through_without_differencing(self, monkeypatch, fetcher):
        data = self._load(monkeypatch, fetcher)
        quarters = {row["label"]: row for row in fetcher.get_quarterly_metrics(data)}

        # 美股接口已是单季，绝不能再做「相减」
        assert quarters["2025Q4"]["revenue"] == 39000.0
        assert quarters["2025Q4"]["period_type"] == "quarter"

    def test_unparsable_report_type_is_skipped(self, monkeypatch, fetcher):
        rows = US_ROWS + [
            {"REPORT_TYPE": "TTM", "REPORT_DATE": "2025-09-30", "OPERATE_INCOME": "1"},
            {"REPORT_TYPE": None, "REPORT_DATE": "2025-09-30", "OPERATE_INCOME": "1"},
        ]
        data = self._load(monkeypatch, fetcher, rows=rows)

        assert set(data["income"]) == {2025}

    def test_cashflow_year_uses_std_report_date(self, monkeypatch, fetcher):
        data = self._load(monkeypatch, fetcher)

        assert data["cashflow"][2025]["经营活动产生的现金流量净额"] == 60000.0
        assert data["cashflow"][2025]["购建固定资产、无形资产和其他长期资产支付的现金"] == 18000.0

    def test_cashflow_request_filters_report_type_and_items(self, monkeypatch, fetcher):
        seen = []

        def fake_request(report_name, stock_code, page_size=200, extra_filter=""):
            if report_name == "RPT_USSK_FN_CASHFLOW":
                seen.append(extra_filter)
                return US_CASHFLOW_ROWS
            return US_ROWS

        monkeypatch.setattr(fetcher, "_request", fake_request)
        fetcher._get_us_data("NVDA.O")

        # 年报与单季报各发一次请求，且都带报告类型 + 科目过滤——
        # 不过滤时 500 行上限会被单季报/累计季报挤爆，年报只剩两三年
        assert len(seen) == 2
        assert '(REPORT_TYPE="年报")' in seen[0]
        assert '(REPORT_TYPE="单季报")' in seen[1]
        for extra in seen:
            assert 'STD_ITEM_CODE in ("003999","005002","005004")' in extra

    def test_quarter_fcf_aligns_with_fiscal_labels_not_calendar_dates(self, monkeypatch, fetcher):
        # 英伟达式财年：2025/Q4 止于 2026-01-25（日历年是 2026）。
        # 单季报现金流按 REPORT_DATE 对齐到财季标签 2025Q4，绝不能记成 2026。
        cashflow = US_CASHFLOW_ROWS + [
            {"REPORT_DATE": "2026-01-25", "REPORT_TYPE": "单季报",
             "STD_ITEM_CODE": "003999", "AMOUNT": "36000"},
            {"REPORT_DATE": "2026-01-25", "REPORT_TYPE": "单季报",
             "STD_ITEM_CODE": "005002", "AMOUNT": "-6000"},
        ]
        data = self._load(monkeypatch, fetcher, cashflow=cashflow)
        quarters = {row["label"]: row for row in fetcher.get_quarterly_metrics(data)}

        assert quarters["2025Q4"]["free_cash_flow"] == 30000.0
        assert quarters["2025Q3"]["free_cash_flow"] is None


# ----------------------------------------------------------------------
# 核心指标
# ----------------------------------------------------------------------
class TestCoreMetrics:
    def _data(self):
        return {
            "income": {
                2024: {
                    "营业收入": "1000000",
                    "毛利润": "400000",
                    "归属于母公司股东的净利润": "150000",
                },
                2014: {"营业收入": "1", "毛利润": "1", "归属于母公司股东的净利润": "1"},
            },
            "cashflow": {
                2024: {
                    "经营活动产生的现金流量净额": "180000",
                    "购建固定资产、无形资产和其他长期资产支付的现金": "70000",
                }
            },
            "income_quarter": {},
            "quarter_mode": "cumulative",
            "currency": "CNY",
        }

    def test_margin_and_free_cash_flow(self, fetcher):
        rows = fetcher.calculate_core_metrics(self._data())

        assert len(rows) == 1
        row = rows[0]
        assert row["report_year"] == 2024
        assert row["revenue"] == 1000000.0
        assert row["gross_margin"] == 40.0
        assert row["net_margin"] == 15.0
        assert row["free_cash_flow"] == 110000.0

    def test_years_before_2015_are_excluded(self, fetcher):
        rows = fetcher.calculate_core_metrics(self._data())

        assert [row["report_year"] for row in rows] == [2024]

    def test_missing_cashflow_yields_none_free_cash_flow(self, fetcher):
        data = self._data()
        data["cashflow"] = {}
        row = fetcher.calculate_core_metrics(data)[0]

        # 两个字段都缺 → None（无法计算），而不是 0（算出来就是 0）
        assert row["free_cash_flow"] is None

    def test_non_numeric_revenue_drops_the_year(self, fetcher):
        data = self._data()
        data["income"][2024]["营业收入"] = "—"
        rows = fetcher.calculate_core_metrics(data)

        # 「—」是东财常见的空值占位符，不能当成 0 收入混进指标
        assert rows == []

    def test_zero_or_negative_revenue_is_dropped(self, fetcher):
        data = self._data()
        data["income"][2024]["营业收入"] = "0"
        rows = fetcher.calculate_core_metrics(data)

        assert rows == []


# ----------------------------------------------------------------------
# 工具方法与市场分发
# ----------------------------------------------------------------------
class TestHelpers:
    @pytest.mark.parametrize(
        "value,expected",
        [
            (None, None),
            ("", None),
            ("--", None),
            ("abc", None),
            ("1.5", 1.5),
            (2, 2.0),
        ],
    )
    def test_number(self, value, expected):
        assert EastMoneyFetcher._number(value) == expected

    @pytest.mark.parametrize(
        "value,expected",
        [
            (None, "CNY"),
            ("人民币", "CNY"),
            ("美元", "USD"),
            ("港元", "HKD"),
            ("港币", "HKD"),
            ("usd", "USD"),
            ("JPY", "CNY"),  # 未知币种回落默认值
        ],
    )
    def test_currency_code(self, value, expected):
        assert EastMoneyFetcher._currency_code(value) == expected

    def test_currency_code_honours_custom_default(self):
        assert EastMoneyFetcher._currency_code("JPY", "HKD") == "HKD"

    @pytest.mark.parametrize(
        "code,expected",
        [
            ("600519.SH", "a_share"),
            ("000001.SZ", "a_share"),
            ("430047.BJ", "a_share"),
            ("00700.HK", "hk"),
            ("NVDA.O", "us"),
            ("AAPL", "us"),
        ],
    )
    def test_dispatch_by_suffix(self, monkeypatch, fetcher, code, expected):
        calls = {}

        def make(name):
            def _stub(stock_code):
                calls["hit"] = name
                return {"income": {}, "cashflow": {}, "income_quarter": {}}

            return _stub

        monkeypatch.setattr(fetcher, "_get_a_share_data", make("a_share"))
        monkeypatch.setattr(fetcher, "_get_hk_data", make("hk"))
        monkeypatch.setattr(fetcher, "_get_us_data", make("us"))

        fetcher.get_financial_data(code)
        assert calls["hit"] == expected

    def test_stock_code_is_upper_cased_before_dispatch(self, monkeypatch, fetcher):
        seen = {}
        monkeypatch.setattr(
            fetcher,
            "_get_hk_data",
            lambda code: seen.setdefault("code", code) or {"income": {}},
        )

        fetcher.get_financial_data("00700.hk")
        assert seen["code"] == "00700.HK"
