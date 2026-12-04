from fastapi import APIRouter, Query
from sqlalchemy import text
from loguru import logger
import requests
import time

from app.core.database import SessionLocal, engine
from app.models.models import Company

router = APIRouter()


# ======================================================================
# 通用工具
# ======================================================================

def _get_secid(code: str) -> str:
    c = code.upper()
    if c.endswith('.SH'):
        return '1.' + c.replace('.SH', '')
    if c.endswith('.SZ'):
        return '0.' + c.replace('.SZ', '')
    if c.endswith('.BJ'):
        return '0.' + c.replace('.BJ', '')
    if c.endswith('.HK'):
        return '116.' + c.replace('.HK', '')
    if c.endswith('.O'):
        return '105.' + c.replace('.O', '')
    if c.endswith('.N'):
        return '106.' + c.replace('.N', '')
    if c.endswith('.A'):
        return '107.' + c.replace('.A', '')
    return '0.' + c


EM_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Referer': 'https://quote.eastmoney.com/',
}

# 股息率缓存
_dividend_cache = {"data": {}, "timestamp": 0}
DIVIDEND_CACHE_TTL = 86400  # 24h


# ======================================================================
# 实时估值（市值 / PE / PB / 股息率）
# ======================================================================

def _tencent_symbol(code: str) -> str:
    """东财代码 -> 腾讯行情代码：sh600519 / sz300750 / hk09992 / usAAPL"""
    c = code.upper()
    if c.endswith('.SH'):
        return 'sh' + c.replace('.SH', '')
    if c.endswith(('.SZ', '.BJ')):
        return 'sz' + c.replace('.SZ', '').replace('.BJ', '')
    if c.endswith('.HK'):
        return 'hk' + c.replace('.HK', '')
    # 美股：去后缀取纯 ticker
    for suffix in ('.O', '.N', '.A'):
        if c.endswith(suffix):
            return 'us' + c.replace(suffix, '')
    return 'us' + c


def fetch_realtime_valuation_tencent(code: str) -> dict:
    """腾讯行情兜底源（qt.gtimg.cn，稳定、GBK 编码）。

    字段位置（实测校准，2026-11-30）：
      A股: [3]价 [39]PE(TTM) [44]/[45]总市值(亿CNY) [46]PB [52]PE静 [53]PE(TTM)
      港股: [3]价 [39]PE(TTM) [44]/[45]总市值(亿HKD)
      美股: [3]价 [39]PE(TTM) [45]总市值(亿USD) [47]股息率% [51]PB
    市值统一乘 1e8 回原币种。
    """
    import re as _re
    symbol = _tencent_symbol(code)
    try:
        url = 'https://qt.gtimg.cn/q=%s' % symbol
        resp = requests.get(url, headers={
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Referer': 'https://gu.qq.com/',
        }, timeout=8)
        text = resp.content.decode('gbk', errors='ignore')
        m = _re.search(r'="([^"]+)"', text)
        if not m:
            return {}
        fields = m.group(1).split('~')
        if len(fields) < 46:
            return {}
        price = _num(fields[3])
        if price is None or price <= 0:
            return {}

        def at(idx):
            return _num(fields[idx]) if len(fields) > idx else None

        if symbol.startswith(('sh', 'sz')):
            # A股 [44]=[45]=总市值(亿) [46]=PB [52]=PE静
            market_cap = (at(44) or at(45))
            market_cap = market_cap * 1e8 if market_cap else None
            return {
                'price': price, 'name': fields[1],
                'market_cap': market_cap,
                'pe_ttm': at(53) or at(39),
                'pe_static': at(52),
                'pe_dynamic': None,
                'pb': at(46),
            }
        elif symbol.startswith('hk'):
            market_cap = (at(44) or at(45))
            market_cap = market_cap * 1e8 if market_cap else None
            return {
                'price': price, 'name': fields[1],
                'market_cap': market_cap,
                'pe_ttm': at(39),
                'pe_static': None,
                'pe_dynamic': None,
                'pb': None,
            }
        else:  # 美股 usXXXX
            market_cap = at(45)  # 亿 USD
            market_cap = market_cap * 1e8 if market_cap else None
            return {
                'price': price, 'name': fields[1],
                'market_cap': market_cap,
                'pe_ttm': at(39),
                'pe_static': None,
                'pe_dynamic': None,
                'pb': at(51),
            }
    except Exception as e:
        logger.warning('腾讯行情 {} 获取失败: {}', code, e)
        return {}


