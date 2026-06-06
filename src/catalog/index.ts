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

/**
 * Resolve a tool name to its connector manifest entry.
 * Useful when we need a human-readable connector name for historical
 * events that don't have a matching row in the servers table.
 */
export function lookupConnectorByTool(toolName: string): ConnectorManifestEntry | null {
  return CONNECTOR_MANIFEST.find((entry) => entry.tools.includes(toolName)) ?? null;
}

// ─── Connector manifest ────────────────────────────────────────────────────────
// Groups catalog tools by connector for dashboard display and API responses.

export interface ConnectorManifestEntry {
  id: string;
  displayName: string;
  description: string;
  tools: string[];
}

export const CONNECTOR_MANIFEST: ConnectorManifestEntry[] = [
  {
    id: "gmail",
    displayName: "Gmail",
    description: "Read, compose, and manage Gmail messages and drafts.",
    tools: [
      "gmail_get_profile", "gmail_list_labels", "gmail_list_drafts",
      "gmail_search_messages", "gmail_read_message", "gmail_read_thread",
      "gmail_create_draft",
    ],
  },
  {
    id: "gcal",
    displayName: "Google Calendar",
    description: "Read, create, update, and manage Google Calendar events.",
    tools: [
      "gcal_list_calendars", "gcal_list_events", "gcal_get_event",
      "gcal_find_meeting_times", "gcal_find_my_free_time", "gcal_create_event",
      "gcal_update_event", "gcal_delete_event", "gcal_respond_to_event",
    ],
  },
  {
    id: "notion",
    displayName: "Notion",
    description: "Search, read, create, and update pages and databases in Notion.",
    tools: [
      "notion-search", "notion-fetch", "notion-get-users", "notion-get-teams",
      "notion-get-comments", "notion-create-pages", "notion-create-database",
      "notion-create-view", "notion-create-comment", "notion-update-page",
      "notion-update-data-source", "notion-update-view", "notion-duplicate-page",
      "notion-move-pages",
    ],
  },
  {
    id: "figma",
    displayName: "Figma",
    description: "Access and analyze Figma designs, components, and variables.",
    tools: [
      "use_figma", "get_screenshot", "get_design_context", "get_metadata",
      "get_variable_defs", "get_figjam", "generate_diagram", "search_design_system",
      "create_design_system_rules", "create_new_file", "whoami",
      "get_code_connect_map", "get_code_connect_suggestions", "add_code_connect_map",
      "send_code_connect_mappings",
    ],
  },
  {
    id: "filesystem",
    displayName: "Filesystem",
    description: "Read, write, and manage files on the local filesystem.",
    tools: [
      "read_file", "write_file", "edit_file", "create_directory", "list_directory",
      "list_directory_with_sizes", "directory_tree", "move_file", "search_files",
      "get_file_info", "read_multiple_files", "read_text_file", "read_media_file",
      "list_allowed_directories",
    ],
  },
  {
    id: "slack",
    displayName: "Slack",
    description: "Send messages, read channels, and search Slack workspaces.",
    tools: [
      "slack_send_message", "slack_send_message_draft", "slack_schedule_message",
      "slack_read_channel", "slack_read_thread", "slack_read_user_profile",
      "slack_search_channels", "slack_search_public", "slack_search_public_and_private",
      "slack_search_users", "slack_create_canvas", "slack_read_canvas",
      "slack_update_canvas",
    ],
  },
  {
    id: "canva",
    displayName: "Canva",
    description: "Create, edit, and manage Canva designs and brand assets.",
    tools: [
      "search-designs", "search-folders", "get-design", "get-design-content",
      "get-design-pages", "get-design-thumbnail", "get-export-formats",
      "get-presenter-notes", "get-assets", "list-brand-kits", "list-comments",
      "list-replies", "list-folder-items", "resolve-shortlink", "export-design",
      "generate-design", "generate-design-structured", "create-design-from-candidate",
      "create-folder", "comment-on-design", "reply-to-comment", "resize-design",
      "move-item-to-folder", "import-design-from-url", "upload-asset-from-url",
      "request-outline-review", "start-editing-transaction",
      "perform-editing-operations", "commit-editing-transaction",
      "cancel-editing-transaction",
    ],
  },
  {
    id: "gmail_native",
    displayName: "Gmail",
    description: "Read, compose, label, and manage Gmail messages, threads, and drafts.",
    tools: [
      "search_threads", "get_thread", "list_drafts", "create_draft",
      "list_labels", "create_label", "update_label", "delete_label",
      "label_message", "label_thread", "unlabel_message", "unlabel_thread",
    ],
  },
  {
    id: "airtable",
    displayName: "Airtable",
    description: "Read, create, update, and manage Airtable bases, tables, fields, and records.",
    tools: [
      "list_workspaces", "list_bases", "search_bases", "create_base",
      "list_tables_for_base", "create_table", "update_table", "get_table_schema",
      "create_field", "update_field",
      "list_records_for_table", "search_records", "create_records_for_table",
      "update_records_for_table", "delete_records_for_table",
      "list_pages_for_base", "get_record_for_page",
      "list_record_comments", "create_record_comment", "ping",
    ],
  },
];

