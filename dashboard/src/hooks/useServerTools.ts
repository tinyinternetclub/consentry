import { useState, useCallback, useEffect } from "react";
import { api } from "../lib/api";

export interface ServerTool {
  name: string;
  description: string;
  riskLevel: "low" | "medium" | "high";
  riskSubtype: string;
  classifiedBy: string;
}

interface UseServerToolsResult {
  tools: ServerTool[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

export function useServerTools(serverId: string | null): UseServerToolsResult {
  const [tools, setTools] = useState<ServerTool[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!serverId) {
      setTools([]);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await api.get<ServerTool[]>(`/servers/${encodeURIComponent(serverId)}/tools`);
      setTools(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setTools([]);
    } finally {
      setLoading(false);
    }
  }, [serverId]);

  useEffect(() => {
    void load();
  }, [load]);

  return { tools, loading, error, reload: load };
}
