#!/usr/bin/env python3
"""Generate the connector/server-aware seed catalog.

Every input record must preserve the context the classifier saw: tool name,
connector name and/or server name, description, parameters, and expected risk.
The output is consumed before the legacy tool-only fallback, so ambiguous tool
names keep their connector/server meaning instead of being flattened.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_INPUTS = [
    ROOT / "benchmark" / "golden-sample.json",
    ROOT / "benchmark" / "contextual-golden.json",
]
OUTPUT = ROOT / "src" / "catalog" / "contextual-seed-catalog.json"

RISK_TYPES = {
    "none",
    "filesystem_path",
    "network_target",
    "shell_command",
    "persistence_schedule",
}
RISK_SUBTYPES = {"read", "write", "delete", "execute", "network_send"}


def require_string(record: dict[str, Any], key: str) -> str:
    value = record.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{record.get('toolName', '<unknown>')}: missing {key}")
    return value


def optional_string(record: dict[str, Any], key: str) -> str:
    value = record.get(key)
    if value is None:
        return ""
    if not isinstance(value, str):
        raise ValueError(f"{record.get('toolName', '<unknown>')}: {key} must be a string")
    return value


def normalize_contextual_record(raw: dict[str, Any], source: Path) -> dict[str, Any]:
    tool_name = require_string(raw, "toolName")
    connector_id = raw.get("connectorId")
    connector_name = raw.get("connectorName")
    server_name = raw.get("serverName", raw.get("serverCommand"))
    description = optional_string(raw, "description")
    expected = raw.get("expected")
    if not isinstance(expected, dict):
        raise ValueError(f"{source}:{tool_name}: missing expected classification")

    if not any(isinstance(value, str) and value.strip() for value in [connector_id, connector_name, server_name]):
        raise ValueError(f"{source}:{tool_name}: contextual record needs connector or server identity")

    risk_type = expected.get("riskType")
    risk_subtype = expected.get("riskSubtype")
    if risk_type not in RISK_TYPES:
        raise ValueError(f"{source}:{tool_name}: invalid riskType {risk_type!r}")
    if risk_subtype not in RISK_SUBTYPES:
        raise ValueError(f"{source}:{tool_name}: invalid riskSubtype {risk_subtype!r}")

    return {
        "toolName": tool_name,
        "connectorId": connector_id,
        "connectorName": connector_name,
        "serverName": server_name,
        "description": description,
        "parameters": raw.get("parameters") or {},
        "riskType": risk_type,
        "riskSubtype": risk_subtype,
        "confidence": "high",
    }


def contextual_key(record: dict[str, Any]) -> tuple[str, str | None, str | None, str | None]:
    return (
        str(record["toolName"]),
        record.get("connectorId") if isinstance(record.get("connectorId"), str) else None,
        record.get("connectorName") if isinstance(record.get("connectorName"), str) else None,
        record.get("serverName") if isinstance(record.get("serverName"), str) else None,
    )


def normalize_key(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    normalized = "".join(ch.lower() if ch.isalnum() else "_" for ch in value.strip())
    normalized = "_".join(part for part in normalized.split("_") if part)
    return normalized or None


def assert_lookup_indexes_are_unambiguous(records: list[dict[str, Any]]) -> None:
    indexes: dict[str, dict[str, tuple[str, str]]] = {
        "connectorId": {},
        "connectorName": {},
        "serverName": {},
    }
    for record in records:
        classification = (record["riskType"], record["riskSubtype"])
        tool_name = str(record["toolName"]).lower()
        for field, index in indexes.items():
            context_key = normalize_key(record.get(field))
            if not context_key:
                continue
            lookup_key = f"{context_key}/{tool_name}"
            existing = index.get(lookup_key)
            if existing and existing != classification:
                raise ValueError(
                    f"{record['toolName']}: contextual {field}/tool key {lookup_key!r} "
                    f"has conflicting classifications {existing} and {classification}"
                )
            index[lookup_key] = classification


def main() -> None:
    inputs = DEFAULT_INPUTS

    records: list[dict[str, Any]] = []
    seen: dict[tuple[str, str | None, str | None, str | None], dict[str, Any]] = {}

    for input_path in inputs:
        raw_records = json.loads(input_path.read_text(encoding="utf-8"))
        if not isinstance(raw_records, list):
            raise ValueError(f"{input_path} must contain a JSON array")
        for raw in raw_records:
            if not isinstance(raw, dict):
                raise ValueError(f"{input_path}: contextual golden records must be objects")
            record = normalize_contextual_record(raw, input_path)
            key = contextual_key(record)
            existing = seen.get(key)
            if existing:
                same_classification = (
                    existing["riskType"] == record["riskType"]
                    and existing["riskSubtype"] == record["riskSubtype"]
                )
                if not same_classification:
                    raise ValueError(f"{input_path}:{record['toolName']}: duplicate contextual key has conflicting risk")
                continue
            seen[key] = record
            records.append(record)

    assert_lookup_indexes_are_unambiguous(records)

    records.sort(
        key=lambda record: (
            str(record.get("connectorId") or ""),
            str(record.get("serverName") or ""),
            str(record["toolName"]).lower(),
        )
    )
    OUTPUT.write_text(json.dumps(records, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    joined_inputs = ", ".join(str(path.relative_to(ROOT)) for path in inputs)
    print(f"wrote {len(records)} contextual seed records to {OUTPUT} from {joined_inputs}")


if __name__ == "__main__":
    main()
