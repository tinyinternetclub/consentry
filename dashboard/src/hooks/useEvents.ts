import { useCallback, useEffect, useState } from "react";
import type { ActivityFilters } from "./useActivityFilters";

const LIVE_REFRESH_INTERVAL_MS = 2000;

function useLiveRefresh(refresh: () => void) {
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") refresh();
    };

    const intervalId = window.setInterval(tick, LIVE_REFRESH_INTERVAL_MS);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") refresh();
    };

    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refresh]);
}

export type Resolution = "allow_once" | "allow_session" | "deny" | "blocked" | "pending" | "expired";

export interface ApiEvent {
  id: string;
  session_id: string;
  agent_id: string;
  agent_name: string;
  trigger_source: string;
  server_id: string;
  surface_kind?: string | null;
  surface_label?: string | null;
  server_name?: string | null;
  connector_name?: string | null;
  tool_name: string;
  tool_description?: string | null;
  tool_gist?: string | null;
  classified_by?: string | null;
  model_used?: string | null;
  risk_category: string;
  risk_level: "low" | "medium" | "high";
  tool_domain?: string | null;
  operation_type?: string | null;
  target_type?: string | null;
  target_scope?: string | null;
  classification_confidence?: string | null;
  risk_subtype?: string | null;
  subtype_confidence?: string | null;
  policy_rule_triggered: string;
  consent_id: string | null;
  decision: string;
  timestamp: string;
  human_summary: string | null;
  tool_args_json?: string | null;
  consent_resolved_at?: string | null;
  consent_expires_at?: string | null;
  declared_intent?: string | null;
  declared_intent_types?: string | null;
  intent_match?: string | null;
  intent_match_reason?: string | null;
  intent_analysis_tier?: string | null;
  policy_decision_details?: {
    control:
      | "file_access"
      | "network_access"
      | "shell_access"
      | "scheduled_tasks"
      | "unclassified_actions"
      | "policy";
    reasonCode: string;
    reasonText: string;
  } | null;
  resolution: Resolution;
}

export interface DailyBucket {
  date: string;       // "Apr 26"
  allowed: number;
  blocked: number;
  approvalFlow: number;
  expired: number;
}

interface EventSummaryRow {
  date: string; // "2026-05-14"
  allowed: number;
  blocked: number;
  approvalFlow: number;
  expired: number;
}

function formatDay(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

interface UseEventsResult {
  data: DailyBucket[];
  loading: boolean;
  error: string | null;
}

interface UseAllEventsResult {
  events: ApiEvent[];
  total: number;
  loading: boolean;
  error: string | null;
  refetch: (showLoading?: boolean) => void;
}

export interface EventsMetadata {
  agents: string[];
  servers: string[];
  categories: string[];
}

interface UseEventMetadataResult {
  metadata: EventsMetadata;
  loading: boolean;
  error: string | null;
}

export interface EventQueryParams {
  dateFrom?: string;
  dateTo?: string;
  agent?: string[] | null;
  category?: string[] | null;
  level?: string[] | null;
  resolution?: string[] | null;
  server?: string[] | null;
  search?: string;
  sortBy?: ActivityFilters["sortBy"];
  sortDir?: ActivityFilters["sortDir"];
  page?: number;
  perPage?: number;
}

function buildEventsUrl(params?: EventQueryParams) {
  const url = new URL("/api/events", window.location.origin);
  if (params?.dateFrom) url.searchParams.set("date_from", params.dateFrom);
  if (params?.dateTo) url.searchParams.set("date_to", params.dateTo);
  if (params?.agent?.length) url.searchParams.set("agent_name", params.agent.join(","));
  if (params?.category?.length) url.searchParams.set("risk_category", params.category.join(","));
  if (params?.level?.length) url.searchParams.set("risk_level", params.level.map((value) => value.toLowerCase()).join(","));
  if (params?.resolution?.length) url.searchParams.set("resolution", params.resolution.join(","));
  if (params?.server?.length) url.searchParams.set("server_name", params.server.join(","));
  if (params?.search?.trim()) url.searchParams.set("search", params.search.trim());
  if (params?.sortBy) url.searchParams.set("sort_by", params.sortBy);
  if (params?.sortDir) url.searchParams.set("sort_dir", params.sortDir);
  if (params?.page) url.searchParams.set("page", String(params.page));
  if (params?.perPage) url.searchParams.set("limit", String(params.perPage));
  return url;
}

export function useAllEvents(params?: EventQueryParams): UseAllEventsResult {
  const [events, setEvents] = useState<ApiEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchEvents = useCallback((showLoading = false) => {
    const currentUrl = buildEventsUrl(params).toString();

    if (showLoading) setLoading(true);
    setError(null);

    fetch(currentUrl)
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
        setTotal(Number(r.headers.get("X-Total-Count") ?? "0"));
        return r.json() as Promise<ApiEvent[]>;
      })
      .then((data) => {
        setEvents(data);
        setLoading(false);
      })
      .catch((err: Error) => {
        setError(err.message);
        setLoading(false);
      });
  }, [
    params?.agent,
    params?.category,
    params?.dateFrom,
    params?.dateTo,
    params?.level,
    params?.page,
    params?.perPage,
    params?.resolution,
    params?.search,
    params?.server,
    params?.sortBy,
    params?.sortDir,
  ]);

  useEffect(() => {
    fetchEvents(true);
  }, [fetchEvents]);

  useLiveRefresh(() => fetchEvents(false));

  return { events, total, loading, error, refetch: fetchEvents };
}

