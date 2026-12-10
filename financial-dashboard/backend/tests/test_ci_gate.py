"""门禁脚本自身的内容契约。

scripts/ci.sh 是「一次运行覆盖全部质量门禁」的唯一入口。本测试不执行它
（执行会很慢且依赖前端依赖是否安装），而是锁定它的**包含关系**：任何一项
门禁被从脚本里删掉/注释掉，测试立即变红。防止「门禁存在但悄悄漏跑」。

真正的执行结果由 R11 终态验收人工跑一遍 ci.sh 确认。
"""
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
CI_SCRIPT = REPO_ROOT / "scripts" / "ci.sh"


def _script_text() -> str:
    assert CI_SCRIPT.exists(), "缺少仓库根 scripts/ci.sh 统一门禁脚本"
    return CI_SCRIPT.read_text(encoding="utf-8")


def test_gate_script_is_executable_shell():
    text = _script_text()
    assert text.startswith("#!"), "ci.sh 应有 shebang"
    assert "bash" in text.splitlines()[0], "ci.sh 应使用 bash"


def test_gate_script_runs_backend_tests():
    assert "pytest" in _script_text(), "门禁必须包含后端全量测试"


def test_gate_script_runs_frontend_tests():
    text = _script_text()
    assert "vitest run" in text, "门禁必须包含前端测试（npm test = vitest run）"


def test_gate_script_runs_typecheck():
    assert "typecheck" in _script_text(), "门禁必须包含前端 tsc 类型检查"


def test_gate_script_runs_build():
    assert "build" in _script_text(), "门禁必须包含前端生产构建"


def test_gate_script_is_fail_fast():
    text = _script_text()
    assert "set -e" in text, "门禁必须 fail-fast：任一步失败即整体失败"