def fetch_realtime_valuation(code: str) -> dict:
    """实时估值：市值、PE(TTM)、PE(静)、PB。

    主源：东财 qt/stock/get（字段全：PE静/PE动/PB）
    兜底：腾讯 qt.gtimg.cn（东财 push2 对云服务器间歇性拒连时的备用路径）
    字段映射（东财）：f43价/f116市值/f162 PE静/f163 PE(TTM)/f164 PE动/f167 PB
    """
    secid = _get_secid(code)
    params = {
        'secid': secid,
        'fields': 'f43,f57,f58,f116,f162,f163,f164,f167',
        'fltt': 2,
    }
    for scheme in ('https', 'http'):
        for attempt in range(2):
            try:
                url = '%s://push2.eastmoney.com/api/qt/stock/get' % scheme
                resp = requests.get(url, params=params, headers=EM_HEADERS, timeout=8)
                d = resp.json().get('data')
                if d and d.get('f43') is not None:
                    return {
                        'price': d.get('f43'),
                        'name': d.get('f58'),
                        'market_cap': d.get('f116'),
                        'pe_ttm': d.get('f163') or None,
                        'pe_static': d.get('f162') or None,   # 美股此字段常为0，归一为None
                        'pe_dynamic': d.get('f164') or None,
                        'pb': d.get('f167') or None,
                    }
            except Exception as e:
                logger.warning('获取 {} 实时估值 {} 第{}次: {}', code, scheme, attempt + 1, e)
            time.sleep(0.5)

    # ---- 兜底：腾讯行情 ----
    result = fetch_realtime_valuation_tencent(code)
    if result:
        logger.info('{} 使用腾讯兜底源', code)
        return result
    return {}


def fetch_dividend_yield(code: str, market_cap: float = None) -> float:
    """近12个月每股分红合计 / 最新价 → 股息率(%)。

    A股用 RPT_SHAREBONUS_DET（PRETAX_BONUS_RMB 是每10股税前派息，需 /10）。
    港美股暂不支持（接口口径不同），返回 None。
    """
    c = code.upper()
    if c.endswith(('.SH', '.SZ', '.BJ')):
        try:
            now = time.time()
            if now - _dividend_cache['timestamp'] > DIVIDEND_CACHE_TTL:
                _dividend_cache['data'] = {}
                _dividend_cache['timestamp'] = now
            if c in _dividend_cache['data']:
                return _dividend_cache['data'][c]

            security_code = c.split('.')[0]
            url = 'https://datacenter.eastmoney.com/securities/api/data/v1/get'
            params = {
                'reportName': 'RPT_SHAREBONUS_DET',
                'columns': 'ALL',
                'filter': '(SECURITY_CODE="%s")' % security_code,
                'pageNumber': 1,
                'pageSize': 50,
                'sortColumns': 'EX_DIVIDEND_DATE',
                'sortTypes': '-1',
            }
            resp = requests.get(url, params=params, headers=EM_HEADERS, timeout=10)
            rows = (resp.json().get('result') or {}).get('data') or []

            # 近12个月除息日的分红合计
            cutoff = time.time() - 365 * 86400
            total = 0.0
            for r in rows:
                ex_date = r.get('EX_DIVIDEND_DATE') or ''
                if not ex_date:
                    continue
                try:
                    import datetime
                    dt = datetime.datetime.strptime(ex_date[:10], '%Y-%m-%d')
                except Exception:
                    continue
                if dt.timestamp() >= cutoff:
                    bonus = r.get('PRETAX_BONUS_RMB')  # 每10股
                    if bonus:
                        total += float(bonus) / 10.0
            yield_pct = total if total else None
            _dividend_cache['data'][c] = yield_pct
            return yield_pct
        except Exception as e:
            logger.warning('获取 {} 股息率失败: {}', code, e)
            return None
    return None


