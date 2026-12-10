"""财务质量指标归一化测试（固定报文）。

`app/infra/fundamentals.py` 把三套完全不同的上游报文（A 股
`RPT_F10_*`、港股 `RPT_HKF10_*`、美股 `RPT_USF10_*`）归一成同一结构：

    {年份: {roe, roic, debt_asset_ratio, operating_cash, cash,
            interest_debt, eps, bps}}

上层只消费这个结构。所以这里的核心断言是**字段映射表**：
哪个上游字段变成哪个归一字段，一旦有人改错映射，测试必须红。

港美股的资产负债表是「一行一个科目」的长表，靠中文科目名关键词归类
（`现金` / `借款` / `租赁负债` …）。关键词匹配是这套系统里最脆的一环：
上游改科目名 → 归类失败 → 现金和负债都算成 0 → 净现金比看起来极健康，
而且**不报错**。故对关键词覆盖单独设测试。

已知缺陷（见 ADR 0004 缺陷 3）：`_fetch_a_share` 对 `REPORT_DATE` 为空
的记录会 `int("")` 抛 ValueError，导致整家公司质量指标丢失。该分支
**本文件不覆盖**——不能为已知错误行为写通过断言。
"""

import pytest

from app.infra import fundamentals


class _Resp:
    def __init__(self, rows, status=200):
        self._rows = rows
        self.status_code = status

    def json(self):
        return {"result": {"data": self._rows}}


@pytest.fixture(autouse=True)
def _no_sleep(monkeypatch):
    """三条路径各有 0.5s 的 sleep，屏蔽后整套测试瞬时完成。"""
    monkeypatch.setattr("time.sleep", lambda *_: None)


@pytest.fixture
def wire(monkeypatch):
    """统一装配：A 股主指标走 requests.get，明细表走 _request。"""

    def _apply(main_rows=None, main_raises=False, by_report_name=None):
        if main_raises:

            def boom(*args, **kwargs):
                raise RuntimeError("network down")

            monkeypatch.setattr(fundamentals.requests, "get", boom)
        else:
            monkeypatch.setattr(
                fundamentals.requests, "get", lambda *a, **k: _Resp(main_rows or [])
            )

        table = by_report_name or {}
        monkeypatch.setattr(
            fundamentals,
            "_request",
            lambda report_name, code, page_size=60, source=None: table.get(report_name, []),
        )

    return _apply


A_SHARE_MAIN_ROWS = [
    {
        "REPORT_TYPE": "年报",
        "REPORT_DATE": "2024-12-31 00:00:00",
        "ROEJQ": "15.2",
        "ROIC": "12.0",
        "ZCFZL": "45.3",
        "MGJYXJJE": "1.85",
        "EPSJB": "2.13",
        "BPS": "14.02",
    },
    {
        "REPORT_TYPE": "三季报",
        "REPORT_DATE": "2024-09-30 00:00:00",
        "ROEJQ": "11.0",
    },
    {
        "REPORT_TYPE": "年报",
        "REPORT_DATE": "2014-12-31 00:00:00",
        "ROEJQ": "99.0",
    },
]

A_SHARE_BALANCE_ROWS = [
    {
        "REPORT_DATE": "2024-12-31 00:00:00",
        "MONETARYFUNDS": "5000",
        "SHORT_LOAN": "1000",
        "LONG_LOAN": "2000",
        "BOND_PAYABLE": "300",
        "NONCURRENT_LIAB_1YEAR": "200",
    },
    {
        # 主要指标里没有 2023，这条的现金与负债应当被丢弃
        "REPORT_DATE": "2023-12-31 00:00:00",
        "MONETARYFUNDS": "4000",
        "SHORT_LOAN": "500",
    },
]

A_SHARE_CASHFLOW_ROWS = [
    {"REPORT_DATE": "2024-12-31 00:00:00", "NETCASH_OPERATE": "8800"},
]