export function useEvents(params?: { dateFrom?: string; dateTo?: string }): UseEventsResult {
  const [data, setData] = useState<DailyBucket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchEventBuckets = useCallback((showLoading = false) => {
    const url = new URL("/api/events/summary", window.location.origin);
    if (params?.dateFrom) url.searchParams.set("date_from", params.dateFrom);
    if (params?.dateTo) url.searchParams.set("date_to", params.dateTo);

    if (showLoading) setLoading(true);
    setError(null);

    fetch(url.toString())
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
        return r.json() as Promise<EventSummaryRow[]>;
      })
      .then((rows) => {
        setData(rows.map((row) => ({
          ...row,
          date: formatDay(`${row.date}T00:00:00`),
        })));
        setLoading(false);
      })
      .catch((err: Error) => {
        setError(err.message);
        setLoading(false);
      });
  }, [params?.dateFrom, params?.dateTo]);

  useEffect(() => {
    fetchEventBuckets(true);
  }, [fetchEventBuckets]);

  useLiveRefresh(() => fetchEventBuckets(false));

  return { data, loading, error };
}

export function useActivityEvents(filters: ActivityFilters): UseAllEventsResult {
  return useAllEvents({
    search: filters.search,
    level: filters.level,
    agent: filters.agent,
    server: filters.server,
    category: filters.category,
    resolution: filters.resolution,
    dateFrom: filters.dateFrom || undefined,
    dateTo: filters.dateTo || undefined,
    sortBy: filters.sortBy,
    sortDir: filters.sortDir,
    page: filters.page,
    perPage: filters.perPage,
  });
}

const EMPTY_METADATA: EventsMetadata = {
  agents: [],
  servers: [],
  categories: [],
};

export function useEventMetadata(): UseEventMetadataResult {
  const [metadata, setMetadata] = useState<EventsMetadata>(EMPTY_METADATA);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMetadata = useCallback((showLoading = false) => {
    if (showLoading) setLoading(true);
    setError(null);

    fetch(new URL("/api/events/meta", window.location.origin).toString())
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
        return r.json() as Promise<EventsMetadata>;
      })
      .then((data) => {
        setMetadata(data);
        setLoading(false);
      })
      .catch((err: Error) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchMetadata(true);
  }, [fetchMetadata]);

  useLiveRefresh(() => fetchMetadata(false));

  return { metadata, loading, error };
}
