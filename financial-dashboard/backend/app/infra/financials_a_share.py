"""A 股财报解析（东财 F10 主指标 + datacenter 现金流）。

从 financials.py 拆出。接收 fetcher 实例以复用 session 与工具方法，
保持原有 patch 点（fetcher.session.get / fetcher._number）不变。
"""

import time

from loguru import logger


def fetch_a_share(fetcher, stock_code):
    result = {
        "income": {},
        "cashflow": {},
        "income_quarter": {},
        "quarter_mode": "cumulative",
        "currency": "CNY",
    }

    # 利润表（年报+季报）
    try:
        params = {
            "type": "RPT_F10_FINANCE_MAINFINADATA",
            "sty": "ALL",
            "filter": '(SECUCODE="%s")' % stock_code,
            "p": 1,
            "ps": 200,
            "sr": "-1",
            "st": "REPORT_DATE",
            "source": "HSF10",
            "client": "PC"
        }
        resp = fetcher.session.get(fetcher.A_SHARE_URL, params=params, timeout=30)
        if resp.status_code == 200:
            data = resp.json()
            if data.get('result') and data['result'].get('data'):
                for item in data['result']['data']:
                    report_date = item.get('REPORT_DATE', '')
                    report_type = item.get('REPORT_TYPE', '')
                    if not report_date or len(report_date) < 4:
                        continue
                    year = int(report_date[:4])
                    if year < 2015:
                        continue
                    if report_type == '年报':
                        revenue = item.get('TOTALOPERATEREVE')
                        gross_profit = item.get('MLR')
                        net_profit = item.get('PARENTNETPROFIT') or item.get('NETPROFIT')
                        cost = None
                        if revenue and gross_profit:
                            try:
                                cost = float(revenue) - float(gross_profit)
                            except Exception:
                                pass
                        result['income'][year] = {
                            '营业收入': revenue,
                            '营业成本': cost,
                            '毛利润': gross_profit,
                            '归属于母公司股东的净利润': net_profit,
                        }
                    elif report_type in ['一季报', '中报', '三季报']:
                        qmap = {'一季报': '1', '中报': '2', '三季报': '3'}
                        quarter_key = "%sQ%s" % (year, qmap[report_type])
                        revenue = item.get('TOTALOPERATEREVE')
                        gross_profit = item.get('MLR')
                        net_profit = item.get('PARENTNETPROFIT') or item.get('NETPROFIT')
                        result['income_quarter'][quarter_key] = {
                            'year': year,
                            'quarter': report_type,
                            'revenue': fetcher._number(revenue),
                            'gross_profit': fetcher._number(gross_profit),
                            'net_profit': fetcher._number(net_profit),
                            'date': report_date
                        }
        time.sleep(1)
    except Exception as e:
        logger.error("获取利润表失败: {}", e)

    # 现金流量表（年报 + 各报告期累计，供季度 FCF 逐季相减）
    try:
        params = {
            "reportName": "RPT_DMSK_FN_CASHFLOW",
            "columns": "ALL",
            "filter": '(SECUCODE="%s")' % stock_code,
            "pageNumber": 1,
            "pageSize": 200,
            "sortColumns": "REPORT_DATE",
            "sortTypes": "-1"
        }
        resp = fetcher.session.get(fetcher.DATA_URL, params=params, timeout=30)
        if resp.status_code == 200:
            data = resp.json()
            if data.get('result') and data['result'].get('data'):
                year_data = {}
                # 报告期末月份 → 累计期标记（Q1/H1/Q3/FY），与利润表逐季相减同构
                month_marker = {'03': 'Q1', '06': 'H1', '09': 'Q3', '12': 'FY'}
                cum_fcf = {}
                for item in data['result']['data']:
                    report_date = item.get('REPORT_DATE', '')
                    if report_date and len(report_date) >= 4:
                        year = int(report_date[:4])
                        if year >= 2015:
                            if year not in year_data or report_date > year_data[year]['date']:
                                year_data[year] = {'date': report_date, 'item': item}
                            marker = month_marker.get(report_date[5:7])
                            if marker and "%s%s" % (year, marker) not in cum_fcf:
                                cum_fcf["%s%s" % (year, marker)] = fetcher._fcf(
                                    fetcher._number(item.get('NETCASH_OPERATE')),
                                    fetcher._number(
                                        item.get('CONSTRUCT_LONG_ASSET') or item.get('BUY_FIXED_ASSET')
                                    ),
                                )
                for year, value in year_data.items():
                    item = value['item']
                    result['cashflow'][year] = {
                        '经营活动产生的现金流量净额': item.get('NETCASH_OPERATE'),
                        '购建固定资产、无形资产和其他长期资产支付的现金': item.get('CONSTRUCT_LONG_ASSET') or item.get('BUY_FIXED_ASSET'),
                    }
                result['cashflow_quarter'] = fetcher._single_quarter_fcf(cum_fcf)
        time.sleep(1)
    except Exception as e:
        logger.error("获取现金流量表失败: {}", e)

    return result