class TestAShareQuality:
    def _load(self, wire, **kwargs):
        wire(
            main_rows=kwargs.pop("main_rows", A_SHARE_MAIN_ROWS),
            by_report_name={
                "RPT_DMSK_FN_BALANCE": A_SHARE_BALANCE_ROWS,
                "RPT_DMSK_FN_CASHFLOW": A_SHARE_CASHFLOW_ROWS,
            },
            **kwargs,
        )
        return fundamentals._fetch_a_share("600519.SH")

    def test_field_mapping(self, wire):
        quality = self._load(wire)

        assert quality[2024]["roe"] == 15.2  # ROEJQ 加权 ROE
        assert quality[2024]["roic"] == 12.0  # ROIC
        assert quality[2024]["debt_asset_ratio"] == 45.3  # ZCFZL
        assert quality[2024]["ocf_ps"] == 1.85  # MGJYXJJE 每股经营现金流
        assert quality[2024]["eps"] == 2.13  # EPSJB
        assert quality[2024]["bps"] == 14.02  # BPS

    def test_only_annual_reports_are_kept(self, wire):
        quality = self._load(wire)

        # 三季报不能混进年度口径
        assert set(quality) == {2024}

    def test_years_before_2015_are_dropped(self, wire):
        quality = self._load(wire)

        assert 2014 not in quality

    def test_balance_sheet_merges_into_existing_years_only(self, wire):
        quality = self._load(wire)

        assert quality[2024]["cash"] == 5000.0
        # 2023 只在资产负债表里出现，没有主要指标，不应凭空造一年
        assert 2023 not in quality

    def test_interest_debt_sums_four_items(self, wire):
        quality = self._load(wire)

        # 短借 1000 + 长借 2000 + 应付债券 300 + 一年内到期 200
        assert quality[2024]["interest_debt"] == 3500.0

    def test_operating_cash_from_cashflow_table(self, wire):
        quality = self._load(wire)

        assert quality[2024]["operating_cash"] == 8800.0

    def test_missing_cash_field_defaults_to_zero(self, wire):
        rows = [
            {
                "REPORT_DATE": "2024-12-31 00:00:00",
                "SHORT_LOAN": "1000",
            }
        ]
        wire(
            main_rows=A_SHARE_MAIN_ROWS,
            by_report_name={"RPT_DMSK_FN_BALANCE": rows},
        )
        quality = fundamentals._fetch_a_share("600519.SH")

        # 有资产负债表记录但没有货币资金字段 → 0，而不是 None
        assert quality[2024]["cash"] == 0.0
        assert quality[2024]["interest_debt"] == 1000.0

    def test_main_request_failure_degrades_to_empty(self, wire):
        wire(main_raises=True)
        quality = fundamentals._fetch_a_share("600519.SH")

        # 主指标挂了，资产负债表现在也无处合并，整体空转
        assert quality == {}


class TestHKQuality:
    HK_MAIN = [
        {
            "REPORT_DATE": "2024-12-31",
            "ROE_AVG": "18.4",
            "ROIC_YEARLY": "14.1",
            "DEBT_ASSET_RATIO": "38.7",
            "NETCASH_OPERATE": "9200",
        },
        {
            "REPORT_DATE": "2024-06-30",
            "ROE_AVG": "9.0",
        },
    ]

    HK_BALANCE = [
        {"REPORT_DATE": "2024-12-31", "REPORT_TYPE": "年报",
         "ITEM_NAME": "现金及现金等价物", "AMOUNT": "6000"},
        {"REPORT_DATE": "2024-12-31", "REPORT_TYPE": "年报",
         "ITEM_NAME": "银行结余", "AMOUNT": "1500"},
        {"REPORT_DATE": "2024-12-31", "REPORT_TYPE": "年报",
         "ITEM_NAME": "短期借款", "AMOUNT": "2000"},
        {"REPORT_DATE": "2024-12-31", "REPORT_TYPE": "年报",
         "ITEM_NAME": "租赁负债", "AMOUNT": "800"},
        {"REPORT_DATE": "2024-12-31", "REPORT_TYPE": "年报",
         "ITEM_NAME": "预付款项", "AMOUNT": "777"},
        # 中报不应计入年度汇总
        {"REPORT_DATE": "2024-06-30", "REPORT_TYPE": "中报",
         "ITEM_NAME": "现金及现金等价物", "AMOUNT": "999"},
    ]

    def _load(self, wire):
        wire(
            by_report_name={
                "RPT_HKF10_FN_MAININDICATOR": self.HK_MAIN,
                "RPT_HKF10_FN_BALANCE": self.HK_BALANCE,
            }
        )
        return fundamentals._fetch_hk("00700.HK")

    def test_field_mapping(self, wire):
        quality = self._load(wire)

        assert quality[2024]["roe"] == 18.4  # ROE_AVG
        assert quality[2024]["roic"] == 14.1  # ROIC_YEARLY
        assert quality[2024]["debt_asset_ratio"] == 38.7
        assert quality[2024]["operating_cash"] == 9200.0

    def test_only_december_year_end_is_kept(self, wire):
        quality = self._load(wire)

        assert set(quality) == {2024}

    def test_cash_keywords_match_both_cash_items(self, wire):
        quality = self._load(wire)

        # 「现金及现金等价物」+「银行结余」= 6000 + 1500；中报的 999 不计
        assert quality[2024]["cash"] == 7500.0

    def test_debt_keywords_cover_loans_and_leases(self, wire):
        quality = self._load(wire)

        # 「短期借款」(含「借款」) + 「租赁负债」
        assert quality[2024]["interest_debt"] == 2800.0

    def test_unmatched_items_are_ignored(self, wire):
        quality = self._load(wire)

        # 「预付款项」既不是现金也不是负债，不能进任何一栏
        assert quality[2024]["cash"] + quality[2024]["interest_debt"] == 10300.0