# ======================================================================
# 历史质量指标（ROE / ROIC / 资产负债率 / 净现比 / 货币资金 vs 有息负债）
# ======================================================================

def _em_request(report_name, stock_code, page_size=60, source=None):
    """东方财富 datacenter 通用请求。"""
    url = 'https://datacenter.eastmoney.com/securities/api/data/v1/get'
    params = {
        'reportName': report_name,
        'columns': 'ALL',
        'filter': '(SECUCODE="%s")' % stock_code,
        'pageNumber': 1,
        'pageSize': page_size,
        'sortColumns': 'REPORT_DATE',
        'sortTypes': '-1',
    }
    if source:
        params['source'] = source
        params['client'] = 'PC'
    try:
        resp = requests.get(url, params=params, headers=EM_HEADERS, timeout=30)
        if resp.status_code != 200:
            return []
        data = resp.json()
        result = data.get('result')
        if isinstance(result, dict):
            return result.get('data') or []
        return []
    except Exception as e:
        logger.warning('请求 {} 失败: {}', report_name, e)
        return []


def _num(v):
    if v is None:
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _fetch_a_quality(code: str):
    """A 股：主要指标(ROE/ROIC/负债率) + 资产负债表(货币资金/有息负债) + 现金流。"""
    quality = {}   # year -> {...}
    # 1) F10 主要指标（年报口径）
    url = 'https://datacenter.eastmoney.com/securities/api/data/get'
    params = {
        'type': 'RPT_F10_FINANCE_MAINFINADATA',
        'sty': 'ALL',
        'filter': '(SECUCODE="%s")' % code,
        'p': 1, 'ps': 60, 'sr': -1, 'st': 'REPORT_DATE',
        'source': 'HSF10', 'client': 'PC',
    }
    try:
        resp = requests.get(url, params=params, headers=EM_HEADERS, timeout=30)
        rows = (resp.json().get('result') or {}).get('data') or []
    except Exception as e:
        logger.warning('获取 {} 主要指标失败: {}', code, e)
        rows = []
    for r in rows:
        if r.get('REPORT_TYPE') != '年报':
            continue
        year = int((r.get('REPORT_DATE') or '')[:4])
        if year < 2015:
            continue
        quality[year] = {
            'roe': _num(r.get('ROEJQ')),          # 加权ROE
            'roic': _num(r.get('ROIC')),
            'debt_asset_ratio': _num(r.get('ZCFZL')),
            'ocf_ps': _num(r.get('MGJYXJJE')),     # 每股经营现金流
            'eps': _num(r.get('EPSJB')),           # 每股收益
            'bps': _num(r.get('BPS')),
        }
    time.sleep(0.5)

    # 2) 资产负债表（年报）：货币资金、有息负债（短期借款+长期借款+应付债券+一年内到期）
    bal_rows = _em_request('RPT_DMSK_FN_BALANCE', code, page_size=60)
    bal_by_year = {}
    for r in bal_rows:
        rtype = (r.get('REPORT_TYPE_CODE') or '')
        date = r.get('REPORT_DATE') or ''
        if len(date) < 4:
            continue
        year = int(date[:4])
        if year < 2015:
            continue
        # REPORT_TYPE_CODE 001=年报（近似：12-31 日期）
        if '12-31' not in date:
            continue
        if year not in bal_by_year or date > bal_by_year[year]['date']:
            bal_by_year[year] = {'date': date, 'row': r}
    for year, entry in bal_by_year.items():
        r = entry['row']
        cash = _num(r.get('MONETARYFUNDS')) or 0.0
        interest_debt = 0.0
        for k in ('SHORT_LOAN', 'LONG_LOAN', 'BOND_PAYABLE', 'NONCURRENT_LIAB_1YEAR'):
            v = _num(r.get(k))
            if v:
                interest_debt += v
        if year in quality:
            quality[year]['cash'] = cash
            quality[year]['interest_debt'] = interest_debt
    time.sleep(0.5)

    # 3) 现金流量表（年报）：经营现金流净额（DMSK 接口）
    cf_rows = _em_request('RPT_DMSK_FN_CASHFLOW', code, page_size=60)
    cf_by_year = {}
    for r in cf_rows:
        date = r.get('REPORT_DATE') or ''
        if len(date) < 4 or '12-31' not in date:
            continue
        year = int(date[:4])
        if year < 2015:
            continue
        if year not in cf_by_year or date > cf_by_year[year]['date']:
            cf_by_year[year] = {'date': date, 'row': r}
    for year, entry in cf_by_year.items():
        r = entry['row']
        if year in quality:
            quality[year]['operating_cash'] = _num(r.get('NETCASH_OPERATE'))
    return quality


