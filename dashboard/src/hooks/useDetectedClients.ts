import { useState, useCallback, useEffect } from "react";
import { api } from "../lib/api";

interface DetectedClients {
  claudeDesktop: boolean;
  claudeCode: boolean;
  openClaw: boolean;
  picoClaw: boolean;
  zeroClaw: boolean;
}

interface UseDetectedClientsResult {
  detected: DetectedClients;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

export function useDetectedClients(): UseDetectedClientsResult {
  const [detected, setDetected] = useState<DetectedClients>({
    claudeDesktop: false,
    claudeCode: false,
    openClaw: false,
    picoClaw: false,
    zeroClaw: false,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const raw = await api.get<DetectedClients>("/clients/detected");
      setDetected(raw);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return { detected, loading, error, reload: load };
}