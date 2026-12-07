from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional

router = APIRouter()


def _get_db_connection():
    import sqlite3
    from app.core.config import settings
    return sqlite3.connect(str(settings.BASE_DIR / 'data' / 'db.sqlite3'))


def _init_table():
    conn = _get_db_connection()
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS dividends (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            code VARCHAR NOT NULL,
            name VARCHAR NOT NULL,
            market VARCHAR NOT NULL DEFAULT 'A股',
            shares FLOAT NOT NULL DEFAULT 0,
            dividend_per_share FLOAT,
            pay_date VARCHAR,
            notes TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    conn.commit()
    conn.close()


FIELDS = ['id', 'code', 'name', 'market', 'shares', 'dividend_per_share', 'pay_date', 'notes']


# ---------- Pydantic Models ----------

class DividendCreate(BaseModel):
    code: str
    name: str
    market: str = 'A股'
    shares: float
    dividend_per_share: Optional[float] = None
    pay_date: Optional[str] = None
    notes: Optional[str] = None


class DividendUpdate(BaseModel):
    code: Optional[str] = None
    name: Optional[str] = None
    market: Optional[str] = None
    shares: Optional[float] = None
    dividend_per_share: Optional[float] = None
    pay_date: Optional[str] = None
    notes: Optional[str] = None


def _enrich(row: tuple) -> dict:
    """补充计算：总额 = 数量 × 每股股息。"""
    item = dict(zip(FIELDS, row))
    shares = item.get('shares') or 0
    dps = item.get('dividend_per_share')
    total = shares * dps if dps is not None else None
    item['total'] = round(total, 2) if total is not None else None
    return item


# ---------- API ----------

@router.get('/dividends')
def list_dividends(market: Optional[str] = None):
    _init_table()
    conn = _get_db_connection()
    cursor = conn.cursor()
    if market:
        cursor.execute('SELECT %s FROM dividends WHERE market = ? ORDER BY pay_date DESC, id DESC' % ','.join(FIELDS), (market,))
    else:
        cursor.execute('SELECT %s FROM dividends ORDER BY market, pay_date DESC, id DESC' % ','.join(FIELDS))
    rows = cursor.fetchall()
    conn.close()
    return [_enrich(r) for r in rows]


@router.post('/dividends')
def add_dividend(item: DividendCreate):
    _init_table()
    conn = _get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute('''
            INSERT INTO dividends (code, name, market, shares, dividend_per_share, pay_date, notes)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        ''', (item.code, item.name, item.market, item.shares,
              item.dividend_per_share, item.pay_date, item.notes))
        conn.commit()
        new_id = cursor.lastrowid
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=400, detail=str(e))
    finally:
        conn.close()
    return {'success': True, 'id': new_id}


@router.put('/dividends/{item_id}')
def update_dividend(item_id: int, item: DividendUpdate):
    _init_table()
    conn = _get_db_connection()
    cursor = conn.cursor()
    cursor.execute('SELECT id FROM dividends WHERE id = ?', (item_id,))
    if not cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail='记录不存在')

    fields = ['code', 'name', 'market', 'shares', 'dividend_per_share', 'pay_date', 'notes']
    updates, params = [], []
    data = item.dict(exclude_unset=True)
    for f in fields:
        if f in data and data[f] is not None:
            updates.append(f'{f} = ?')
            params.append(data[f])
    if not updates:
        conn.close()
        raise HTTPException(status_code=400, detail='没有要更新的字段')
    params.append(item_id)
    cursor.execute(f"UPDATE dividends SET {', '.join(updates)} WHERE id = ?", params)
    conn.commit()
    conn.close()
    return {'success': True, 'id': item_id}


@router.delete('/dividends/{item_id}')
def delete_dividend(item_id: int):
    _init_table()
    conn = _get_db_connection()
    cursor = conn.cursor()
    cursor.execute('DELETE FROM dividends WHERE id = ?', (item_id,))
    conn.commit()
    deleted = cursor.rowcount
    conn.close()
    if deleted == 0:
        raise HTTPException(status_code=404, detail='记录不存在')
    return {'success': True, 'id': item_id}
