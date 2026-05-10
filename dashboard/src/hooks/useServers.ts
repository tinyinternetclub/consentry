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

// Descriptions for known servers (fallback if no description available)
const SERVER_DESCRIPTIONS: Record<string, string> = {
  github:     "Access GitHub repositories, issues, pull requests, and code search.",
  notion:     "Search, read, create, and update pages and databases in Notion.",
  filesystem: "Read, write, and manage files on the local filesystem.",
  obsidian:   "Read, write, and search notes in an Obsidian vault.",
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
    name,
    description: SERVER_DESCRIPTIONS[name] ?? SERVER_DESCRIPTIONS[name.toLowerCase()] ?? `MCP server: ${normalizedName}`,
    command: s.command ?? "",
    args: s.args ?? [],
    source: s.source ?? "manual",
    registryIdentifier: s.registry_identifier ?? undefined,
    registryUrl: registryUrl(s.registry_identifier),
    protected: s.protected,
    lastScanned: formatLastScanned(s.last_scanned, formatTime),
    callCount: s.call_count,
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