class TestUSQuality:
    US_MAIN = [
        {
            "REPORT_TYPE": "2025/FY",
            "REPORT_DATE": "2026-01-25",
            "ROE_AVG": "91.7",
            "ROIC_YEARLY": "63.0",
            "DEBT_ASSET_RATIO": "35.2",
        },
        {
            "REPORT_TYPE": "2025/Q4",
            "REPORT_DATE": "2026-01-25",
            "ROE_AVG": "22.0",
        },
    ]

    US_BALANCE = [
        {"REPORT_TYPE": "2025/FY", "ITEM_NAME": "现金及现金等价物", "AMOUNT": "43000"},
        {"REPORT_TYPE": "2025/FY", "ITEM_NAME": "短期投资", "AMOUNT": "12000"},
        {"REPORT_TYPE": "2025/FY", "ITEM_NAME": "长期债务", "AMOUNT": "8500"},
        {"REPORT_TYPE": "2025/FY", "ITEM_NAME": "应付票据", "AMOUNT": "1500"},
        {"REPORT_TYPE": "2025/Q4", "ITEM_NAME": "现金及现金等价物", "AMOUNT": "999"},
    ]

    def _load(self, wire):
        wire(
            by_report_name={
                "RPT_USF10_FN_GMAININDICATOR": self.US_MAIN,
                "RPT_USF10_FN_BALANCE": self.US_BALANCE,
            }
        )
        return fundamentals._fetch_us("NVDA.O")

    def test_fiscal_year_parsed_from_fy_marker(self, wire):
        quality = self._load(wire)

        # REPORT_DATE 是 2026-01-25，但财年编号必须取 REPORT_TYPE 的 2025
        assert set(quality) == {2025}
        assert 2026 not in quality

    def test_quarter_rows_are_excluded(self, wire):
        quality = self._load(wire)

        # 2025/Q4 的 ROE_AVG=22.0 不能覆盖年报值
        assert quality[2025]["roe"] == 91.7

    def test_operating_cash_is_always_none(self, wire):
        quality = self._load(wire)

        # 美股主要指标接口不返回 OCF，显式 None 以区别于 0
        assert quality[2025]["operating_cash"] is None

    def test_cash_includes_short_term_investments(self, wire):
        quality = self._load(wire)

        assert quality[2025]["cash"] == 55000.0

    def test_debt_keywords(self, wire):
        quality = self._load(wire)

        # 「长期债务」(含「债务」) + 「应付票据」
        assert quality[2025]["interest_debt"] == 10000.0


