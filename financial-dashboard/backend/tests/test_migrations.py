"""schema 迁移版本管理的行为契约。

现有 ensure_schema() 是「建表 + 手写幂等 ALTER」，没有版本记录：无法回答
「这个库跑到哪个版本」「某次 ALTER 是否已应用」。本测试锁定一个轻量方案：
一张 schema_migrations 表记录版本，迁移按序、幂等、保留已有数据。

采用轻量方案而非 Alembic 的理由见 ADR 0007：当前只有加列类变更。
"""
import pytest
from sqlalchemy import create_engine, inspect, text


@pytest.fixture
def engine(tmp_path):
    return create_engine(f"sqlite:///{tmp_path / 'm.db'}")


def _exec(engine, sql):
    with engine.begin() as conn:
        conn.execute(text(sql))


def _cols(engine, table):
    return {c["name"] for c in inspect(engine).get_columns(table)}


def _old_companies(engine):
    """模拟迁移前的 companies 表：无 logo_url / currency。"""
    _exec(engine, """
        CREATE TABLE companies (
            id INTEGER PRIMARY KEY, code VARCHAR NOT NULL,
            name VARCHAR NOT NULL, exchange VARCHAR,
            created_at DATETIME
        )
    """)
    _exec(engine, "INSERT INTO companies (id, code, name) VALUES (1, '300750.SZ', '宁德时代')")


def _old_core_metrics(engine):
    """模拟迁移前的 core_metrics 表：无同比/环比列。"""
    _exec(engine, """
        CREATE TABLE core_metrics (
            id INTEGER PRIMARY KEY, company_id INTEGER NOT NULL,
            report_year INTEGER NOT NULL, revenue FLOAT
        )
    """)
    _exec(engine, "INSERT INTO core_metrics (id, company_id, report_year, revenue) VALUES (1, 1, 2023, 100.0)")


def test_migrations_table_created(engine):
    from app.infra.migrations import run_migrations

    run_migrations(engine)
    assert "schema_migrations" in inspect(engine).get_table_names()


def test_companies_columns_added_and_data_kept(engine):
    from app.infra.migrations import run_migrations

    _old_companies(engine)
    run_migrations(engine)

    cols = _cols(engine, "companies")
    assert {"logo_url", "currency"} <= cols
    with engine.connect() as conn:
        row = conn.execute(text("SELECT code, name, currency FROM companies WHERE id=1")).fetchone()
    assert row[0] == "300750.SZ"
    assert row[1] == "宁德时代"
    assert row[2] == "CNY", "currency 默认值应回填为 CNY"


def test_core_metric_growth_columns_added(engine):
    from app.infra.migrations import run_migrations

    _old_core_metrics(engine)
    run_migrations(engine)

    cols = _cols(engine, "core_metrics")
    assert {
        "revenue_yoy", "gross_profit_yoy", "net_profit_yoy",
        "revenue_qoq", "gross_profit_qoq", "net_profit_qoq",
    } <= cols
    with engine.connect() as conn:
        revenue = conn.execute(text("SELECT revenue FROM core_metrics WHERE id=1")).fetchone()[0]
    assert revenue == 100.0, "补列不得改动已有数据"


def test_migrations_are_idempotent(engine):
    from app.infra.migrations import run_migrations

    _old_companies(engine)
    _old_core_metrics(engine)
    run_migrations(engine)
    run_migrations(engine)  # 第二次不应报错、不应重复记录

    with engine.connect() as conn:
        versions = [r[0] for r in conn.execute(text("SELECT version FROM schema_migrations ORDER BY version"))]
    assert versions == sorted(set(versions)), "版本不得重复"
    assert len(versions) == 2


def test_applied_versions_reflects_state(engine):
    from app.infra.migrations import applied_versions, run_migrations

    assert applied_versions(engine) == set()
    run_migrations(engine)
    assert applied_versions(engine) == {1, 2}


def test_missing_table_is_skipped_not_error(engine):
    """空库（连业务表都没有）跑迁移不应崩溃——create_all 会在正常流程里建表。"""
    from app.infra.migrations import run_migrations

    run_migrations(engine)  # 只有 migrations 表，无 companies/core_metrics
    assert "schema_migrations" in inspect(engine).get_table_names()