def _fetch_hk_quality(code: str):
    """港股：主要指标(ROE_AVG/ROIC_YEARLY/DEBT_ASSET_RATIO) + 资产负债表明细。"""
    quality = {}
    rows = _em_request('RPT_HKF10_FN_MAININDICATOR', code, page_size=60, source='F10')
    for r in rows:
        date = r.get('REPORT_DATE') or ''
        if len(date) < 4 or '12-31' not in date:
            continue
        year = int(date[:4])
        if year < 2015:
            continue
        quality[year] = {
            'roe': _num(r.get('ROE_AVG')),
            'roic': _num(r.get('ROIC_YEARLY')),
            'debt_asset_ratio': _num(r.get('DEBT_ASSET_RATIO')),
            'operating_cash': _num(r.get('NETCASH_OPERATE')),
        }
    time.sleep(0.5)

    # 资产负债表明细：STD_ITEM_CODE 需要映射
    bal_rows = _em_request('RPT_HKF10_FN_BALANCE', code, page_size=500, source='F10')
    # 现金类: 003001002(现金及等价物)附近 / 借款类。用 ITEM_NAME 关键字匹配更稳。
    items_by_year = {}
    for r in bal_rows:
        date = r.get('REPORT_DATE') or ''
        rtype = r.get('DATE_TYPE_CODE')
        if len(date) < 4:
            continue
        year = int(date[:4])
        if year < 2015:
            continue
        is_annual = (rtype == '001') or ('年报' in (r.get('REPORT_TYPE') or '')) or '12-31' in date
        if not is_annual:
            continue
        items_by_year.setdefault(year, []).append(
            (r.get('ITEM_NAME') or '', _num(r.get('AMOUNT')))
        )
    for year, items in items_by_year.items():
        if year not in quality:
            continue
        cash, interest_debt = 0.0, 0.0
        for name, amount in items:
            if amount is None:
                continue
            if any(k in name for k in ('现金', '银行结余')):
                cash += amount
            elif any(k in name for k in ('借款', '应付债券', '租赁负债')):
                interest_debt += amount
        quality[year]['cash'] = cash
        quality[year]['interest_debt'] = interest_debt
    return quality


def _fetch_us_quality(code: str):
    """美股：主要指标(ROE_AVG/DEBT_ASSET_RATIO) + 资产负债表明细。"""
    quality = {}
    rows = _em_request('RPT_USF10_FN_GMAININDICATOR', code, page_size=60, source='F10')
    import re
    for r in rows:
        report_type = r.get('REPORT_TYPE') or ''
        m = re.match(r'^(\d{4})/FY$', report_type)
        if not m:
            continue
        year = int(m.group(1))
        if year < 2015:
            continue
        quality[year] = {
            'roe': _num(r.get('ROE_AVG')),
            'roic': _num(r.get('ROIC_YEARLY')),
            'debt_asset_ratio': _num(r.get('DEBT_ASSET_RATIO')),
            'operating_cash': None,
        }
    time.sleep(0.5)

    bal_rows = _em_request('RPT_USF10_FN_BALANCE', code, page_size=500, source='F10')
    items_by_year = {}
    for r in bal_rows:
        report_type = r.get('REPORT_TYPE') or ''
        m = re.match(r'^(\d{4})/FY$', report_type)
        if not m:
            continue
        year = int(m.group(1))
        if year < 2015:
            continue
        items_by_year.setdefault(year, []).append(
            (r.get('ITEM_NAME') or '', _num(r.get('AMOUNT')))
        )
    for year, items in items_by_year.items():
        if year not in quality:
            continue
        cash, interest_debt = 0.0, 0.0
        for name, amount in items:
            if amount is None:
                continue
            if any(k in name for k in ('现金', '现金及等价物', '短期投资')):
                cash += amount
            elif any(k in name for k in ('借款', '债务', '应付票据', '租赁负债')):
                interest_debt += amount
        quality[year]['cash'] = cash
        quality[year]['interest_debt'] = interest_debt
    return quality


