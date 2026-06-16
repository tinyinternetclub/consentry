import { useEffect, useState, useCallback } from 'react';
import { api } from '../lib/api';
import type { Agent, Server, Policy, Session, Event, ConsentRequest } from '../types';

type PolicyDecisionDetails = {
  control:
    | "file_access"
    | "network_access"
    | "shell_access"
    | "scheduled_tasks"
    | "unclassified_actions"
    | "policy";
  reasonCode: string;
  reasonText: string;
};

const LIVE_REFRESH_INTERVAL_MS = 2000;

function useLiveRefresh(refresh: () => void, enabled = true) {
  useEffect(() => {
    if (!enabled) return;

    const tick = () => {
      if (document.visibilityState === 'visible') refresh();
    };

    const intervalId = window.setInterval(tick, LIVE_REFRESH_INTERVAL_MS);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') refresh();
    };

    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [enabled, refresh]);
}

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

  const fetchRequests = useCallback(async (showLoading = false) => {
    if (status !== 'pending') {
      setRequests([]);
      setLoading(false);
      return;
    }

    type RawRecord = Record<string, unknown>;

    if (showLoading) setLoading(true);

    await api.get<RawRecord[]>('/consent/pending')
      .then((data) => {
        const mapped = data.map((r): ConsentRequest => ({
          id: r.id as string,
          event_id: '',
          status: 'pending',
          code: 0,
          type: (r.risk_category as string) || 'unknown',
          reason: (r.human_summary as string) || (r.tool_name as string) || 'Consent required',
          details: {
            server_name: (r.server_name as string) || undefined,
            surface_kind: (r.surface_kind as string) || undefined,
            surface_label: (r.surface_label as string) || undefined,
            connector_name: (r.connector_name as string) || undefined,
            server_source: (r.server_source as string) || undefined,
            tool_name: (r.tool_name as string) || undefined,
            agent_name: (r.agent_name as string) || undefined,
            human_summary: (r.human_summary as string) || undefined,
            risk_category: (r.risk_category as string) || undefined,
            risk_level: (r.risk_level as string) || undefined,
            tool_description: (r.tool_description as string) || undefined,
            tool_gist: (r.tool_gist as string) || undefined,
            classified_by: (r.classified_by as string) || undefined,
            model_used: (r.model_used as string) || undefined,
            tool_domain: (r.tool_domain as string) || undefined,
            operation_type: (r.operation_type as string) || undefined,
            target_type: (r.target_type as string) || undefined,
            target_scope: (r.target_scope as string) || undefined,
            classification_confidence: (r.classification_confidence as string) || undefined,
            risk_subtype: (r.risk_subtype as string) || undefined,
            subtype_confidence: (r.subtype_confidence as string) || undefined,
            declared_intent: (r.declared_intent as string) || undefined,
            declared_intent_types: typeof r.declared_intent_types === 'string' ? (r.declared_intent_types as string) : undefined,
            intent_match: (r.intent_match as string) || undefined,
            intent_match_reason: (r.intent_match_reason as string) || undefined,
            intent_analysis_tier: (r.intent_analysis_tier as string) || undefined,
            policy_rules: Array.isArray(r.policy_rules) ? r.policy_rules : [],
            policy_rules_count: (r.policy_rules_count as number) || 0,
            policy_decision_details:
              (r.policy_decision_details as PolicyDecisionDetails | null) ?? undefined,
            execution_summary: (r.execution_summary as string) || undefined,
          },
          resolution_options: ['approve', 'deny'],
          resolved_at: r.resolved_at as string | null,
          expires_at: r.expires_at as string | null,
          created_at: r.created_at as string,
          policy_decision_details:
            (r.policy_decision_details as PolicyDecisionDetails | null) ?? undefined,
          // PendingConsents.tsx accesses req.event.tool_name via an `as unknown` cast
          ...({ event: { tool_name: r.tool_name } } as object),
        }));
        setRequests(mapped);
      })
      .catch(() => setRequests([]))
      .finally(() => setLoading(false));
  }, [status]);

  useEffect(() => {
    void fetchRequests(true);
  }, [fetchRequests]);

  useLiveRefresh(() => {
    void fetchRequests(false);
  }, status === 'pending');

  return { requests, loading, refetch: fetchRequests };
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
