import { createContext, useContext, useState, useEffect, useCallback, useMemo, type ReactNode } from 'react';
import { api } from '../lib/api';

export interface Agent {
  id: string;
  name: string;
  alias: string | null;
  last_seen: string | null;
  icon: string | null;
  group: string | null;
  integration_count: number;
}

interface AgentsContextValue {
  agents: Agent[];
  loading: boolean;
  refetch: () => Promise<void>;
  setAlias: (id: string, alias: string) => Promise<void>;
  setIcon: (id: string, dataUrl: string) => Promise<void>;
  removeIcon: (id: string) => Promise<void>;
  setGroup: (id: string, group: string | null) => Promise<void>;
  renameGroup: (oldName: string, newName: string) => Promise<void>;
  resolveAgentName: (raw: string | undefined | null) => string | undefined;
}

const AgentsContext = createContext<AgentsContextValue | null>(null);

export function AgentsProvider({ children }: { children: ReactNode }) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    setLoading(true);
    await api.get<Agent[]>('/agents')
      .then(setAgents)
      .catch(() => setAgents([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { void refetch(); }, [refetch]);

  const setAlias = useCallback(async (id: string, alias: string) => {
    await api.patch(`/agents/${encodeURIComponent(id)}/alias`, { alias });
    setAgents((prev) => prev.map((a) => a.id === id ? { ...a, alias: alias.trim() || null } : a));
  }, []);

  const setIcon = useCallback(async (id: string, dataUrl: string) => {
    await api.put(`/agents/${encodeURIComponent(id)}/icon`, { icon: dataUrl });
    setAgents((prev) => prev.map((a) => a.id === id ? { ...a, icon: dataUrl } : a));
  }, []);

  const removeIcon = useCallback(async (id: string) => {
    await api.del(`/agents/${encodeURIComponent(id)}/icon`);
    setAgents((prev) => prev.map((a) => a.id === id ? { ...a, icon: null } : a));
  }, []);

  const setGroup = useCallback(async (id: string, group: string | null) => {
    await api.patch(`/agents/${encodeURIComponent(id)}/group`, { group });
    setAgents((prev) => prev.map((a) => a.id === id ? { ...a, group: group?.trim() || null } : a));
  }, []);

  const renameGroup = useCallback(async (oldName: string, newName: string) => {
    await api.patch(`/groups/${encodeURIComponent(oldName)}`, { name: newName });
    setAgents((prev) => prev.map((a) => a.group === oldName ? { ...a, group: newName.trim() } : a));
  }, []);

  const displayNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of agents) {
      map.set(a.name, a.group?.trim() || (a.alias ?? a.name));
    }
    return map;
  }, [agents]);

  const resolveAgentName = useCallback((raw: string | undefined | null): string | undefined => {
    if (!raw) return undefined;
    return displayNameMap.get(raw) ?? raw;
  }, [displayNameMap]);

  const value = useMemo(() => ({ agents, loading, refetch, setAlias, setIcon, removeIcon, setGroup, renameGroup, resolveAgentName }), [
    agents, loading, refetch, setAlias, setIcon, removeIcon, setGroup, renameGroup, resolveAgentName,
  ]);

  return <AgentsContext.Provider value={value}>{children}</AgentsContext.Provider>;
}

export function useAgents() {
  const ctx = useContext(AgentsContext);
  if (!ctx) throw new Error('useAgents must be used within AgentsProvider');
  return ctx;
}