def fetch_quality_metrics(code: str) -> dict:
    c = code.upper()
    if c.endswith(('.SH', '.SZ', '.BJ')):
        return _fetch_a_quality(c)
    if c.endswith('.HK'):
        return _fetch_hk_quality(c)
    return _fetch_us_quality(c)


# ======================================================================
# 净现比补充：从已有 core_metrics 取净利润，从现金流取 OCF
# ======================================================================

def _attach_net_cash_ratio(quality: dict, company_id: int) -> dict:
    """净现比 = 经营现金流净额 / 净利润。净利润从 core_metrics 表读取。"""
    from app.models.models import CoreMetric
    db = SessionLocal()
    try:
        metrics = (
            db.query(CoreMetric)
            .filter(CoreMetric.company_id == company_id, CoreMetric.report_type == 'annual')
            .all()
        )
        net_by_year = {m.report_year: m.net_profit for m in metrics}
    finally:
        db.close()
    for year, q in quality.items():
        ocf = q.get('operating_cash')
        np_ = net_by_year.get(year)
        if ocf is not None and np_:
            q['net_cash_ratio'] = round(ocf / np_, 2)
        else:
            q['net_cash_ratio'] = None
    return quality


# ======================================================================
# 指数行情（收益率对比用）
# ======================================================================

INDEX_SECIDS = {
    '沪深300': '1.000300',
    '标普500': '100.SPX',
    '纳斯达克100': '100.NDX',
}


# 指数的腾讯行情代码（个股走 _tencent_symbol 通用转换）
TENCENT_INDEX_SYMBOLS = {
    '1.000300': 'sh000300',   # 沪深300
    '100.SPX': 'usINX',       # 标普500
    '100.NDX': 'usNDX',       # 纳斯达克100
}


def _secid_to_tencent(secid: str):
    """东财 secid -> 腾讯代码。指数走映射表，个股按市场前缀转换。"""
    if secid in TENCENT_INDEX_SYMBOLS:
        return TENCENT_INDEX_SYMBOLS[secid]
    market, code = secid.split('.', 1) if '.' in secid else ('', secid)
    if market == '1':
        return 'sh' + code          # 沪
    if market in ('0',):
        return 'sz' + code          # 深/北
    if market == '116':
        return 'hk' + code          # 港
    if market in ('105', '106', '107'):
        return 'us' + code          # 美
    return None


def fetch_index_kline(secid: str, beg: str, end: str):
    """取日K收盘价。主源东财 push2his 快速失败，降级腾讯 ifzq（主力路径）。"""
    params = {
        'secid': secid,
        'fields1': 'f1,f2,f3',
        'fields2': 'f51,f53',   # date, close
        'klt': 101,             # 日线
        'fqt': 1,
        'beg': beg,
        'end': end,
    }
    # 东财单次尝试（拒连时 8s 超时即走兜底，不反复重试拖慢整体）
    try:
        url = 'https://push2his.eastmoney.com/api/qt/stock/kline/get'
        resp = requests.get(url, params=params, headers=EM_HEADERS, timeout=8)
        data = resp.json()
        klines = (data.get('data') or {}).get('klines') or []
        if klines:
            return [
                {'date': k.split(',')[0], 'close': float(k.split(',')[1])}
                for k in klines
            ]
    except Exception as e:
        logger.warning('东财K线 {} 失败，转腾讯: {}', secid, e)

    # ---- 兜底：腾讯历史K线（带重试） ----
    tencent_symbol = _secid_to_tencent(secid)
    if tencent_symbol:
        for attempt in range(3):
            try:
                beg_fmt = '%s-%s-%s' % (beg[:4], beg[4:6], beg[6:8])
                end_fmt = '%s-%s-%s' % (end[:4], end[4:6], end[6:8])
                url = 'https://web.ifzq.gtimg.cn/appstock/app/fqkline/get'
                params = {
                    'param': '%s,day,%s,%s,320,qfq' % (tencent_symbol, beg_fmt, end_fmt),
                }
                resp = requests.get(url, headers=EM_HEADERS, timeout=10)
                data = resp.json()
                # 结构: data -> {symbol} -> {day|qfqday: [[date, open, close, high, low, vol], ...]}
                sym_data = (data.get('data') or {}).get(tencent_symbol) or {}
                rows = sym_data.get('day') or sym_data.get('qfqday') or []
                result = [
                    {'date': r[0], 'close': float(r[2])}
                    for r in rows if len(r) >= 3
                ]
                if result:
                    logger.info('K线使用腾讯兜底源 {} ({}条, 第{}次尝试)', secid, len(result), attempt + 1)
                    return result
            except Exception as e:
                logger.warning('腾讯K线 {} 第{}次失败: {}', secid, attempt + 1, e)
            time.sleep(0.5)
    return []


