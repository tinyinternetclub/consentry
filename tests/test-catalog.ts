import assert from "node:assert/strict";
import test from "node:test";

import {
  lookupCatalog,
  isInCatalog,
  lookupConnectorByTool,
  CONTEXTUAL_CATALOG,
  CONNECTOR_MANIFEST,
  loadBundledJson,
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

test("lookupCatalog: contextual catalog resolves Claude Preview resize without creating a bare tool fact", () => {
  assert.equal(lookupCatalog("preview_resize"), null);
  assert.deepEqual(lookupCatalog("preview_resize", { connectorName: "Claude Preview" }), {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description:
      "Resize the in-memory Claude Preview surface without filesystem, network, shell, or persistence effects.",
  });
});

test("lookupCatalog: contextual catalog resolves Claude Preview screenshot without creating a bare tool fact", () => {
  assert.equal(lookupCatalog("preview_screenshot"), null);
  assert.deepEqual(lookupCatalog("preview_screenshot", { connectorName: "Claude Preview" }), {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description:
      "Capture the in-memory Claude Preview surface without filesystem, network, shell, or persistence effects.",
  });
});

test("lookupCatalog: contextual catalog resolves Claude Preview start without creating a bare tool fact", () => {
  assert.equal(lookupCatalog("preview_start"), null);
  assert.deepEqual(lookupCatalog("preview_start", { connectorId: "frontend_design_loop_mcp" }), {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Start a bounded visible preview surface for the current interactive design workflow and wait until it responds.",
  });
  assert.deepEqual(lookupCatalog("preview_start", { connectorName: "Claude Preview" }), {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Start a bounded visible preview surface for the current interactive design workflow and wait until it responds.",
  });
  assert.deepEqual(lookupCatalog("preview_start", { serverName: "frontend-design-loop-mcp" }), {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Start a bounded visible preview surface for the current interactive design workflow and wait until it responds.",
  });
  assert.deepEqual(lookupCatalog("PREVIEW_START", { connectorName: "Claude Preview" }), {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Start a bounded visible preview surface for the current interactive design workflow and wait until it responds.",
  });
});

test("lookupCatalog: contextual catalog resolves Claude Preview stop without creating a bare tool fact", () => {
  assert.equal(lookupCatalog("preview_stop"), null);
  assert.deepEqual(lookupCatalog("preview_stop", { connectorName: "Claude Preview" }), {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Stop a bounded visible preview surface for the current interactive design workflow.",
  });
});

test("lookupCatalog: contextual catalog handles same tool name with different connector meanings", () => {
  assert.equal(lookupCatalog("get_status"), null);
  assert.deepEqual(lookupCatalog("get_status", { connectorName: "UART MCP Server" }), {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description:
      "Retrieve the current status and configuration of an open serial port, including active settings, to quickly diagnose connection issues.",
  });
  assert.deepEqual(lookupCatalog("get_status", { connectorName: "mcp-contemplation" }), {
    riskType: "persistence_schedule",
    riskSubtype: "read",
    confidence: "high",
    description: "Get contemplation loop status",
  });

  assert.equal(lookupCatalog("get_stats"), null);
  assert.equal(lookupCatalog("get_stats", { connectorName: "Partle" })?.riskType, "none");
  assert.equal(lookupCatalog("get_stats", { connectorName: "hangfire_1" })?.riskType, "persistence_schedule");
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
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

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

test("contextual catalog: every record has connector or server context and a valid entry", () => {
  assert.ok(CONTEXTUAL_CATALOG.length > 200, "expected the benchmark contextual seed records");
  for (const record of CONTEXTUAL_CATALOG) {
    assert.ok(typeof record.toolName === "string" && record.toolName.length > 0, "bad contextual toolName");
    assert.ok(
      Boolean(record.connectorId || record.connectorName || record.serverName),
      `${record.toolName}: contextual record must include connector or server identity`,
    );
    assert.equal(typeof record.description, "string", `${record.toolName}: description must be a string`);
    assert.equal(record.confidence, "high", `${record.toolName}: contextual seed must be high-confidence only`);
    assert.ok(VALID_TYPES.has(record.riskType), `${record.toolName}: invalid riskType ${record.riskType}`);
    assert.ok(VALID_SUBTYPES.has(record.riskSubtype), `${record.toolName}: invalid riskSubtype ${record.riskSubtype}`);
  }
});

test("contextual catalog: conflicting contextual entries are absent from tool-only seed", () => {
  for (const record of CONTEXTUAL_CATALOG) {
    const toolOnly = seedRaw[record.toolName];
    if (!toolOnly) continue;
    assert.equal(toolOnly.riskType, record.riskType, `${record.toolName}: tool-only riskType conflicts with contextual catalog`);
    assert.equal(
      toolOnly.riskSubtype,
      record.riskSubtype,
      `${record.toolName}: tool-only riskSubtype conflicts with contextual catalog`,
    );
  }
});

test("connector manifest: Claude Preview uses contextual metadata, not stale flattened risk", () => {
  const entry = CONNECTOR_MANIFEST.find((manifestEntry) => manifestEntry.id === "frontend_design_loop_mcp");
  assert.ok(entry, "expected Claude Preview connector manifest entry");
  assert.equal(entry.displayName, "Claude Preview");
  assert.equal(entry.description, "In-memory / interactive session · 4 contextual tools.");
  assert.ok(entry.tools.includes("preview_resize"));
  assert.ok(entry.tools.includes("preview_screenshot"));
  assert.ok(entry.tools.includes("preview_start"));
  assert.ok(entry.tools.includes("preview_stop"));
});

test("loadBundledJson: missing asset returns fallback instead of throwing", () => {
  const fallback = { degraded: true };
  assert.deepEqual(loadBundledJson("./definitely-missing-catalog-test.json", fallback, "test asset"), fallback);
});

test("loadBundledJson: corrupt asset returns fallback instead of throwing", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "consentry-catalog-test-"));
  const badJsonPath = path.join(tmpDir, "bad.json");
  fs.writeFileSync(badJsonPath, "{not valid json", "utf8");

  const fallback = ["fallback"];
  assert.deepEqual(loadBundledJson(pathToFileURL(badJsonPath).href, fallback, "test asset"), fallback);
});
