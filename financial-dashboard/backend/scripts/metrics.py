#!/usr/bin/env python3
"""结构指标采集与 ratchet 校验。

用法：
    python scripts/metrics.py                 # 打印当前指标
    python scripts/metrics.py --write-baseline  # 重新登记基线（需人工确认）
    python scripts/metrics.py --check         # 与基线比较，变差则退出码 1

ratchet 原则：只允许指标变好。因此校验只盯「结构性指标」——
最大文件行数、超大文件数量、最高圈复杂度、高复杂度函数数量；
总行数仅作为信息，不做门禁（拆分模块会合法地增加总行数）。
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from radon.complexity import cc_visit

ROOT = Path(__file__).resolve().parents[1]
SCOPE = ROOT / "app"
BASELINE_PATH = ROOT / "metrics" / "baseline.json"

FILE_LOC_WARN = 200   # 单文件提醒阈值
FILE_LOC_LIMIT = 400  # 单文件硬上限
CC_WARN = 15          # 函数圈复杂度提醒阈值


def _iter_sources():
    for path in sorted(SCOPE.rglob("*.py")):
        if "__pycache__" in path.parts:
            continue
        yield path


def _loc(path: Path) -> int:
    """有效代码行（去掉空行与纯注释行）。"""
    count = 0
    for line in path.read_text(encoding="utf-8", errors="ignore").splitlines():
        stripped = line.strip()
        if stripped and not stripped.startswith("#"):
            count += 1
    return count


def collect() -> dict:
    files = {}
    functions = []
    for path in _iter_sources():
        rel = str(path.relative_to(ROOT))
        files[rel] = _loc(path)
        source = path.read_text(encoding="utf-8", errors="ignore")
        for block in cc_visit(source):
            if block.letter not in ("F", "M"):  # 只看函数/方法
                continue
            functions.append({"name": f"{rel}::{block.name}", "cc": block.complexity})

    over_400 = sorted((f for f, n in files.items() if n > FILE_LOC_LIMIT), key=lambda f: -files[f])
    over_cc = sorted(
        (fn for fn in functions if fn["cc"] >= CC_WARN),
        key=lambda fn: -fn["cc"],
    )
    worst = max(functions, key=lambda fn: fn["cc"]) if functions else {"name": None, "cc": 0}
    total_loc = sum(files.values())

    return {
        "scope": str(SCOPE.relative_to(ROOT)),
        "totals": {
            "files": len(files),
            "loc": total_loc,
            "functions": len(functions),
        },
        "structure": {
            "max_file_loc": max(files.values()) if files else 0,
            "max_file": max(files, key=files.get) if files else None,
            "files_over_400": over_400,
            "files_over_200": sorted(f for f, n in files.items() if n > FILE_LOC_WARN),
            "max_function_complexity": worst["cc"],
            "max_function": worst["name"],
            "functions_over_15": [fn["name"] for fn in over_cc],
            "average_complexity": round(
                sum(fn["cc"] for fn in functions) / len(functions), 2
            ) if functions else 0,
        },
        "files": dict(sorted(files.items(), key=lambda kv: -kv[1])),
    }




def check(current: dict, baseline: dict) -> list[str]:
    cur, base = current["structure"], baseline["structure"]
    failures = []
    if cur["max_file_loc"] > base["max_file_loc"]:
        failures.append(
            f"最大文件行数变差：{base['max_file_loc']} -> {cur['max_file_loc']}（{cur['max_file']}）"
        )
    if cur["max_function_complexity"] > base["max_function_complexity"]:
        failures.append(
            f"最高圈复杂度变差：{base['max_function_complexity']} -> "
            f"{cur['max_function_complexity']}（{cur['max_function']}）"
        )
    for key, label in (("files_over_400", "超过 400 行的文件"), ("functions_over_15", "圈复杂度 ≥15 的函数")):
        if len(cur[key]) > len(base[key]):
            added = sorted(set(cur[key]) - set(base[key]))
            failures.append(f"{label}增加：{len(base[key])} -> {len(cur[key])}，新增 {added}")
    return failures


def print_report(current: dict) -> None:
    s = current["structure"]
    print("== 结构指标 ==")
    print(f"文件数 {current['totals']['files']}  有效行数 {current['totals']['loc']}  函数数 {current['totals']['functions']}")
    print(f"最大文件 {s['max_file']} = {s['max_file_loc']} 行")
    print(f"超过 {FILE_LOC_LIMIT} 行：{s['files_over_400'] or '无'}")
    print(f"最高复杂度 {s['max_function']} = {s['max_function_complexity']}")
    print(f"复杂度 ≥{CC_WARN} 的函数：{len(s['functions_over_15'])} 个")
    if s["functions_over_15"]:
        for name in s["functions_over_15"][:10]:
            print(f"  - {name}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--write-baseline", action="store_true", help="覆盖写入基线文件")
    parser.add_argument("--check", action="store_true", help="与基线比较，变差则失败")
    args = parser.parse_args()

    current = collect()
    print_report(current)

    if args.write_baseline:
        baseline = dict(current)
        baseline["generated_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
        BASELINE_PATH.parent.mkdir(parents=True, exist_ok=True)
        BASELINE_PATH.write_text(json.dumps(baseline, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"\n基线已写入 {BASELINE_PATH.relative_to(ROOT)}")
        return 0

    if args.check:
        if not BASELINE_PATH.exists():
            print(f"\n未找到基线 {BASELINE_PATH}，先执行 --write-baseline", file=sys.stderr)
            return 2
        baseline = json.loads(BASELINE_PATH.read_text(encoding="utf-8"))
        failures = check(current, baseline)
        if failures:
            print("\n结构指标回退：", file=sys.stderr)
            for item in failures:
                print(f"  ✗ {item}", file=sys.stderr)
            return 1
        print("\n结构指标未回退 ✓")
        return 0

    return 0


if __name__ == "__main__":
    sys.exit(main())