def get_year_end_close(secid: str, year: int):
    """取某年最后一个交易日收盘价。"""
    klines = fetch_index_kline(secid, '%d0101' % year, '%d1231' % year)
    if klines:
        return klines[-1]['close'], klines[-1]['date']
    # 年末数据可能未生成，再试上一年末
    return None, None


def get_index_current(secid: str):
    klines = fetch_index_kline(secid, '19900101', time.strftime('%Y%m%d'))
    if klines:
        return klines[-1]['close'], klines[-1]['date']
    return None, None


# ======================================================================
# API 路由
# ======================================================================

@router.get('/valuation')
def get_valuation(code: str = Query(...)):
    """公司详情页：估值快照 + 近十年质量指标。"""
    db = SessionLocal()
    try:
        company = db.query(Company).filter(Company.code == code.upper()).first()
        if not company:
            return {'error': 'company not found'}
        company_id = company.id
        currency = company.currency or 'CNY'
    finally:
        db.close()

    # 实时估值
    realtime = fetch_realtime_valuation(code)
    # 股息率 = 近12个月每股分红合计 / 最新价（realtime 失败时置空）
    dps = fetch_dividend_yield(code)
    price = realtime.get('price') if realtime else None
    if dps and price:
        realtime['dividend_yield'] = round(dps / price * 100, 2)
    else:
        realtime['dividend_yield'] = None

    # 质量指标（实时抓取，数量小不缓存）
    quality = fetch_quality_metrics(code)
    quality = _attach_net_cash_ratio(quality, company_id)

    return {
        'code': code.upper(),
        'currency': currency,
        'realtime': realtime,
        'quality': [
            {
                'year': year,
                'roe': q.get('roe'),
                'roic': q.get('roic'),
                'debt_asset_ratio': q.get('debt_asset_ratio'),
                'net_cash_ratio': q.get('net_cash_ratio'),
                'cash': q.get('cash'),
                'interest_debt': q.get('interest_debt'),
                'operating_cash': q.get('operating_cash'),
                'eps': q.get('eps'),
                'bps': q.get('bps'),
            }
            for year, q in sorted(quality.items(), reverse=True)
        ],
    }


# ======================================================================
# 指数对比 & 透视盈余
# ======================================================================

def _stock_year_start_price(code: str):
    """个股今年第一个交易日（或去年末）收盘价，用于 YTD。结果缓存 12h。"""
    import datetime
    from app.api.portfolio import _auto_complete_code
    full_code = _auto_complete_code(code)
    cache_key = 'ysp:%s' % full_code
    cached = _kline_cache.get(cache_key)
    if cached and time.time() - cached[0] < 12 * 3600:
        return cached[1], cached[2]

    secid = _get_secid(full_code)
    year = datetime.date.today().year
    # 取去年12月最后交易日到今年1月底，去年最后一个作为年初基准
    klines = fetch_index_kline(secid, '%d1201' % (year - 1), '%d0131' % year)
    result = (None, None)
    if klines:
        last_year_k = [k for k in klines if k['date'].startswith(str(year - 1))]
        if last_year_k:
            result = (last_year_k[-1]['close'], last_year_k[-1]['date'])
        else:
            result = (klines[0]['close'], klines[0]['date'])
    _kline_cache[cache_key] = (time.time(), result[0], result[1])
    return result


