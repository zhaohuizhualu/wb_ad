"""持久化等价性契约：ORM 模型必须与历史裸 sqlite 建表语句等价。

这是 W1 的核心安全网。历史上有 6 张表由手写 `CREATE TABLE` 建立
（portfolio / closed_stocks / closed_options / dividends / decision_logs /
kline_cache），迁移到 SQLAlchemy 时只要列名、类型亲和性、可空性、
默认值、主键自增、唯一约束有一处不一致，就会在生产库上**静默**丢数据
或写错值——本地新库看不出问题。

所以这里把「旧 DDL 产生的结构」与「ORM 产生的结构」逐表逐列比对。
"""
import sqlite3
from pathlib import Path

import pytest
from sqlalchemy import create_engine

from app.core.config import settings
from app.models.models import Base


# (表名, 模块, 初始化函数, 调用参数)
LEGACY_INITIALISERS = [
    ("portfolio", "app.api.portfolio", "_init_portfolio_table", ()),
    ("closed_stocks", "app.api.closed_positions", "_init_tables", ()),
    ("closed_options", "app.api.closed_positions", "_init_tables", ()),
    ("dividends", "app.api.dividends", "_init_table", ()),
    ("decision_logs", "app.api.decision_logs", "_init_table", ()),
    ("kline_cache", "app.api.valuation", "_kline_persist_set", ("__schema_probe__", 1.0)),
]


def _affinity(declared_type: str) -> str:
    """SQLite 类型亲和性规则（决定列的存储与比较行为）。"""
    t = (declared_type or "").upper()
    if "INT" in t:
        return "INTEGER"
    if any(k in t for k in ("CHAR", "CLOB", "TEXT")):
        return "TEXT"
    if "BLOB" in t or not t:
        return "BLOB"
    if any(k in t for k in ("REAL", "FLOA", "DOUB")):
        return "REAL"
    return "NUMERIC"


def _default(raw):
    if raw is None:
        return None
    return str(raw).strip().strip("'\"").strip()


def describe(db_path: Path, table: str) -> dict:
    conn = sqlite3.connect(str(db_path))
    try:
        cols = conn.execute(f'PRAGMA table_info("{table}")').fetchall()
        if not cols:
            pytest.fail(f'表 {table} 不存在于 {db_path.name}')
        columns = {
            row[1]: {
                "affinity": _affinity(row[2]),
                # SQLite 对 `INTEGER PRIMARY KEY` 的 PRAGMA 恒报 notnull=0，
                # 但主键实际不允许为 NULL（写入即报错或自增）。ORM 会显式生成
                # NOT NULL，两者语义相同，这里按主键归一化后再比较。
                "notnull": True if row[5] else bool(row[3]),
                "default": _default(row[4]),
                "pk": row[5],
            }
            for row in cols
        }
        # 唯一约束（legacy 用 UNIQUE 关键字，ORM 用 unique=True，两者都表现为唯一索引）
        unique_sets = []
        for idx in conn.execute(f'PRAGMA index_list("{table}")').fetchall():
            if not idx[2]:  # 非唯一索引
                continue
            idx_name = idx[1]
            cols_in_idx = tuple(
                r[2] for r in conn.execute(f'PRAGMA index_info("{idx_name}")').fetchall()
            )
            unique_sets.append(cols_in_idx)
        ddl = conn.execute(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name=?", (table,)
        ).fetchone()
        return {
            "columns": columns,
            "unique": sorted(unique_sets),
            "autoincrement": bool(ddl and "AUTOINCREMENT" in (ddl[0] or "").upper()),
        }
    finally:
        conn.close()


@pytest.fixture(scope="module")
def legacy_schema(tmp_path_factory):
    """跑一遍历史初始化函数，得到旧版建表结果。"""
    tmp = tmp_path_factory.mktemp("legacy")
    (tmp / "data").mkdir()
    original = settings.BASE_DIR
    settings.BASE_DIR = tmp
    try:
        import importlib

        for _table, module_path, func_name, args in LEGACY_INITIALISERS:
            module = importlib.import_module(module_path)
            getattr(module, func_name)(*args)
        db_path = tmp / "data" / "db.sqlite3"
        return {table: describe(db_path, table) for table, *_ in LEGACY_INITIALISERS}
    finally:
        settings.BASE_DIR = original


@pytest.fixture(scope="module")
def orm_schema(tmp_path_factory):
    """仅用 ORM 元数据建库，得到新版建表结果。"""
    tmp = tmp_path_factory.mktemp("orm")
    engine = create_engine(f"sqlite:///{tmp / 'orm.sqlite3'}")
    Base.metadata.create_all(bind=engine)
    db_path = tmp / "orm.sqlite3"
    return {table: describe(db_path, table) for table, *_ in LEGACY_INITIALISERS}


@pytest.mark.parametrize("table", [t for t, *_ in LEGACY_INITIALISERS])
def test_table_is_modelled(table, legacy_schema, orm_schema):
    assert table in orm_schema, f"{table} 缺少对应的 ORM 模型"


@pytest.mark.parametrize("table", [t for t, *_ in LEGACY_INITIALISERS])
def test_columns_match_legacy(table, legacy_schema, orm_schema):
    legacy = legacy_schema[table]["columns"]
    orm = orm_schema.get(table, {}).get("columns", {})

    assert set(orm) == set(legacy), (
        f"{table} 列集合不一致：缺少 {sorted(set(legacy) - set(orm))}，"
        f"多出 {sorted(set(orm) - set(legacy))}"
    )
    for column, spec in legacy.items():
        for key, value in spec.items():
            assert orm[column][key] == value, (
                f"{table}.{column} 的 {key} 不一致：legacy={value!r} orm={orm[column][key]!r}"
            )


@pytest.mark.parametrize("table", [t for t, *_ in LEGACY_INITIALISERS])
def test_key_constraints_match_legacy(table, legacy_schema, orm_schema):
    legacy = legacy_schema[table]
    orm = orm_schema.get(table, {"unique": [], "autoincrement": False})

    assert orm["unique"] == legacy["unique"], (
        f"{table} 唯一约束不一致：legacy={legacy['unique']} orm={orm['unique']}"
    )
    assert orm["autoincrement"] == legacy["autoincrement"], (
        f"{table} AUTOINCREMENT 不一致（删除末行后 id 是否复用会变）："
        f"legacy={legacy['autoincrement']} orm={orm['autoincrement']}"
    )
