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
  description: string;
  type: "remote";
  source: "cardamom_cache" | "activity";
  evidence: string[];
  hookActive: boolean;
  tools: ConnectorTool[];
}

interface UseConnectorsResult {
  connectors: ConnectorEntry[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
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

  return { connectors, loading, error, reload: load };
}
