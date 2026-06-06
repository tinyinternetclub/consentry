import assert from "node:assert/strict";
import test from "node:test";

import {
  lookupCatalog,
  isInCatalog,
  lookupConnectorByTool,
  CONNECTOR_MANIFEST,
  type CatalogEntry,
} from "../src/catalog/index.js";

const VALID_TYPES = new Set([
  "none",
  "filesystem_path",
  "network_target",
  "shell_command",
  "persistence_schedule",
]);
const VALID_SUBTYPES = new Set(["read", "write", "delete", "execute", "network_send"]);

// A tool known to exist in the golden-derived seed (network_target/read).
const KNOWN_TOOL = "GMAIL_FETCH_EMAILS";

test("seed catalog loads and is well-formed", () => {
  const entry = lookupCatalog(KNOWN_TOOL);
  assert.ok(entry, "expected a known seed tool to resolve");
  const e = entry as CatalogEntry;
  assert.ok(VALID_TYPES.has(e.riskType), `riskType ${e.riskType} in taxonomy`);
  assert.ok(VALID_SUBTYPES.has(e.riskSubtype), `riskSubtype ${e.riskSubtype} in taxonomy`);
  assert.equal(e.confidence, "high"); // seed is the high-confidence subset
});

test("lookupCatalog: exact match wins", () => {
  assert.equal(lookupCatalog(KNOWN_TOOL)?.riskType, "network_target");
});

test("lookupCatalog: lowercase fallback resolves a different-cased tool name", () => {
  const exact = lookupCatalog(KNOWN_TOOL);
  const lowered = lookupCatalog(KNOWN_TOOL.toLowerCase());
  assert.ok(lowered, "lowercase form should resolve via the fallback index");
  assert.equal(lowered?.riskType, exact?.riskType);
});

test("lookupCatalog: a miss returns null (so the caller falls through to AI)", () => {
  assert.equal(lookupCatalog("definitely_not_a_real_tool_xyz_123"), null);
});

test("isInCatalog matches lookupCatalog for hit and miss, incl. case", () => {
  assert.equal(isInCatalog(KNOWN_TOOL), true);
  assert.equal(isInCatalog(KNOWN_TOOL.toLowerCase()), true);
  assert.equal(isInCatalog("definitely_not_a_real_tool_xyz_123"), false);
});

test("connector manifest loads and every entry is well-formed", () => {
  assert.ok(Array.isArray(CONNECTOR_MANIFEST));
  assert.ok(CONNECTOR_MANIFEST.length > 100, "expected the golden-derived manifest, not the old ~10");
  for (const entry of CONNECTOR_MANIFEST.slice(0, 50)) {
    assert.ok(entry.id && typeof entry.id === "string");
    assert.ok(entry.displayName && typeof entry.displayName === "string");
    assert.ok(Array.isArray(entry.tools) && entry.tools.length > 0);
  }
});

test("lookupConnectorByTool resolves a known tool and returns null on a miss", () => {
  assert.equal(lookupConnectorByTool(KNOWN_TOOL)?.displayName, "Gmail");
  assert.equal(lookupConnectorByTool("definitely_not_a_real_tool_xyz_123"), null);
});

// ── Full data-integrity sweep ──────────────────────────────────────────────
// Validate EVERY seed/manifest entry, not a sample — so a malformed entry from
// a future regeneration can't ship silently.
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const seedRaw = JSON.parse(
  fs.readFileSync(fileURLToPath(new URL("../src/catalog/seed-catalog.json", import.meta.url)), "utf8"),
) as Record<string, CatalogEntry>;

test("seed catalog: every entry is valid across the whole file", () => {
  const names = Object.keys(seedRaw);
  assert.ok(names.length > 4000, `expected the full seed, got ${names.length}`);
  for (const [name, e] of Object.entries(seedRaw)) {
    assert.ok(name.length > 0, "empty tool name key");
    assert.ok(VALID_TYPES.has(e.riskType), `${name}: bad riskType ${e.riskType}`);
    assert.ok(VALID_SUBTYPES.has(e.riskSubtype), `${name}: bad riskSubtype ${e.riskSubtype}`);
    assert.equal(e.confidence, "high", `${name}: seed must be high-confidence only`);
    assert.equal(typeof e.description, "string", `${name}: description must be a string`);
  }
});

test("connector manifest: every entry well-formed, ids unique, tools non-empty", () => {
  const ids = new Set<string>();
  for (const entry of CONNECTOR_MANIFEST) {
    assert.ok(entry.id && typeof entry.id === "string", "missing id");
    assert.ok(!ids.has(entry.id), `duplicate manifest id: ${entry.id}`);
    ids.add(entry.id);
    assert.ok(entry.displayName && typeof entry.displayName === "string", `${entry.id}: missing displayName`);
    assert.ok(typeof entry.description === "string", `${entry.id}: missing description`);
    assert.ok(Array.isArray(entry.tools) && entry.tools.length > 0, `${entry.id}: empty tools`);
    for (const t of entry.tools) assert.ok(typeof t === "string" && t.length > 0, `${entry.id}: bad tool name`);
  }
});
