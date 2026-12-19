#!/usr/bin/env python3
"""Build one test report for the whole repo: results, failures and coverage.

Reads what each CI job produces:
  part        test results                         coverage
  backend     Surefire/Failsafe JUnit XML (dir)    JaCoCo XML
  frontend    Jest --json results                  Jest json-summary
  ai-service  pytest --junitxml                    coverage.py JSON

Writes a Markdown report (for the PR comment and the job summary) and a small
JSON file with the coverage totals, which CI keeps on main/dev so later PRs can
show the change against their base branch.

Missing inputs never crash the script: a job that failed before producing
results is reported as failed, with a link to its log.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

PARTS = [("backend", "Backend"), ("frontend", "Mobile app"), ("ai", "AI service")]


# --------------------------------------------------------------------------- readers


def _pct(covered: int, total: int) -> float | None:
    return round(100.0 * covered / total, 1) if total else None


def _metric(covered: int, total: int) -> dict:
    return {"covered": covered, "total": total, "pct": _pct(covered, total)}


def read_jacoco(path: Path) -> dict | None:
    if not path.is_file():
        return None
    root = ET.parse(path).getroot()

    def counters(node) -> dict:
        out = {}
        for c in node.findall("counter"):  # direct children only
            missed, covered = int(c.get("missed")), int(c.get("covered"))
            out[c.get("type")] = _metric(covered, missed + covered)
        return out

    total = counters(root)
    groups = []
    for pkg in root.findall("package"):
        c = counters(pkg)
        if "LINE" in c:
            groups.append({
                "name": pkg.get("name").replace("/", "."),
                "lines": c["LINE"],
                "branches": c.get("BRANCH", _metric(0, 0)),
            })
    return {
        "lines": total.get("LINE", _metric(0, 0)),
        "branches": total.get("BRANCH", _metric(0, 0)),
        "groups": groups,
    }


def read_jest(path: Path) -> dict | None:
    if not path.is_file():
        return None
    data = json.loads(path.read_text(encoding="utf-8"))
    total = data.pop("total")

    def m(entry: dict) -> dict:
        return _metric(int(entry["covered"]), int(entry["total"]))

    grouped: dict[str, dict] = defaultdict(lambda: {"lc": 0, "lt": 0, "bc": 0, "bt": 0})
    for file, summary in data.items():
        rel = file.replace("\\", "/")
        rel = rel.split("/frontend/", 1)[-1] if "/frontend/" in rel else rel
        parts = rel.split("/")
        # src/modules/<name>/... and src/shared/<name>/... group by module; anything else by file
        if len(parts) >= 3 and parts[0] == "src" and parts[1] in ("modules", "shared"):
            key = "/".join(parts[1:3])
        elif parts[0] == "src" and len(parts) >= 2:
            key = parts[1] if len(parts) > 2 else rel
        else:
            key = rel
        g = grouped[key]
        g["lc"] += summary["lines"]["covered"]
        g["lt"] += summary["lines"]["total"]
        g["bc"] += summary["branches"]["covered"]
        g["bt"] += summary["branches"]["total"]

    groups = [
        {"name": k, "lines": _metric(v["lc"], v["lt"]), "branches": _metric(v["bc"], v["bt"])}
        for k, v in grouped.items()
    ]
    return {"lines": m(total["lines"]), "branches": m(total["branches"]), "groups": groups}


def read_coveragepy(path: Path) -> dict | None:
    if not path.is_file():
        return None
    data = json.loads(path.read_text(encoding="utf-8"))
    t = data["totals"]
    groups = []
    for file, info in data.get("files", {}).items():
        s = info["summary"]
        groups.append({
            "name": file.replace("\\", "/"),
            "lines": _metric(s["covered_lines"], s["num_statements"]),
            "branches": _metric(s.get("covered_branches", 0), s.get("num_branches", 0)),
        })
    return {
        "lines": _metric(t["covered_lines"], t["num_statements"]),
        "branches": _metric(t.get("covered_branches", 0), t.get("num_branches", 0)),
        "groups": groups,
    }


# --------------------------------------------------------------------------- test results

ANSI = re.compile(r"\x1b\[[0-9;]*m")
MAX_FAILURES_PER_PART = 15
MAX_MESSAGE_LINES = 25


# Stack frames from test runners and libraries only hide the useful lines.
NOISE_FRAMES = ("node_modules", "<anonymous>", "org.junit.", "org.mockito.", "java.base/",
                "jdk.internal.", "org.apache.maven.", "org.springframework.test.", "_pytest/", "pluggy/")


def _clean(text: str | None) -> str:
    text = ANSI.sub("", text or "").strip()
    lines = [
        line for line in text.splitlines()
        if not (line.lstrip().startswith("at ") and any(n in line for n in NOISE_FRAMES))
    ]
    if len(lines) > MAX_MESSAGE_LINES:
        lines = lines[:MAX_MESSAGE_LINES] + [f"... ({len(lines) - MAX_MESSAGE_LINES} more lines in the log)"]
    return "\n".join(lines)[:3000]


def _empty_results() -> dict:
    return {"total": 0, "failed": 0, "skipped": 0, "failures": []}


def read_junit(paths: list[Path]) -> dict | None:
    """Surefire, Failsafe and pytest all write JUnit XML."""
    files = [p for p in paths if p.is_file()]
    if not files:
        return None
    res = _empty_results()
    for path in files:
        try:
            root = ET.parse(path).getroot()
        except ET.ParseError:
            continue
        if root.tag not in ("testsuite", "testsuites"):
            continue  # e.g. failsafe-summary.xml
        for case in root.iter("testcase"):
            res["total"] += 1
            if case.find("skipped") is not None:
                res["skipped"] += 1
                continue
            problem = case.find("failure")
            if problem is None:
                problem = case.find("error")
            if problem is None:
                continue
            res["failed"] += 1
            cls = case.get("classname", "")
            res["failures"].append({
                "name": f"{cls.split('.')[-1]} > {case.get('name')}" if cls else case.get("name", "?"),
                "file": cls,
                "message": _clean(problem.text or problem.get("message")),
            })
    return res


def read_jest_results(path: Path) -> dict | None:
    if not path.is_file():
        return None
    data = json.loads(path.read_text(encoding="utf-8"))
    res = _empty_results()
    res["total"] = data.get("numTotalTests", 0)
    res["failed"] = data.get("numFailedTests", 0)
    res["skipped"] = data.get("numPendingTests", 0) + data.get("numTodoTests", 0)
    for suite in data.get("testResults", []):
        file = suite.get("name", "").replace("\\", "/")
        file = file.split("/frontend/", 1)[-1]
        failed_cases = [a for a in suite.get("assertionResults", []) if a.get("status") == "failed"]
        for case in failed_cases:
            res["failures"].append({
                "name": case.get("fullName") or case.get("title"),
                "file": file,
                "message": _clean("\n".join(case.get("failureMessages", []))),
            })
        if suite.get("status") == "failed" and not failed_cases:
            # The file itself could not run (syntax/import error). Jest doesn't count it
            # as a test, so count it here as one failed test to keep the totals consistent.
            res["total"] += 1
            res["failed"] += 1
            res["failures"].append({
                "name": "test file failed to run",
                "file": file,
                "message": _clean(suite.get("message")),
            })
    return res


# --------------------------------------------------------------------------- formatting


def fmt_pct(metric: dict | None) -> str:
    if not metric or metric["pct"] is None:
        return "–"
    return f"{metric['pct']:.1f}% ({metric['covered']}/{metric['total']})"


def fmt_delta(now: float | None, before: float | None) -> str:
    if now is None or before is None:
        return "–"
    d = round(now - before, 1)
    if abs(d) < 0.05:
        return "±0.0"
    return f"{d:+.1f}"


def bar(pct: float | None, width: int = 10) -> str:
    if pct is None:
        return ""
    filled = round(pct / 100 * width)
    return "`" + "█" * filled + "░" * (width - filled) + "`"


def tests_cell(job_status: str, tests: dict | None, run_url: str) -> str:
    """Status of one part's tests, from its job result and its result file."""
    if job_status in ("skipped", "cancelled"):
        return f"⚪ {job_status}"
    if tests is None:
        if job_status == "failure":
            return f"❌ failed before tests ran ([log]({run_url}))" if run_url else "❌ failed before tests ran"
        return "–"
    passed = max(0, tests["total"] - tests["failed"] - tests["skipped"])
    skipped = f", {tests['skipped']} skipped" if tests["skipped"] else ""
    if tests["failed"]:
        return f"❌ {tests['failed']} failed, {passed} passed{skipped}"
    if job_status == "failure":
        # Tests passed but a later step (e.g. type check, integration tests setup) failed.
        return f"⚠️ {passed} passed, but the job failed ([log]({run_url}))" if run_url else f"⚠️ {passed} passed, but the job failed"
    return f"✅ {passed} passed{skipped}"


