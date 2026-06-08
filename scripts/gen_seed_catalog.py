#!/usr/bin/env python3
"""Generate the tool-only seed catalog from legacy seed plus contextual facts.

This repo does not currently include the upstream full golden corpus that first
created `seed-catalog.json`. Until that source is restored, this generator treats
the checked-in seed as the legacy high-confidence input and removes entries whose
tool-only classification conflicts with a contextual record. Those tools must be
classified through connector/server context or fall through to AI/consent.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SEED = ROOT / "src" / "catalog" / "seed-catalog.json"
DEFAULT_CONTEXTUAL = ROOT / "src" / "catalog" / "contextual-seed-catalog.json"

RISK_TYPES = {
    "none",
    "filesystem_path",
    "network_target",
    "shell_command",
    "persistence_schedule",
}
RISK_SUBTYPES = {"read", "write", "delete", "execute", "network_send"}


def load_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def validate_entry(tool_name: str, entry: dict[str, Any]) -> None:
    if entry.get("riskType") not in RISK_TYPES:
        raise ValueError(f"{tool_name}: invalid riskType {entry.get('riskType')!r}")
    if entry.get("riskSubtype") not in RISK_SUBTYPES:
        raise ValueError(f"{tool_name}: invalid riskSubtype {entry.get('riskSubtype')!r}")
    if entry.get("confidence") != "high":
        raise ValueError(f"{tool_name}: seed entries must be high-confidence")
    if not isinstance(entry.get("description"), str):
        raise ValueError(f"{tool_name}: description must be a string")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--seed", type=Path, default=DEFAULT_SEED)
    parser.add_argument("--contextual", type=Path, default=DEFAULT_CONTEXTUAL)
    args = parser.parse_args()

    seed = load_json(args.seed)
    contextual = load_json(args.contextual)
    if not isinstance(seed, dict):
        raise ValueError(f"{args.seed} must contain an object")
    if not isinstance(contextual, list):
        raise ValueError(f"{args.contextual} must contain an array")

    removed: dict[str, str] = {}
    contextual_classes: dict[str, set[tuple[str, str]]] = {}
    for tool_name, entry in list(seed.items()):
        if not isinstance(entry, dict):
            raise ValueError(f"{tool_name}: seed entry must be an object")
        validate_entry(tool_name, entry)

    for record in contextual:
        if not isinstance(record, dict):
            raise ValueError("contextual records must be objects")
        tool_name = record.get("toolName")
        if not isinstance(tool_name, str) or not tool_name:
            raise ValueError("contextual record missing toolName")
        validate_entry(tool_name, record)
        contextual_classes.setdefault(tool_name, set()).add((record["riskType"], record["riskSubtype"]))

    ambiguous_contextual_tools = {
        tool_name
        for tool_name, classifications in contextual_classes.items()
        if len(classifications) > 1
    }

    for record in contextual:
        tool_name = record["toolName"]
        existing = seed.get(tool_name)
        if not isinstance(existing, dict):
            continue

        if tool_name in ambiguous_contextual_tools:
            del seed[tool_name]
            removed[tool_name] = "multiple contextual classifications"
            continue

        same_classification = (
            existing.get("riskType") == record.get("riskType")
            and existing.get("riskSubtype") == record.get("riskSubtype")
        )
        if not same_classification:
            del seed[tool_name]
            removed[tool_name] = "contextual classification conflicts with tool-only seed"

    ordered = {key: seed[key] for key in sorted(seed)}
    args.seed.write_text(json.dumps(ordered, indent=0, ensure_ascii=True) + "\n", encoding="utf-8")

    suffix = ""
    if removed:
        details = ", ".join(f"{tool} ({reason})" for tool, reason in sorted(removed.items()))
        suffix = f"; removed ambiguous tool-only entries: {details}"
    print(f"wrote {len(ordered)} tool-only seed records to {args.seed}{suffix}")


if __name__ == "__main__":
    main()
