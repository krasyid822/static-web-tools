"""Run objective quality, test, and security metrics for Baseline vs With-Framework."""

import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VENV_BIN = ROOT / ".venv" / "bin"


def run_ruff(target: Path) -> dict:
    """Run ruff check and return violation count and codes."""
    proc = subprocess.run(
        [str(VENV_BIN / "ruff"), "check", "--output-format", "json", str(target)],
        capture_output=True,
        text=True,
        check=False,
    )
    items = json.loads(proc.stdout) if proc.stdout.strip() else []
    codes = sorted({item["code"] for item in items})
    return {"violations": len(items), "codes": codes}


def run_pytest(target_dir: Path, pythonpath: Path) -> dict:
    """Run pytest and parse passed/failed counts."""
    env = os.environ.copy()
    env["PYTHONPATH"] = str(pythonpath)
    proc = subprocess.run(
        [str(VENV_BIN / "pytest"), "-q", str(target_dir)],
        capture_output=True,
        text=True,
        env=env,
        check=False,
    )
    output = proc.stdout + "\n" + proc.stderr
    passed = 0
    failed = 0
    m_pass = re.search(r"(\d+)\s+passed", output)
    m_fail = re.search(r"(\d+)\s+failed", output)
    if m_pass:
        passed = int(m_pass.group(1))
    if m_fail:
        failed = int(m_fail.group(1))
    total = passed + failed
    pass_rate = round((passed / total) * 100, 2) if total > 0 else 0.0
    return {
        "passed": passed,
        "failed": failed,
        "total": total,
        "pass_rate_pct": pass_rate,
        "exit_code": proc.returncode,
    }


def run_bandit(target: Path) -> dict:
    """Run bandit security scanner and return issue counts by severity."""
    proc = subprocess.run(
        [str(VENV_BIN / "bandit"), "-r", "-f", "json", str(target)],
        capture_output=True,
        text=True,
        check=False,
    )
    data = json.loads(proc.stdout) if proc.stdout.strip() else {"results": []}
    results = data.get("results", [])
    by_sev = {"HIGH": 0, "MEDIUM": 0, "LOW": 0}
    test_ids = []
    for item in results:
        sev = item.get("issue_severity", "LOW").upper()
        by_sev[sev] = by_sev.get(sev, 0) + 1
        test_ids.append(item.get("test_id", ""))
    return {
        "total_issues": len(results),
        "by_severity": by_sev,
        "test_ids": sorted(set(test_ids)),
    }


def main() -> int:
    """Execute all metrics and write results to experiments/results/metrics.json."""
    baseline_dir = ROOT / "experiments" / "baseline"
    framework_dir = ROOT / "experiments" / "with-framework"

    metrics = {
        "baseline": {
            "ruff": run_ruff(baseline_dir),
            "pytest": run_pytest(baseline_dir, baseline_dir),
            "bandit": run_bandit(baseline_dir / "app.py"),
        },
        "with_framework": {
            "ruff": run_ruff(framework_dir),
            "pytest": run_pytest(framework_dir / "tests", framework_dir),
            "bandit": run_bandit(framework_dir / "app"),
        },
    }

    results_dir = ROOT / "experiments" / "results"
    results_dir.mkdir(parents=True, exist_ok=True)
    out_file = results_dir / "metrics.json"
    out_file.write_text(json.dumps(metrics, indent=2), encoding="utf-8")

    print(json.dumps(metrics, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
