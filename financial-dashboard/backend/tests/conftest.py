"""测试环境隔离。

所有测试跑在临时 SQLite 上：在导入 `app.*` 之前把 `settings.BASE_DIR`
指向临时目录，因此 ORM(engine) 与历史裸 sqlite 模块（同样由
`settings.BASE_DIR` 推导库路径）都会落到同一个临时库，
真实的 `data/db.sqlite3` 不会被读写。

这条约定是后续重构的安全前提：任何用例都可以自由建表/删数据。
"""
import sqlite3
import sys
import tempfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import app.core.config as _config  # noqa: E402  必须在 app.core.database 之前导入

TMP_DIR = Path(tempfile.mkdtemp(prefix="wb_ad_test_"))
DB_DIR = TMP_DIR / "data"
DB_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = DB_DIR / "db.sqlite3"

_config.settings.BASE_DIR = TMP_DIR
_config.settings.DATABASE_URL = f"sqlite:///{DB_PATH}"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402


def _table_names():
    conn = sqlite3.connect(str(DB_PATH))
    try:
        rows = conn.execute(
            "select name from sqlite_master where type='table' and name not like 'sqlite_%'"
        ).fetchall()
        return [r[0] for r in rows]
    finally:
        conn.close()


def reset_db():
    """清空全部业务表数据，保证用例之间互不干扰。"""
    tables = _table_names()
    if not tables:
        return
    conn = sqlite3.connect(str(DB_PATH))
    try:
        for name in tables:
            conn.execute('DELETE FROM "%s"' % name)
        conn.commit()
    finally:
        conn.close()


@pytest.fixture(scope="session")
def app_module():
    import main

    return main


@pytest.fixture(scope="session")
def client(app_module):
    # 故意不使用 with 语句：避免触发 startup 事件里的调度器（会发起真实网络请求）
    return TestClient(app_module.app)


@pytest.fixture
def db_session():
    """直连测试库的会话，用于准备前置数据（避免绕经 API）。"""
    from app.core.database import SessionLocal

    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture(autouse=True)
def isolated_db():
    reset_db()
    yield
    reset_db()
