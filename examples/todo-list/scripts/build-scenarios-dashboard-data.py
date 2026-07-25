#!/usr/bin/env python3
from __future__ import annotations

import json
import os
import re
import sqlite3
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
LEDGER_DB = ROOT / ".ledger" / "ledger.db"
SCENARIOS_DIR = ROOT / "scenarios"
OUTPUT_PATH = SCENARIOS_DIR / "dashboard-data.json"
EVIDENCE_ROOT = ROOT / ".ledger" / "evidence" / "runs"

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".gif", ".webp"}
VIDEO_EXTS = {".mp4", ".webm", ".mov", ".mkv"}
ARTIFACT_EXTS = {".log", ".txt", ".json", ".zip"}
ANSI_RE = re.compile(r"\x1B\[[0-?]*[ -/]*[@-~]")


def strip_ansi(text: str | None) -> str:
    return ANSI_RE.sub("", text or "")


def to_iso(epoch: int | None) -> str | None:
    if epoch is None:
        return None
    return datetime.fromtimestamp(epoch, tz=timezone.utc).isoformat().replace("+00:00", "Z")


def parse_tags(tags_raw: str | None) -> list[str]:
    if not tags_raw:
        return []
    try:
        parsed = json.loads(tags_raw)
        if isinstance(parsed, list):
            return [str(tag) for tag in parsed]
    except json.JSONDecodeError:
        pass
    return []


def resolve_path(path_like: str) -> Path:
    source_path = Path(path_like)
    if source_path.is_absolute():
        return source_path.resolve()

    direct = (ROOT / source_path).resolve()
    if direct.exists():
        return direct

    ledger_relative = (ROOT / ".ledger" / source_path).resolve()
    if ledger_relative.exists():
        return ledger_relative

    return direct


def make_file_entry(path_like: str, file_type: str, source: str, *, step_name: str | None = None, size_bytes: int | None = None, captured_at: int | None = None) -> dict[str, Any]:
    absolute = resolve_path(path_like)

    try:
        display_path = str(absolute.relative_to(ROOT)).replace(os.sep, "/")
    except ValueError:
        display_path = str(absolute)

    if absolute.exists() and absolute.is_file():
        web_path = os.path.relpath(absolute, SCENARIOS_DIR).replace(os.sep, "/")
        file_size = size_bytes if size_bytes is not None else absolute.stat().st_size
    else:
        web_path = None
        file_size = size_bytes

    return {
        "type": file_type,
        "source": source,
        "path": display_path,
        "webPath": web_path,
        "stepName": step_name,
        "sizeBytes": file_size,
        "capturedAt": to_iso(captured_at),
    }


def gather_run_evidence(conn: sqlite3.Connection, run_id: int) -> dict[str, list[dict[str, Any]]]:
    evidence = {"screenshots": [], "videos": [], "artifacts": []}
    seen_paths: set[str] = set()

    rows = conn.execute(
        """
        SELECT type, file_path, step_name, size_bytes, captured_at
        FROM evidence
        WHERE test_run_id = ?
        ORDER BY id ASC
        """,
        (run_id,),
    ).fetchall()

    for row in rows:
        file_path = row["file_path"]
        if not file_path:
            continue
        key = str(resolve_path(str(file_path)))
        if key in seen_paths:
            continue
        seen_paths.add(key)

        entry = make_file_entry(
            file_path,
            row["type"],
            "ledger",
            step_name=row["step_name"],
            size_bytes=row["size_bytes"],
            captured_at=row["captured_at"],
        )
        if row["type"] == "screenshot":
            evidence["screenshots"].append(entry)
        elif row["type"] == "video":
            evidence["videos"].append(entry)

    run_dir = EVIDENCE_ROOT / str(run_id)
    if run_dir.exists():
        for file_path in sorted(path for path in run_dir.rglob("*") if path.is_file()):
            ext = file_path.suffix.lower()
            key = str(file_path.resolve())
            if key in seen_paths:
                continue
            seen_paths.add(key)

            if ext in IMAGE_EXTS:
                evidence["screenshots"].append(make_file_entry(str(file_path), "screenshot", "filesystem"))
            elif ext in VIDEO_EXTS:
                evidence["videos"].append(make_file_entry(str(file_path), "video", "filesystem"))
            elif ext in ARTIFACT_EXTS or file_path.name.startswith("."):
                evidence["artifacts"].append(make_file_entry(str(file_path), "artifact", "filesystem"))

    return evidence


def main() -> None:
    if not LEDGER_DB.exists():
        raise SystemExit(f"Ledger DB not found: {LEDGER_DB}")

    SCENARIOS_DIR.mkdir(parents=True, exist_ok=True)

    conn = sqlite3.connect(str(LEDGER_DB))
    conn.row_factory = sqlite3.Row

    scenarios = conn.execute(
        """
        SELECT id, slug, title, status, priority, tags, created_at, updated_at
        FROM scenarios
        ORDER BY
          CASE priority
            WHEN 'critical' THEN 1
            WHEN 'high' THEN 2
            WHEN 'medium' THEN 3
            ELSE 4
          END,
          id ASC
        """
    ).fetchall()

    scenario_cards: list[dict[str, Any]] = []
    status_counts: Counter[str] = Counter()
    run_status_counts: Counter[str] = Counter()
    total_runs = 0

    for scenario in scenarios:
        scenario_id = scenario["id"]
        status_counts[scenario["status"]] += 1

        runs = conn.execute(
            """
            SELECT id, codified_test_id, status, attempt, exit_code, stdout, stderr,
                   started_at, completed_at, created_at
            FROM test_runs
            WHERE scenario_id = ?
            ORDER BY id DESC
            """,
            (scenario_id,),
        ).fetchall()

        run_items: list[dict[str, Any]] = []
        for run in runs:
            total_runs += 1
            run_status_counts[run["status"]] += 1

            started = run["started_at"]
            completed = run["completed_at"]
            duration_seconds = (completed - started) if started and completed else None

            run_items.append(
                {
                    "id": run["id"],
                    "codifiedTestId": run["codified_test_id"],
                    "status": run["status"],
                    "attempt": run["attempt"],
                    "exitCode": run["exit_code"],
                    "startedAt": to_iso(started),
                    "completedAt": to_iso(completed),
                    "createdAt": to_iso(run["created_at"]),
                    "durationSeconds": duration_seconds,
                    "logs": {
                        "stdout": strip_ansi(run["stdout"]),
                        "stderr": strip_ansi(run["stderr"]),
                    },
                    "evidence": gather_run_evidence(conn, run["id"]),
                }
            )

        scenario_cards.append(
            {
                "id": scenario_id,
                "slug": scenario["slug"],
                "title": scenario["title"],
                "status": scenario["status"],
                "priority": scenario["priority"],
                "tags": parse_tags(scenario["tags"]),
                "createdAt": to_iso(scenario["created_at"]),
                "updatedAt": to_iso(scenario["updated_at"]),
                "runCount": len(run_items),
                "latestRun": run_items[0] if run_items else None,
                "runs": run_items,
            }
        )

    payload = {
        "generatedAt": datetime.now(tz=timezone.utc).isoformat().replace("+00:00", "Z"),
        "source": {
            "ledgerDb": str(LEDGER_DB.relative_to(ROOT)),
            "evidenceRoot": str(EVIDENCE_ROOT.relative_to(ROOT)),
        },
        "summary": {
            "scenarioCount": len(scenario_cards),
            "runCount": total_runs,
            "scenarioStatusCounts": dict(status_counts),
            "runStatusCounts": dict(run_status_counts),
        },
        "scenarios": scenario_cards,
    }

    OUTPUT_PATH.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
