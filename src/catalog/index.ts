/**
 * Tool risk catalog — the exact-match seed layer of the classifier pipeline.
 *
 * Generated from the mcp-classifier golden set (high-confidence subset) by
 * `scripts/gen_seed_catalog.py`; do NOT hand-edit `seed-catalog.json`. When a
 * tool is found here, the BYOK AI is skipped entirely; a miss falls through to
 * the AI classifier (and then to a safe-default consent).
 *
 * The contextual seed is keyed by connector/tool or server/tool when that
 * identity exists; the legacy toolName-only seed remains the fallback. The
 * contextual seed is generated from contextual golden records by
 * `scripts/gen_contextual_seed_catalog.py`; do NOT hand-edit
 * `contextual-seed-catalog.json`.
 *
 * Risk subtypes: "read" | "write" | "delete" | "execute" | "network_send"
 */

import fs from "node:fs";
import { fileURLToPath } from "node:url";

export interface CatalogEntry {
  riskType: string;
  riskSubtype: string;
  confidence: "high" | "medium";
  description: string;
}

export interface ContextualCatalogRecord extends CatalogEntry {
  toolName: string;
  connectorId?: string | null;
  connectorName?: string | null;
  serverName?: string | null;
  parameters?: Record<string, unknown> | null;
}

export interface CatalogLookupContext {
  connectorId?: string | null;
  connectorName?: string | null;
  serverName?: string | null;
  surfaceLabel?: string | null;
}

const CONNECTOR_ALIASES: Record<string, string> = {
  "claude preview": "frontend_design_loop_mcp",
  "frontend design loop mcp": "frontend_design_loop_mcp",
  "frontend-design-loop-mcp": "frontend_design_loop_mcp",
};

function normalizeContextKey(value?: string | null): string | null {
  const normalized = value
    ?.trim()
    .toLowerCase()
    .replace(/[@/]+/g, " ")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return normalized || null;
}

/**
 * Load a bundled JSON data asset (sits next to this module in both src and
 * dist). Defensive on purpose: a missing or corrupt asset must NOT brick the
 * hook (a security gate) at import time — it degrades to `fallback` so every
 * tool simply falls through to the AI classifier / safe-default consent.
 * Exported for testing the degraded path.
 */
export function loadBundledJson<T>(relPath: string, fallback: T, label: string): T {
  try {
    const p = fileURLToPath(new URL(relPath, import.meta.url));
    return JSON.parse(fs.readFileSync(p, "utf8")) as T;
  } catch (err) {
    process.stderr.write(
      `[consentry] failed to load ${label} (${relPath}); continuing without it: ${
        err instanceof Error ? err.message : String(err)
      }\n`,
    );
    return fallback;
  }
}

const catalog = loadBundledJson<Record<string, CatalogEntry>>(
  "./seed-catalog.json", {}, "seed catalog",
);

export const CONTEXTUAL_CATALOG = loadBundledJson<ContextualCatalogRecord[]>(
  "./contextual-seed-catalog.json", [], "contextual seed catalog",
);

// Lowercase index for case-insensitive fallback (some servers emit a different
// case than the golden toolName). Built once at load.
const catalogLower: Record<string, CatalogEntry> = {};
for (const [name, entry] of Object.entries(catalog)) {
  const lower = name.toLowerCase();
  if (!(lower in catalogLower)) catalogLower[lower] = entry;
}

const contextualByConnectorTool: Record<string, CatalogEntry> = {};
const contextualByServerTool: Record<string, CatalogEntry> = {};

function contextualLookupKey(contextKey: string, toolName: string): string {
  return `${contextKey}/${toolName.toLowerCase()}`;
}

function aliasConnectorKey(contextKey: string): string {
  return CONNECTOR_ALIASES[contextKey.replace(/_/g, " ")] ?? contextKey;
}

for (const record of CONTEXTUAL_CATALOG) {
  if (!record.toolName) continue;
  const entry: CatalogEntry = {
    riskType: record.riskType,
    riskSubtype: record.riskSubtype,
    confidence: record.confidence,
    description: record.description,
  };

  const connectorKeys = [
    normalizeContextKey(record.connectorId),
    normalizeContextKey(record.connectorName),
  ];
  for (const key of connectorKeys) {
    if (!key) continue;
    contextualByConnectorTool[contextualLookupKey(aliasConnectorKey(key), record.toolName)] = entry;
  }

  const serverKey = normalizeContextKey(record.serverName);
  if (serverKey) {
    contextualByServerTool[contextualLookupKey(serverKey, record.toolName)] = entry;
  }
}

function lookupContextualCatalog(
  toolName: string,
  context?: CatalogLookupContext | null,
): CatalogEntry | null {
  if (!context) return null;
  const connectorNames = [
    normalizeContextKey(context.connectorId),
    normalizeContextKey(context.connectorName),
    normalizeContextKey(context.surfaceLabel),
  ];

  for (const key of connectorNames) {
    if (!key) continue;
    const entry = contextualByConnectorTool[contextualLookupKey(aliasConnectorKey(key), toolName)];
    if (entry) return entry;
  }

  const serverKey = normalizeContextKey(context.serverName);
  if (serverKey) {
    const entry = contextualByServerTool[contextualLookupKey(serverKey, toolName)];
    if (entry) return entry;
  }

  return null;
}

/**
 * Look up a tool in the seed catalog. Exact match first, then a lowercase
 * fallback. Returns null on a miss (caller falls through to the AI classifier).
 */
export function lookupCatalog(
  toolName: string,
  context?: CatalogLookupContext | null,
): CatalogEntry | null {
  const contextual = lookupContextualCatalog(toolName, context);
  if (contextual) return contextual;
  return catalog[toolName] ?? catalogLower[toolName.toLowerCase()] ?? null;
}

/**
 * Check if a tool is in the catalog.
 */
export function isInCatalog(toolName: string): boolean {
  return toolName in catalog || toolName.toLowerCase() in catalogLower;
}

// ─── Connector manifest ─────────────────────────────────────────────────────
// Groups tools by connector for dashboard display and UUID recognition. Loaded
// from connector-manifest.json (generated from golden by gen_seed_catalog.py).
// A connector is recognized at runtime by matching the tool names a UUID has
// called against this manifest, so real golden tool names matter here.

export interface ConnectorManifestEntry {
  id: string;
  displayName: string;
  description: string;
  tools: string[];
}

export const CONNECTOR_MANIFEST: ConnectorManifestEntry[] = loadBundledJson<ConnectorManifestEntry[]>(
  "./connector-manifest.json", [], "connector manifest",
);

// Reverse index (toolName → connector) so lookupConnectorByTool is O(1) instead
// of scanning every connector's tool list on each call. First writer wins on a
// tool-name collision across connectors (rare, display-only).
const toolToConnector: Record<string, ConnectorManifestEntry> = {};
for (const entry of CONNECTOR_MANIFEST) {
  for (const tool of entry.tools) {
    if (!(tool in toolToConnector)) toolToConnector[tool] = entry;
  }
}

/**
 * Resolve a tool name to its connector manifest entry.
 * Useful when we need a human-readable connector name for historical
 * events that don't have a matching row in the servers table.
 */
export function lookupConnectorByTool(toolName: string): ConnectorManifestEntry | null {
  return toolToConnector[toolName] ?? null;
}
