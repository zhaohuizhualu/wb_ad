"""不变量：季度接口对整批数据统一标记 period_type（缺陷 2 定性依据）。

ADR 0006 缺陷 2 描述「前端用 quarterly.some(period_type === 'half_year')
推断全局标签，混合序列会误标」。核查后发现这条路径在当前架构下不可触发：
前端季度数据唯一来源是 /metrics/quarterly，而 MetricsService.quarterly 用
整批 is_half_year 给所有行打同一个 period_type——同一家公司的返回集里
不可能同时出现 quarter 和 half_year。

本测试把这个不变量固化：即便库里混入 q1 与 h1 记录，接口仍返回统一标记。
若未来有人改成按行标记，此测试变红，提醒重新评估前端推断逻辑。
"""
import pytest

from app.core.database import ensure_schema
from app.models.models import Company, CoreMetric
from app.services.metrics import MetricsService


@pytest.fixture(autouse=True)
def _ensure_tables():
    # 本测试不经过 client fixture，需显式建表（其余测试靠 import main 间接触发）。
    ensure_schema()


def _seed_mixed(db_session):
    company = Company(code="MIX.O", name="混合披露", exchange="美股", currency="USD")
    db_session.add(company)
    db_session.commit()
    db_session.refresh(company)
    # 故意混合：同一公司既有季报 q1 又有半年报 h1
    db_session.add(CoreMetric(
        company_id=company.id, report_year=2022, report_type="q1", revenue=100.0
    ))
    db_session.add(CoreMetric(
        company_id=company.id, report_year=2023, report_type="h1", revenue=200.0
    ))
    db_session.commit()
    return company


def test_quarterly_marks_whole_batch_uniformly(db_session):
    company = _seed_mixed(db_session)
    rows = MetricsService(db_session).quarterly(company.code)

    assert len(rows) == 2
    period_types = {row["period_type"] for row in rows}
    assert period_types == {"half_year"}, (
        "接口必须给整批统一标记：出现 h1 即整批算半年度，"
        f"否则前端 periodLabel 推断会遇到混合输入：{period_types}"
    )
