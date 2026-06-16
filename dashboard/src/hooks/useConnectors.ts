import { useState, useCallback, useEffect } from "react";
import { api } from "../lib/api";

// Shape returned by GET /api/connectors
export interface ConnectorTool {
  name: string;
  riskType: string;
  riskSubtype: string;
  description: string;
}

export interface ConnectorEntry {
  id: string;
  displayName: string;
  alias: string | null;
  description: string;
  type: "remote";
  source: "configured" | "activity";
  evidence: string[];
  hookActive: boolean;
  tools: ConnectorTool[];
}

interface UseConnectorsResult {
  connectors: ConnectorEntry[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  setAlias: (id: string, alias: string) => Promise<void>;
}

export function useConnectors(): UseConnectorsResult {
  const [connectors, setConnectors] = useState<ConnectorEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const raw = await api.get<ConnectorEntry[]>("/connectors");
      setConnectors(raw);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const setAlias = useCallback(async (id: string, alias: string) => {
    await api.patch(`/connectors/${encodeURIComponent(id)}/alias`, { alias });
    const trimmed = alias.trim();
    setConnectors((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              alias: trimmed || null,
              // Optimistically reflect the new name; a reload reconciles the
              // canonical resolution (e.g. clearing falls back to the UUID).
              displayName: trimmed || c.displayName,
            }
          : c,
      ),
    );
  }, []);

  return { connectors, loading, error, reload: load, setAlias };
}
