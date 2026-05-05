import { useEffect, useState, useCallback } from 'react';
import { api } from '../lib/api';
import type { Agent, Server, Policy, Session, Event, ConsentRequest } from '../types';

export function useAgents() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<Agent[]>('/agents')
      .then((data) => setAgents(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return { agents, loading };
}

export function useServers() {
  const [servers, setServers] = useState<Server[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<Server[]>('/servers')
      .then((data) => setServers(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return { servers, loading };
}

export function usePolicy() {
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<Policy>('/policy')
      .then((data) => setPolicy(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return { policy, loading };
}

export function useSessions() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<Session[]>('/sessions')
      .then((data) => setSessions(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return { sessions, loading };
}

export interface EventFilters {
  agent_id?: string;
  risk_category?: string;
  risk_level?: string;
  trigger_source?: string;
  resolution?: string;
  date_from?: string;
  date_to?: string;
}

export function useEvents(filters?: EventFilters) {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    const params: Record<string, string> = {};
    if (filters?.agent_id)       params.agent_id = filters.agent_id;
    if (filters?.risk_category)  params.risk_category = filters.risk_category;
    if (filters?.risk_level)     params.risk_level = filters.risk_level;
    if (filters?.trigger_source) params.trigger_source = filters.trigger_source;
    if (filters?.resolution)     params.resolution = filters.resolution;
    if (filters?.date_from)      params.date_from = filters.date_from;
    if (filters?.date_to)        params.date_to = filters.date_to;

    await api.get<Event[]>('/events', params)
      .then((data) => setEvents(data))
      .catch(() => setEvents([]));

    setLoading(false);
  }, [
    filters?.agent_id, filters?.risk_category, filters?.risk_level,
    filters?.trigger_source, filters?.resolution, filters?.date_from, filters?.date_to,
  ]);

  useEffect(() => { fetchEvents(); }, [fetchEvents]);

  return { events, loading, refetch: fetchEvents };
}

export function useConsentRequests(status?: string) {
  const [requests, setRequests] = useState<ConsentRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (status !== 'pending') {
      setLoading(false);
      return;
    }

    type RawRecord = Record<string, unknown>;

    api.get<RawRecord[]>('/consent/pending')
      .then((data) => {
        const mapped = data.map((r): ConsentRequest => ({
          id: r.id as string,
          event_id: '',
          status: ((r.status as string) || 'pending') as ConsentRequest['status'],
          code: 0,
          type: (r.risk_category as string) || 'unknown',
          reason: (r.human_summary as string) || (r.tool_name as string) || 'Consent required',
          details: {
            tool_name: (r.tool_name as string) || '',
            server_name: (r.server_name as string) || '',
            risk_subtype: (r.risk_subtype as string) || '',
            subtype_confidence: (r.subtype_confidence as string) || '',
            agent_name: (r.agent_name as string) || '',
            declared_intent: (r.declared_intent as string) || '',
            intent_match: (r.intent_match as string) || '',
            intent_match_reason: (r.intent_match_reason as string) || '',
            intent_analysis_tier: (r.intent_analysis_tier as string) || '',
          },
          risk_context: {
            scope: (r.risk_category as string) || '',
            severity: (r.risk_level as string) || '',
            description: (r.human_summary as string) || '',
            impact_if_allowed: '',
          },
          resolution_options: ['approve', 'deny'],
          resolved_at: r.resolved_at as string | null,
          created_at: r.created_at as string,
          // PendingConsents.tsx accesses req.event.tool_name via an `as unknown` cast
          ...({ event: { tool_name: r.tool_name } } as object),
        }));
        setRequests(mapped);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [status]);

  return { requests, loading };
}

export function useStats() {
  return {
    stats: { eventsToday: 0, pendingConsents: 0, activeSessions: 0, blockedActions: 0 },
    loading: false,
  };
}

export function useSettings() {
  return { settings: {} as Record<string, unknown>, loading: false };
}