def _stock_current_price(code: str):
    v = fetch_realtime_valuation(code)
    return v.get('price')


# 年初基准/指数点位缓存：{key: (timestamp, value...)}
_kline_cache = {}
# YTD 响应级缓存：成功 30min，部分失败 5min（防抖动期反复慢查询）
_ytd_result_cache = {'ts': 0, 'ok': False, 'data': None}


@router.get('/portfolio/ytd-compare')
def portfolio_ytd_compare():
    """我的持仓 vs 三大指数的年度（YTD）收益率对比。

    响应级缓存：完整结果缓存30分钟；不完整结果缓存5分钟。
    年初基准价一年不变（缓存12h）；指数当前点位缓存30分钟；
    持仓现价直接用 portfolio 表里刷新股价时存下的值，不实时抓。
    """
    import datetime
    this_year = datetime.date.today().year

    # ---- 命中响应缓存直接返回 ----
    cache_age = time.time() - _ytd_result_cache['ts']
    if _ytd_result_cache['data'] is not None:
        ttl = 30 * 60 if _ytd_result_cache['ok'] else 5 * 60
        if cache_age < ttl:
            data = dict(_ytd_result_cache['data'])
            data['cached'] = True
            return data

    # ---- 指数 ----
    indexes = {}
    for name, secid in INDEX_SECIDS.items():
        try:
            # 上年末收盘（缓存 12h）
            prev_key = 'idx_prev:%s' % secid
            cached_prev = _kline_cache.get(prev_key)
            if cached_prev and time.time() - cached_prev[0] < 12 * 3600:
                prev_close = cached_prev[1]
            else:
                klines_prev = fetch_index_kline(secid, '%d1201' % (this_year - 1), '%d1231' % (this_year - 1))
                prev_close = klines_prev[-1]['close'] if klines_prev else None
                if prev_close:
                    _kline_cache[prev_key] = (time.time(), prev_close)

            # 当前点位（缓存 30min）
            cur_key = 'idx_cur:%s' % secid
            cached_cur = _kline_cache.get(cur_key)
            if cached_cur and time.time() - cached_cur[0] < 30 * 60:
                cur = cached_cur[1]
            else:
                klines_now = fetch_index_kline(secid, '%d0101' % this_year, time.strftime('%Y%m%d'))
                cur = klines_now[-1]['close'] if klines_now else None
                if cur:
                    _kline_cache[cur_key] = (time.time(), cur)

            if prev_close and cur:
                indexes[name] = round((cur / prev_close - 1) * 100, 2)
            else:
                indexes[name] = None
        except Exception as e:
            logger.warning('指数 {} 获取失败: {}', name, e)
            indexes[name] = None

    # ---- 我的持仓（加权 YTD）----
    # 读取 portfolio 表
    import sqlite3
    from app.core.config import settings
    db_path = settings.BASE_DIR / 'data' / 'db.sqlite3'
    conn = sqlite3.connect(str(db_path))
    cursor = conn.cursor()
    try:
        cursor.execute('SELECT code, name, market, shares, last_price FROM portfolio')
        rows = cursor.fetchall()
    except Exception:
        rows = []
    finally:
        conn.close()

    rates = _get_exchange_rates_public()

    total_value = 0.0
    weighted_sum = 0.0
    details = []
    for code, name, market, shares, last_price in rows:
        if not shares:
            continue
        rate = rates.get(market, 1.0)
        cur_price = last_price
        if cur_price is None:
            cur_price = _stock_current_price(code)
        if cur_price is None:
            continue
        base_price, base_date = _stock_year_start_price(code)
        value = cur_price * shares * rate
        total_value += value
        if base_price:
            yoy = (cur_price / base_price - 1) * 100
            weighted_sum += yoy * value
            details.append({
                'code': code, 'name': name,
                'base_price': base_price, 'base_date': base_date,
                'current_price': cur_price,
                'ytd': round(yoy, 2),
                'market_value_cny': round(value, 2),
            })
        else:
            details.append({
                'code': code, 'name': name,
                'base_price': None, 'base_date': None,
                'current_price': cur_price,
                'ytd': None,
                'market_value_cny': round(value, 2),
            })

    portfolio_ytd = round(weighted_sum / total_value, 2) if total_value > 0 else None

    result = {
        'year': this_year,
        'portfolio_ytd': portfolio_ytd,
        'indexes': indexes,
        'details': details,
        'generated_at': time.strftime('%Y-%m-%d %H:%M'),
    }

    # 完整结果缓存 30min；只要有指数缺失就按 5min 缓存（下次尽快重试）
    _ytd_result_cache['ts'] = time.time()
    _ytd_result_cache['ok'] = all(v is not None for v in indexes.values())
    _ytd_result_cache['data'] = result
    return result