def build_markdown(coverage: dict, tests: dict, status: dict, base: dict | None,
                   base_name: str | None, run_url: str) -> str:
    failed_parts = [label for key, label in PARTS if status.get(key) == "failure"]
    cancelled_parts = [label for key, label in PARTS if status.get(key) == "cancelled"]
    total_failed = sum((tests.get(k) or {}).get("failed", 0) for k, _ in PARTS)

    lines = ["## Tests and coverage", ""]
    if failed_parts or cancelled_parts:
        problems = []
        if failed_parts:
            what = f"{total_failed} test{'s' if total_failed != 1 else ''} failed" if total_failed else "A test job failed"
            problems.append(f"{what} ({', '.join(failed_parts)})")
        if cancelled_parts:
            problems.append(f"cancelled before finishing: {', '.join(cancelled_parts)}")
        sentence = "; ".join(problems)
        lines.append(f"**{sentence[0].upper() + sentence[1:]}.** This PR can't be merged until the checks pass.")
    else:
        lines.append("**All tests passed.**")
    lines.append("")

    has_base = base is not None
    header = "| Part | Tests | Lines | | Branches |"
    sep = "| --- | --- | --- | --- | --- |"
    if has_base:
        header += f" Lines vs `{base_name}` |"
        sep += " --- |"
    lines += [header, sep]

    for key, label in PARTS:
        cov = coverage.get(key)
        cell = tests_cell(status.get(key, ""), tests.get(key), run_url)
        if cov is None:
            row = f"| {label} | {cell} | – | | – |"
            if has_base:
                row += " – |"
        else:
            row = f"| {label} | {cell} | {fmt_pct(cov['lines'])} | {bar(cov['lines']['pct'])} | {fmt_pct(cov['branches'])} |"
            if has_base:
                before = (base.get(key) or {}).get("lines_pct")
                row += f" {fmt_delta(cov['lines']['pct'], before)} |"
        lines.append(row)

    # ---- failures with their messages
    failures = [(label, f) for key, label in PARTS for f in (tests.get(key) or {}).get("failures", [])]
    if failures:
        lines += ["", "### Failed tests", ""]
        shown: dict[str, int] = {}
        for label, f in failures:
            shown[label] = shown.get(label, 0) + 1
            if shown[label] > MAX_FAILURES_PER_PART:
                continue
            where = f" (`{f['file']}`)" if f.get("file") else ""
            lines += [
                f"<details><summary>❌ <b>{label}</b>: {f['name']}{where}</summary>",
                "",
                "```",
                f["message"] or "(no message)",
                "```",
                "</details>",
            ]
        for label, count in shown.items():
            if count > MAX_FAILURES_PER_PART:
                lines.append(f"\n...and {count - MAX_FAILURES_PER_PART} more {label} failures, see the log.")
        if run_url:
            lines += ["", f"Full logs: [this run]({run_url})."]

    lines += ["", "Lines: share of executable lines run by the tests. Branches: share of `if`/`else` paths taken."]
    if not has_base:
        lines.append("Change against the base branch appears once it has a coverage report from CI.")

    for key, label in PARTS:
        r = coverage.get(key)
        if not r or not r["groups"]:
            continue
        groups = sorted(r["groups"], key=lambda g: (g["lines"]["pct"] if g["lines"]["pct"] is not None else 101, g["name"]))
        unit = {"backend": "package", "frontend": "module"}.get(key, "file")
        lines += ["", f"<details><summary>{label} coverage by {unit} (lowest first)</summary>", "",
                  "| Name | Lines | Branches |", "| --- | --- | --- |"]
        for g in groups:
            lines.append(f"| `{g['name']}` | {fmt_pct(g['lines'])} | {fmt_pct(g['branches'])} |")
        lines += ["", "</details>"]

    sha = os.environ.get("GITHUB_SHA", "")[:7]
    if sha:
        lines += ["", f"<sub>Commit {sha}. Updated on every push to this PR.</sub>"]
    return "\n".join(lines) + "\n"


