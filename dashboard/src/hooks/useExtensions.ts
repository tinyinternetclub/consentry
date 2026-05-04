import { useState, useCallback, useEffect } from "react";
import { api } from "../lib/api";

export interface ExtensionEntry {
  id: string;
  displayName: string;
  description: string;
  tools: string[];
}

interface UseExtensionsResult {
  extensions: ExtensionEntry[];
  loading: boolean;
  error: string | null;
}

export function useExtensions(): UseExtensionsResult {
  const [extensions, setExtensions] = useState<ExtensionEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const raw = await api.get<ExtensionEntry[]>("/extensions");
      setExtensions(raw);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return { extensions, loading, error };
}
