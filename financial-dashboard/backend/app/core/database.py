from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

from app.core.config import settings
from app.infra.migrations import run_migrations

engine = create_engine(
    settings.DATABASE_URL,
    connect_args={"check_same_thread": False},
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def ensure_schema():
    """创建表结构，并按版本补齐已有数据库的字段。"""
    # 必须先确保模型已注册到 Base.metadata：否则建表结果取决于调用方的
    # import 顺序——脚本或测试里少 import 一个模块就会静默少建表。
    from app.models import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    # 字段补齐改由有序、幂等、带版本记录的迁移负责（见 ADR 0007）。
    run_migrations(engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
