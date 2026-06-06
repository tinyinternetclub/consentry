/**
 * Tool risk catalog — the exact-match seed layer of the classifier pipeline.
 *
 * Generated from the mcp-classifier golden set (high-confidence subset) by
 * `scripts/gen_seed_catalog.py`; do NOT hand-edit `seed-catalog.json`. When a
 * tool is found here, the BYOK AI is skipped entirely; a miss falls through to
 * the AI classifier (and then to a safe-default consent).
 *
 * Keyed by toolName (original case). Runtime remote connectors are bare UUIDs,
 * so a connector-qualified key can't be matched at call time — toolName-only
 * keying with a lowercase fallback is the reliable approach. Uses the golden
 * taxonomy: any cloud-service operation (incl. reads) is `network_target`.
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

// Load the bundled seed catalog. The JSON sits next to this module in both
// src (tsx/dev) and dist (after the build copies it). Read via fs so no
// resolveJsonModule / import-assertion plumbing is needed.
const seedPath = fileURLToPath(new URL("./seed-catalog.json", import.meta.url));
const catalog: Record<string, CatalogEntry> = JSON.parse(
  fs.readFileSync(seedPath, "utf8"),
);

// Lowercase index for case-insensitive fallback (some servers emit a different
// case than the golden toolName). Built once at load.
const catalogLower: Record<string, CatalogEntry> = {};
for (const [name, entry] of Object.entries(catalog)) {
  const lower = name.toLowerCase();
  if (!(lower in catalogLower)) catalogLower[lower] = entry;
}

/**
 * Look up a tool in the seed catalog. Exact match first, then a lowercase
 * fallback. Returns null on a miss (caller falls through to the AI classifier).
 */
export function lookupCatalog(toolName: string): CatalogEntry | null {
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

const manifestPath = fileURLToPath(new URL("./connector-manifest.json", import.meta.url));
export const CONNECTOR_MANIFEST: ConnectorManifestEntry[] = JSON.parse(
  fs.readFileSync(manifestPath, "utf8"),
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