class TestHelpers:
    def test_annual_rows_keeps_latest_of_same_year(self):
        # 两条都必须以 12-31 结尾才能通过前置过滤；用「有无时间后缀」
        # 区分早晚，正是上游「原始记录」与「更正记录」的常见差异。
        rows = [
            {"REPORT_DATE": "2024-12-31", "id": "old"},
            {"REPORT_DATE": "2024-12-31 00:00:00", "id": "new"},
        ]
        result = fundamentals._annual_rows(rows)

        assert result[2024]["row"]["id"] == "new"

    def test_annual_rows_requires_december_31(self):
        rows = [
            {"REPORT_DATE": "2024-06-30"},
            {"REPORT_DATE": "2024-12-31"},
        ]
        result = fundamentals._annual_rows(rows)

        assert set(result) == {2024}
        assert result[2024]["row"]["REPORT_DATE"] == "2024-12-31"

    def test_annual_rows_drops_short_dates(self):
        rows = [{"REPORT_DATE": ""}, {"REPORT_DATE": "20"}, {}]

        assert fundamentals._annual_rows(rows) == {}

    @pytest.mark.parametrize(
        "row,expected",
        [
            ({"REPORT_DATE": "2024-12-31", "DATE_TYPE_CODE": "001"}, True),
            ({"REPORT_DATE": "2024-06-30", "DATE_TYPE_CODE": "001"}, True),
            ({"REPORT_DATE": "2024-06-30", "REPORT_TYPE": "年报"}, True),
            ({"REPORT_DATE": "2024-06-30", "REPORT_TYPE": "中报"}, False),
            ({"REPORT_DATE": "2014-12-31"}, False),
            ({"REPORT_DATE": ""}, False),
            # 三个条件是 OR，最后一条兜底是「日期落在 12-31」。
            # 港美股常见：既不是 001 也不带「年报」字样，只能靠日期判定。
            # 缺了这条用例，删掉 12-31 判断测试也不会红。
            ({"REPORT_DATE": "2024-12-31", "DATE_TYPE_CODE": "003",
              "REPORT_TYPE": "其他"}, True),
            ({"REPORT_DATE": "2024-06-30", "DATE_TYPE_CODE": "003",
              "REPORT_TYPE": "其他"}, False),
        ],
    )
    def test_is_annual(self, row, expected):
        assert fundamentals._is_annual(row) is expected

    def test_sum_items_prioritises_cash_over_debt(self):
        # elif 而非 if：同一科目名同时命中两类关键词时只能记一次，
        # 且优先记作现金。若改成两个独立 if，这类科目会被两边都累加，
        # 现金与有息负债同时虚增，净现金比随之失真。
        rows = [
            {"REPORT_DATE": "2024-12-31", "REPORT_TYPE": "年报",
             "ITEM_NAME": "现金质押借款", "AMOUNT": "100"},
        ]
        totals = fundamentals._sum_items(rows, ("现金",), ("借款",))

        assert totals[2024]["cash"] == 100.0
        assert totals[2024]["interest_debt"] == 0.0

    def test_sum_items_skips_none_amounts(self):
        rows = [
            {"REPORT_DATE": "2024-12-31", "REPORT_TYPE": "年报",
             "ITEM_NAME": "现金", "AMOUNT": None},
            {"REPORT_DATE": "2024-12-31", "REPORT_TYPE": "年报",
             "ITEM_NAME": "现金", "AMOUNT": "100"},
        ]
        totals = fundamentals._sum_items(rows, ("现金",), ("借款",))

        assert totals[2024]["cash"] == 100.0

    @pytest.mark.parametrize(
        "code,expected",
        [
            ("600519.SH", "a"),
            ("000001.SZ", "a"),
            ("430047.BJ", "a"),
            ("00700.HK", "hk"),
            ("NVDA.O", "us"),
            ("aapl", "us"),
        ],
    )
    def test_dispatch_by_suffix(self, monkeypatch, code, expected):
        calls = {}
        for name, key in (
            ("_fetch_a_share", "a"),
            ("_fetch_hk", "hk"),
            ("_fetch_us", "us"),
        ):
            monkeypatch.setattr(
                fundamentals, name, lambda c, _k=key: calls.setdefault("hit", _k) or {}
            )

        fundamentals.fetch_quality_metrics(code)
        assert calls["hit"] == expected
