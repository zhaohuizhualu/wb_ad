"""把结构指标门禁挂到测试上：`pytest` 通过 = 结构未回退。

这样「复杂度只降不升」不需要额外步骤，跟测试一起跑。
未安装 radon（例如只装运行时依赖的环境）时跳过，不阻塞部署。
"""
import importlib.util
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
pytestmark = pytest.mark.skipif(
    importlib.util.find_spec("radon") is None, reason="未安装 radon（见 requirements-dev.txt）"
)


@pytest.fixture(scope="module")
def metrics_module():
    import sys

    if str(BACKEND_DIR) not in sys.path:
        sys.path.insert(0, str(BACKEND_DIR))
    import scripts.metrics as module

    return module


def test_structure_metrics_do_not_regress(metrics_module):
    import json

    baseline_path = BACKEND_DIR / "metrics" / "baseline.json"
    assert baseline_path.exists(), "缺少 metrics/baseline.json"

    current = metrics_module.collect()
    baseline = json.loads(baseline_path.read_text(encoding="utf-8"))
    failures = metrics_module.check(current, baseline)
    assert not failures, "结构指标回退：\n" + "\n".join(failures)