def build_totals(results: dict) -> dict:
    return {
        key: ({"lines_pct": r["lines"]["pct"], "branches_pct": r["branches"]["pct"]} if r else None)
        for key, r in results.items()
    }


# --------------------------------------------------------------------------- main


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--backend", type=Path, default=Path("missing"), help="JaCoCo XML")
    ap.add_argument("--frontend", type=Path, default=Path("missing"), help="Jest coverage-summary.json")
    ap.add_argument("--ai", type=Path, default=Path("missing"), help="coverage.py JSON")
    ap.add_argument("--backend-tests", type=Path, default=Path("missing"), help="dir with Surefire/Failsafe XML")
    ap.add_argument("--frontend-tests", type=Path, default=Path("missing"), help="Jest --json results")
    ap.add_argument("--ai-tests", type=Path, default=Path("missing"), help="pytest JUnit XML")
    ap.add_argument("--status-backend", default="", help="result of the backend job (success/failure/...)")
    ap.add_argument("--status-frontend", default="")
    ap.add_argument("--status-ai", default="")
    ap.add_argument("--run-url", default="")
    ap.add_argument("--base", type=Path, help="coverage-summary.json from the base branch")
    ap.add_argument("--base-name", default=None)
    ap.add_argument("--markdown", type=Path, required=True)
    ap.add_argument("--json", type=Path, required=True)
    args = ap.parse_args()

    coverage = {
        "backend": read_jacoco(args.backend),
        "frontend": read_jest(args.frontend),
        "ai": read_coveragepy(args.ai),
    }
    backend_xml = sorted(args.backend_tests.glob("**/*.xml")) if args.backend_tests.is_dir() else []
    tests = {
        "backend": read_junit(backend_xml),
        "frontend": read_jest_results(args.frontend_tests),
        "ai": read_junit([args.ai_tests]),
    }
    status = {"backend": args.status_backend, "frontend": args.status_frontend, "ai": args.status_ai}

    base = None
    if args.base and args.base.is_file():
        try:
            base = json.loads(args.base.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            base = None

    args.markdown.write_text(
        build_markdown(coverage, tests, status, base, args.base_name, args.run_url), encoding="utf-8")
    args.json.write_text(json.dumps(build_totals(coverage), indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
