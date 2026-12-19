#!/usr/bin/env python3
"""Build one coverage report for the whole repo.

Reads the coverage files each CI job produces:
  backend     JaCoCo XML            (backend/target/site/jacoco/jacoco.xml)
  frontend    Jest json-summary     (frontend/coverage/coverage-summary.json)
  ai-service  coverage.py JSON      (ai-service/coverage.json)

Writes a Markdown report (for the PR comment and the job summary) and a small
JSON file with the totals, which CI keeps as an artifact on main/dev so later
PRs can show the change against their base branch.

Missing inputs are reported as "not available" instead of failing, so a red
test job still gets a report for the parts that ran.
"""
from __future__ import annotations

import argparse
import json
import os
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


def build_markdown(results: dict, base: dict | None, base_name: str | None) -> str:
    lines = ["## Test coverage", ""]
    has_base = base is not None
    header = "| Part | Lines | | Branches |"
    sep = "| --- | --- | --- | --- |"
    if has_base:
        header += f" Lines vs `{base_name}` |"
        sep += " --- |"
    lines += [header, sep]

    for key, label in PARTS:
        r = results.get(key)
        if r is None:
            row = f"| {label} | not available | | |"
            if has_base:
                row += " |"
        else:
            row = f"| {label} | {fmt_pct(r['lines'])} | {bar(r['lines']['pct'])} | {fmt_pct(r['branches'])} |"
            if has_base:
                before = (base.get(key) or {}).get("lines_pct")
                row += f" {fmt_delta(r['lines']['pct'], before)} |"
        lines.append(row)

    lines += ["", "Lines: share of executable lines run by the tests. Branches: share of `if`/`else` paths taken."]
    if not has_base:
        lines.append("Change against the base branch appears once it has a coverage report from CI.")

    for key, label in PARTS:
        r = results.get(key)
        if not r or not r["groups"]:
            continue
        groups = sorted(r["groups"], key=lambda g: (g["lines"]["pct"] if g["lines"]["pct"] is not None else 101, g["name"]))
        lines += ["", f"<details><summary>{label}: by {'package' if key == 'backend' else 'module' if key == 'frontend' else 'file'} (lowest first)</summary>", "",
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
    ap.add_argument("--backend", type=Path, default=Path("missing"))
    ap.add_argument("--frontend", type=Path, default=Path("missing"))
    ap.add_argument("--ai", type=Path, default=Path("missing"))
    ap.add_argument("--base", type=Path, help="coverage-summary.json from the base branch")
    ap.add_argument("--base-name", default=None)
    ap.add_argument("--markdown", type=Path, required=True)
    ap.add_argument("--json", type=Path, required=True)
    args = ap.parse_args()

    results = {
        "backend": read_jacoco(args.backend),
        "frontend": read_jest(args.frontend),
        "ai": read_coveragepy(args.ai),
    }
    base = None
    if args.base and args.base.is_file():
        try:
            base = json.loads(args.base.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            base = None

    args.markdown.write_text(build_markdown(results, base, args.base_name), encoding="utf-8")
    args.json.write_text(json.dumps(build_totals(results), indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
