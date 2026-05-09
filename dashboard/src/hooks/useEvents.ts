import { useCallback, useEffect, useState } from "react";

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

export type Resolution = "allow_once" | "allow_session" | "deny" | "pending" | "expired";

export interface ApiEvent {
  id: string;
  session_id: string;
  agent_id: string;
  agent_name: string;
  trigger_source: string;
  server_id: string;
  server_name?: string | null;
  connector_name?: string | null;
  tool_name: string;
  risk_category: string;
  risk_level: "low" | "medium" | "high" | "critical";
  policy_rule_triggered: string;
  consent_id: string | null;
  decision: string;
  timestamp: string;
  human_summary: string | null;
  tool_args_json?: string | null;
  declared_intent?: string | null;
  declared_intent_types?: string | null;
  intent_match?: string | null;
  intent_match_reason?: string | null;
  intent_analysis_tier?: string | null;
  resolution: Resolution;
}

export interface DailyBucket {
  date: string;       // "Apr 26"
  allowed: number;
  blocked: number;
  consented: number;
}

function formatDay(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function bucketByDay(events: ApiEvent[]): DailyBucket[] {
  const map = new Map<string, DailyBucket>();

  for (const e of events) {
    const day = formatDay(e.timestamp);
    if (!map.has(day)) map.set(day, { date: day, allowed: 0, blocked: 0, consented: 0 });
    const bucket = map.get(day)!;
    if (e.resolution === "deny") bucket.blocked++;
    else if (e.resolution === "allow_once" || e.resolution === "allow_session") {
      // consent-gated approvals go to consented; direct allows go to allowed
      if (e.consent_id) bucket.consented++;
      else bucket.allowed++;
    } else if (e.resolution === "pending") {
      bucket.consented++; // pending counts as in-flight consent
    } else {
      bucket.allowed++;
    }
  }

  // Return chronological order (events arrive DESC, so reverse)
  return Array.from(map.values()).reverse();
}

interface UseEventsResult {
  data: DailyBucket[];
  loading: boolean;
  error: string | null;
}

interface UseAllEventsResult {
  events: ApiEvent[];
  loading: boolean;
  error: string | null;
}

export function useAllEvents(params?: { dateFrom?: string; dateTo?: string }): UseAllEventsResult {
  const [events, setEvents] = useState<ApiEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchEvents = useCallback((showLoading = false) => {
    const url = new URL("/api/events", window.location.origin);
    if (params?.dateFrom) url.searchParams.set("date_from", params.dateFrom);
    if (params?.dateTo) url.searchParams.set("date_to", params.dateTo);
    const currentUrl = url.toString();

    if (showLoading) setLoading(true);
    setError(null);

    fetch(currentUrl)
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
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
  }, [params?.dateFrom, params?.dateTo]);

  useEffect(() => {
    fetchEvents(true);
  }, [fetchEvents]);

  useLiveRefresh(() => fetchEvents(false));

  return { events, loading, error };
}

export function useEvents(params?: { dateFrom?: string; dateTo?: string }): UseEventsResult {
  const [data, setData] = useState<DailyBucket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchEventBuckets = useCallback((showLoading = false) => {
    const url = new URL("/api/events", window.location.origin);
    if (params?.dateFrom) url.searchParams.set("date_from", params.dateFrom);
    if (params?.dateTo) url.searchParams.set("date_to", params.dateTo);

    if (showLoading) setLoading(true);
    setError(null);

    fetch(url.toString())
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
        return r.json() as Promise<ApiEvent[]>;
      })
      .then((events) => {
        setData(bucketByDay(events));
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