def _get_exchange_rates_public():
    """复用 portfolio 模块的汇率逻辑。"""
    from app.api.portfolio import _get_exchange_rates
    try:
        return _get_exchange_rates()
    except Exception:
        return {'USD': 7.2, 'HKD': 0.92, 'CNY': 1.0}


@router.get('/portfolio/look-through')
def portfolio_look_through():
    """透视盈余：每个持仓归属我的净利润 + EPS 增速 vs 股价表现。"""
    import sqlite3
    import datetime
    from app.core.config import settings
    from app.models.models import CoreMetric

    db_path = settings.BASE_DIR / 'data' / 'db.sqlite3'
    conn = sqlite3.connect(str(db_path))
    cursor = conn.cursor()
    try:
        cursor.execute('SELECT code, name, market, shares, last_price FROM portfolio')
        rows = cursor.fetchall()
    except Exception:
        rows = []
    finally:
        conn.close()

    sdb = SessionLocal()
    try:
        company_by_code = {c.code: c for c in sdb.query(Company).all()}
        metrics_by_company = {}
        for c in sdb.query(Company).all():
            ms = (
                sdb.query(CoreMetric)
                .filter(CoreMetric.company_id == c.id, CoreMetric.report_type == 'annual')
                .order_by(CoreMetric.report_year.asc())
                .all()
            )
            metrics_by_company[c.code] = ms
    finally:
        sdb.close()

    result = []
    this_year = datetime.date.today().year
    for code, name, market, shares, last_price in rows:
        company = company_by_code.get(code.upper())
        if not company or not shares:
            continue
        ms = metrics_by_company.get(company.code, [])
        if not ms:
            continue

        latest = ms[-1]
        prev = ms[-2] if len(ms) >= 2 else None

        # 每股收益：用最新年度净利润 / 股本（从实时估值里拿不到股本，用 total shares 推算）
        # 简化：归属净利润 = 净利润 * (我的持股数 / 总股本)
        # 总股本从市值/股价推算
        realtime = fetch_realtime_valuation(company.code)
        market_cap = realtime.get('market_cap')
        price = last_price or realtime.get('price')
        if not market_cap or not price:
            result.append({'code': code, 'name': name, 'error': '无法获取市值'})
            continue
        total_shares = market_cap / price
        ownership = shares / total_shares if total_shares else None

        my_profit = latest.net_profit * ownership if ownership else None
        net_profit_yoy = latest.net_profit_yoy

        # 股价 YTD
        base_price, _ = _stock_year_start_price(company.code)
        price_ytd = ((price / base_price - 1) * 100) if base_price and price else None

        result.append({
            'code': company.code,
            'name': name,
            'market': market,
            'shares': shares,
            'ownership_pct': round(ownership * 100, 6) if ownership else None,
            'latest_year': latest.report_year,
            'net_profit': latest.net_profit,
            'my_profit': my_profit,
            'net_profit_yoy': net_profit_yoy,
            'price': price,
            'price_ytd': price_ytd,
            'currency': company.currency or 'CNY',
            'pe_ttm': realtime.get('pe_ttm'),
            'years_of_data': len(ms),
        })

    return {
        'items': result,
        'generated_at': time.strftime('%Y-%m-%d %H:%M'),
    }
