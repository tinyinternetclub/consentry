#!/usr/bin/env python3
"""Regenerate connector manifest metadata using contextual seed records."""

from __future__ import annotations

import json
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "src" / "catalog" / "connector-manifest.json"
CONTEXTUAL = ROOT / "src" / "catalog" / "contextual-seed-catalog.json"

TYPE_LABELS = {
    "none": "In-memory / interactive session",
    "filesystem_path": "Filesystem",
    "network_target": "Network/API",
    "shell_command": "Shell command",
    "persistence_schedule": "Scheduled / background automation",
}


def connector_id_from(record: dict[str, Any]) -> str | None:
    value = record.get("connectorId")
    if isinstance(value, str) and value.strip():
        return value
    return None


def description_for(counter: Counter[str]) -> str:
    if not counter:
        return ""
    total = sum(counter.values())
    noun = "contextual tool" if total == 1 else "contextual tools"
    if len(counter) == 1:
        risk_type = next(iter(counter))
        return f"{TYPE_LABELS.get(risk_type, risk_type)} · {total} {noun}."
    parts = [
        f"{TYPE_LABELS.get(risk_type, risk_type)} {count}"
        for risk_type, count in counter.most_common()
    ]
    return f"Mixed risk · {', '.join(parts)} · {total} {noun}."


def main() -> None:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    contextual = json.loads(CONTEXTUAL.read_text(encoding="utf-8"))
    if not isinstance(manifest, list):
        raise ValueError(f"{MANIFEST} must contain an array")
    if not isinstance(contextual, list):
        raise ValueError(f"{CONTEXTUAL} must contain an array")

    contextual_tools: dict[str, set[str]] = defaultdict(set)
    risk_counts: dict[str, Counter[str]] = defaultdict(Counter)
    connector_names: dict[str, str] = {}

    for record in contextual:
        if not isinstance(record, dict):
            raise ValueError("contextual records must be objects")
        connector_id = connector_id_from(record)
        tool_name = record.get("toolName")
        risk_type = record.get("riskType")
        connector_name = record.get("connectorName")
        if not connector_id or not isinstance(tool_name, str) or not isinstance(risk_type, str):
            continue
        contextual_tools[connector_id].add(tool_name)
        risk_counts[connector_id][risk_type] += 1
        if isinstance(connector_name, str) and connector_name.strip():
            connector_names[connector_id] = connector_name

    for entry in manifest:
        if not isinstance(entry, dict):
            raise ValueError("manifest entries must be objects")
        connector_id = entry.get("id")
        if not isinstance(connector_id, str):
            raise ValueError("manifest entry missing id")
        tools = set(entry.get("tools") or [])
        tools.update(contextual_tools.get(connector_id, set()))
        if tools:
            entry["tools"] = sorted(tools)
        if connector_id in connector_names:
            entry["displayName"] = connector_names[connector_id]
        description = description_for(risk_counts.get(connector_id, Counter()))
        if description:
            entry["description"] = description

    MANIFEST.write_text(json.dumps(manifest, indent=0, ensure_ascii=True) + "\n", encoding="utf-8")
    print(f"wrote {len(manifest)} connector manifest entries to {MANIFEST}")


if __name__ == "__main__":
    main()
