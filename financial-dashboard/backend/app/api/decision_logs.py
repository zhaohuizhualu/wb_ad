from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
import sqlite3

from app.core.config import settings

router = APIRouter()


class DecisionLogCreate(BaseModel):
    code: str
    name: str
    action: str = '买入'          # 买入 / 加仓 / 减仓 / 清仓 / 观察 / 复盘
    log_date: str
    thesis: Optional[str] = None        # 买入理由（生意模式一句话）
    valuation: Optional[str] = None     # 我的估值（毛估估）
    sell_condition: Optional[str] = None  # 卖出条件
    review: Optional[str] = None        # 复盘 / 对照检查


class DecisionLogUpdate(BaseModel):
    action: Optional[str] = None
    log_date: Optional[str] = None
    thesis: Optional[str] = None
    valuation: Optional[str] = None
    sell_condition: Optional[str] = None
    review: Optional[str] = None


def _conn():
    return sqlite3.connect(str(settings.BASE_DIR / 'data' / 'db.sqlite3'))


def _init_table():
    conn = _conn()
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS decision_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            code VARCHAR NOT NULL,
            name VARCHAR NOT NULL,
            action VARCHAR DEFAULT '买入',
            log_date VARCHAR NOT NULL,
            thesis TEXT,
            valuation TEXT,
            sell_condition TEXT,
            review TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')
    conn.commit()
    conn.close()


FIELDS = ['id', 'code', 'name', 'action', 'log_date', 'thesis', 'valuation', 'sell_condition', 'review', 'created_at', 'updated_at']


@router.get('/decision-logs')
def list_logs(code: str = None):
    _init_table()
    conn = _conn()
    cursor = conn.cursor()
    if code:
        cursor.execute('SELECT %s FROM decision_logs WHERE code = ? ORDER BY log_date DESC, id DESC' % ','.join(FIELDS), (code.upper(),))
    else:
        cursor.execute('SELECT %s FROM decision_logs ORDER BY log_date DESC, id DESC' % ','.join(FIELDS))
    rows = cursor.fetchall()
    conn.close()
    return [dict(zip(FIELDS, r)) for r in rows]


@router.post('/decision-logs')
def add_log(item: DecisionLogCreate):
    _init_table()
    conn = _conn()
    cursor = conn.cursor()
    try:
        cursor.execute('''
            INSERT INTO decision_logs (code, name, action, log_date, thesis, valuation, sell_condition, review)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ''', (item.code.upper(), item.name, item.action, item.log_date,
              item.thesis, item.valuation, item.sell_condition, item.review))
        conn.commit()
        new_id = cursor.lastrowid
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=400, detail=str(e))
    finally:
        conn.close()
    return {'success': True, 'id': new_id}


@router.put('/decision-logs/{log_id}')
def update_log(log_id: int, item: DecisionLogUpdate):
    _init_table()
    conn = _conn()
    cursor = conn.cursor()
    cursor.execute('SELECT id FROM decision_logs WHERE id = ?', (log_id,))
    if not cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail='日志不存在')

    updates, params = [], []
    field_map = {
        'action': item.action, 'log_date': item.log_date,
        'thesis': item.thesis, 'valuation': item.valuation,
        'sell_condition': item.sell_condition, 'review': item.review,
    }
    for field, value in field_map.items():
        if value is not None:
            updates.append(f'{field} = ?')
            params.append(value)
    if not updates:
        conn.close()
        raise HTTPException(status_code=400, detail='没有要更新的字段')

    params.append(log_id)
    cursor.execute(f"UPDATE decision_logs SET {', '.join(updates)}, updated_at = CURRENT_TIMESTAMP WHERE id = ?", params)
    conn.commit()
    conn.close()
    return {'success': True, 'id': log_id}


@router.delete('/decision-logs/{log_id}')
def delete_log(log_id: int):
    _init_table()
    conn = _conn()
    cursor = conn.cursor()
    cursor.execute('DELETE FROM decision_logs WHERE id = ?', (log_id,))
    conn.commit()
    deleted = cursor.rowcount
    conn.close()
    if deleted == 0:
        raise HTTPException(status_code=404, detail='日志不存在')
    return {'success': True, 'id': log_id}
