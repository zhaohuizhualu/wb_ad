"""轻量 schema 迁移版本管理。

设计边界（见 ADR 0007）：当前 schema 变更只有「加列」一类，用一张版本表
加有序、幂等的迁移函数即可，无需引入 Alembic。每个迁移以「列不存在才 ALTER」
的方式保证幂等，因此对全新库、半新库、已迁移库都安全。

升级到 Alembic 的触发条件：出现改列类型、重命名列、回填数据或回滚需求。

注意：本模块只做「已建表之后补列」，建表仍由 Base.metadata.create_all 负责。
"""
from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

MIGRATIONS_TABLE = "schema_migrations"


def _table_exists(engine: Engine, name: str) -> bool:
    return name in inspect(engine).get_table_names()


def _columns(engine: Engine, table: str) -> set[str]:
    return {c["name"] for c in inspect(engine).get_columns(table)}


def _migration_001_companies_meta(engine: Engine) -> None:
    """companies 表补 logo_url / currency。"""
    if not _table_exists(engine, "companies"):
        return
    cols = _columns(engine, "companies")
    with engine.begin() as conn:
        if "logo_url" not in cols:
            conn.execute(text("ALTER TABLE companies ADD COLUMN logo_url VARCHAR"))
        if "currency" not in cols:
            conn.execute(text(
                "ALTER TABLE companies ADD COLUMN currency VARCHAR DEFAULT 'CNY'"
            ))


def _migration_002_metric_growth(engine: Engine) -> None:
    """core_metrics 表补同比 / 环比列。"""
    if not _table_exists(engine, "core_metrics"):
        return
    cols = _columns(engine, "core_metrics")
    new_cols = [
        "revenue_yoy", "gross_profit_yoy", "net_profit_yoy",
        "revenue_qoq", "gross_profit_qoq", "net_profit_qoq",
    ]
    with engine.begin() as conn:
        for col in new_cols:
            if col not in cols:
                conn.execute(text(f"ALTER TABLE core_metrics ADD COLUMN {col} FLOAT"))


# 有序迁移表：(版本号, 说明, 迁移函数)。版本号只增不改，新增变更追加新项。
MIGRATIONS = [
    (1, "companies.logo_url + currency", _migration_001_companies_meta),
    (2, "core_metrics yoy/qoq columns", _migration_002_metric_growth),
]


def applied_versions(engine: Engine) -> set[int]:
    """返回已应用的版本号集合；版本表不存在时视为空。"""
    if not _table_exists(engine, MIGRATIONS_TABLE):
        return set()
    with engine.connect() as conn:
        rows = conn.execute(text(f"SELECT version FROM {MIGRATIONS_TABLE}")).fetchall()
    return {r[0] for r in rows}


def run_migrations(engine: Engine) -> None:
    """按序应用未执行的迁移，并记录版本。幂等，可重复调用。"""
    with engine.begin() as conn:
        conn.execute(text(
            f"CREATE TABLE IF NOT EXISTS {MIGRATIONS_TABLE} ("
            "version INTEGER PRIMARY KEY, "
            "description TEXT NOT NULL, "
            "applied_at DATETIME DEFAULT CURRENT_TIMESTAMP)"
        ))

    applied = applied_versions(engine)
    for version, description, migrate in MIGRATIONS:
        if version in applied:
            continue
        migrate(engine)
        with engine.begin() as conn:
            conn.execute(
                text(f"INSERT INTO {MIGRATIONS_TABLE} (version, description) VALUES (:v, :d)"),
                {"v": version, "d": description},
            )
