"""持久化等价性契约：ORM 模型必须与历史裸 sqlite 建表语句等价。

背景：迁移前有 6 张表由手写 `CREATE TABLE` 建立（portfolio / closed_stocks /
closed_options / dividends / decision_logs / kline_cache）。迁到 SQLAlchemy 时
只要列名、类型亲和性、可空性、默认值、主键自增、唯一约束有一处不一致，
在**已有生产库**上就会静默丢数据或写错值——新建的空库看不出问题。

做法：`tests/fixtures/legacy_schema.json` 是迁移前那一版 DDL 跑出来的结构快照
（一次性生成，之后冻结），本测试断言 ORM 元数据建出的库与之完全一致。

这意味着「改这些模型」等于「改线上库结构」，必须显式更新快照并做数据迁移，
不能顺手改。
"""
import json
import sqlite3
from pathlib import Path

import pytest
from sqlalchemy import create_engine

from app.models.models import Base

FIXTURE = Path(__file__).parent / "fixtures" / "legacy_schema.json"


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
        assert cols, f"表 {table} 不存在"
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
        unique_sets = []
        for idx in conn.execute(f'PRAGMA index_list("{table}")').fetchall():
            if not idx[2]:
                continue
            unique_sets.append(tuple(
                r[2] for r in conn.execute(f'PRAGMA index_info("{idx[1]}")').fetchall()
            ))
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
def legacy_schema():
    return json.loads(FIXTURE.read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def orm_descriptions(tmp_path_factory, legacy_schema):
    tmp = tmp_path_factory.mktemp("orm")
    db_path = tmp / "orm.sqlite3"
    engine = create_engine(f"sqlite:///{db_path}")
    Base.metadata.create_all(bind=engine)
    engine.dispose()
    return {table: describe(db_path, table) for table in legacy_schema}


def test_fixture_covers_six_legacy_tables(legacy_schema):
    assert set(legacy_schema) == {
        "portfolio", "closed_stocks", "closed_options",
        "dividends", "decision_logs", "kline_cache",
    }


@pytest.mark.parametrize("table", [
    "portfolio", "closed_stocks", "closed_options",
    "dividends", "decision_logs", "kline_cache",
])
def test_columns_match_legacy(table, legacy_schema, orm_descriptions):
    legacy = legacy_schema[table]["columns"]
    orm = orm_descriptions[table]["columns"]

    assert set(orm) == set(legacy), (
        f"{table} 列集合不一致：缺少 {sorted(set(legacy) - set(orm))}，"
        f"多出 {sorted(set(orm) - set(legacy))}"
    )
    for column, spec in legacy.items():
        for key, value in spec.items():
            assert orm[column][key] == value, (
                f"{table}.{column} 的 {key} 不一致：legacy={value!r} orm={orm[column][key]!r}"
            )


@pytest.mark.parametrize("table", [
    "portfolio", "closed_stocks", "closed_options",
    "dividends", "decision_logs", "kline_cache",
])
def test_key_constraints_match_legacy(table, legacy_schema, orm_descriptions):
    legacy = legacy_schema[table]
    orm = orm_descriptions[table]

    assert [list(u) for u in orm["unique"]] == [list(u) for u in legacy["unique"]], (
        f"{table} 唯一约束不一致：legacy={legacy['unique']} orm={orm['unique']}"
    )
    assert orm["autoincrement"] == legacy["autoincrement"], (
        f"{table} AUTOINCREMENT 不一致（删除末行后 id 是否复用会变）："
        f"legacy={legacy['autoincrement']} orm={orm['autoincrement']}"
    )
