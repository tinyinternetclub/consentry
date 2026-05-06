import { useState, useCallback, useEffect } from "react";
import { api } from "../lib/api";
import type { ServerEntry } from "../pages/dashboard/ServersTab";
import { formatServerName } from "../lib/utils";
import { useTimeFormat } from "../context/TimeFormatContext";

// Raw shape returned by GET /api/servers
interface ApiServer {
  id: string;
  name: string;
  command: string;
  args: string[];
  source: "registry" | "manual" | "auto-detected";
  registry_identifier: string | null;
  protected: boolean;
  last_scanned: string | null;
  call_count: number;
}

// Mock tool data keyed by server name — retained until GET /api/servers/:id/tools exists.
// Only the server-level fields (protected, callCount, lastScanned, source) come from the API.
const MOCK_TOOLS: Record<string, ServerEntry["tools"]> = {
  github: [
    { name: "github_push_files",        description: "Push commits to a GitHub repository branch.",                riskLevel: "high",   riskSubtype: "write",  classifiedBy: "catalog" },
    { name: "github_create_pr",         description: "Create a pull request in a GitHub repository.",              riskLevel: "medium", riskSubtype: "write",  classifiedBy: "catalog" },
    { name: "github_create_issue",      description: "Create a new issue in a GitHub repository.",                 riskLevel: "medium", riskSubtype: "write",  classifiedBy: "catalog" },
    { name: "github_get_file_contents", description: "Read file or directory contents from a GitHub repository.",  riskLevel: "low",    riskSubtype: "read",   classifiedBy: "catalog" },
    { name: "github_search_code",       description: "Search for code across GitHub repositories.",                riskLevel: "low",    riskSubtype: "read",   classifiedBy: "catalog" },
  ],
  notion: [
    { name: "notion_create_page",    description: "Creates one or more Notion pages with properties and content.",          riskLevel: "medium", riskSubtype: "write", classifiedBy: "catalog" },
    { name: "notion_update_page",    description: "Updates a Notion page's properties, content, icon, or cover.",          riskLevel: "medium", riskSubtype: "write", classifiedBy: "catalog" },
    { name: "notion_search",         description: "Searches Notion workspace and connected sources with filtering.",        riskLevel: "low",    riskSubtype: "read",  classifiedBy: "catalog" },
    { name: "notion_query_database", description: "Retrieves details about a Notion page, database, or data source by URL.", riskLevel: "low",   riskSubtype: "read",  classifiedBy: "catalog" },
  ],
  filesystem: [
    { name: "write_file",     description: "Writes content to a file on the local filesystem.",              riskLevel: "high",   riskSubtype: "write",  classifiedBy: "catalog" },
    { name: "delete_file",    description: "Deletes a file from the local filesystem.",                      riskLevel: "high",   riskSubtype: "delete", classifiedBy: "catalog" },
    { name: "move_file",      description: "Moves or renames a file on the local filesystem.",               riskLevel: "medium", riskSubtype: "write",  classifiedBy: "catalog" },
    { name: "read_file",      description: "Reads a file from the local filesystem.",                        riskLevel: "low",    riskSubtype: "read",   classifiedBy: "catalog" },
    { name: "list_directory", description: "Lists files and directories in a local directory.",               riskLevel: "low",    riskSubtype: "read",   classifiedBy: "catalog" },
    { name: "search_files",   description: "Searches for files matching a pattern on the local filesystem.", riskLevel: "low",    riskSubtype: "read",   classifiedBy: "catalog" },
  ],
  "obsidian-vault": [
    { name: "obsidian_write_note",   description: "Creates or overwrites a note in the Obsidian vault.",   riskLevel: "medium", riskSubtype: "write", classifiedBy: "heuristic" },
    { name: "obsidian_read_note",    description: "Reads the contents of a note from the Obsidian vault.", riskLevel: "low",    riskSubtype: "read",  classifiedBy: "heuristic" },
    { name: "obsidian_search_notes", description: "Searches notes in the Obsidian vault by keyword.",      riskLevel: "low",    riskSubtype: "read",  classifiedBy: "heuristic" },
  ],
};

const MOCK_DESCRIPTIONS: Record<string, string> = {
  github:     "Access GitHub repositories, issues, pull requests, and code search.",
  notion:     "Search, read, create, and update pages and databases in Notion.",
  filesystem: "Read, write, and manage files on the local filesystem.",
  "obsidian-vault": "Read, write, and search notes in an Obsidian vault.",
};

// Registry URLs derived from registry_identifier (npm packages → npmjs.com)
function registryUrl(identifier: string | null): string | undefined {
  if (!identifier) return undefined;
  if (identifier.startsWith("@") || !identifier.includes("/")) {
    return `https://www.npmjs.com/package/${identifier}`;
  }
  return undefined;
}

function formatLastScanned(iso: string | null, formatTime: (d: Date) => string): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + ", " + formatTime(d);
}

function toServerEntry(s: ApiServer, formatTime: (d: Date) => string): ServerEntry {
  const name = s.name ?? "";
  const normalizedName = formatServerName(name);
  return {
    id: s.id,
    name: normalizedName,
    description: MOCK_DESCRIPTIONS[name] ?? MOCK_DESCRIPTIONS[name.toLowerCase()] ?? `MCP server: ${normalizedName}`,
    command: s.command ?? "",
    args: s.args ?? [],
    source: s.source ?? "manual",
    registryIdentifier: s.registry_identifier ?? undefined,
    registryUrl: registryUrl(s.registry_identifier),
    protected: s.protected,
    lastScanned: formatLastScanned(s.last_scanned, formatTime),
    callCount: s.call_count,
    tools: MOCK_TOOLS[name] ?? MOCK_TOOLS[name.toLowerCase()] ?? [],
  };
}

interface UseServersResult {
  servers: ServerEntry[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

export function useServers(): UseServersResult {
  const [servers, setServers] = useState<ServerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { formatTime } = useTimeFormat();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const raw = await api.get<ApiServer[]>("/servers");
      setServers(raw.map((s) => toServerEntry(s, formatTime)));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [formatTime]);

  useEffect(() => { void load(); }, [load]);

  return { servers, loading, error, reload: load };
}
