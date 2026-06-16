import {
  useState,
  useRef,
  useLayoutEffect,
  useCallback,
  useMemo,
  useEffect,
} from "react";
import { Activity, ClipboardList, Server } from "lucide-react";
import {
  DASHBOARD_HANDOFF_EVENT,
  DASHBOARD_HANDOFF_FLAG,
  DASHBOARD_HANDOFF_TAB_KEY,
} from "../../App";
import StatsCard from "../../components/ui/StatsCard";
import Button from "../../components/ui/Button";
import Divider from "../../components/ui/Divider";
import EmptyState from "../../components/ui/EmptyState";
import AppHeader from "../../components/layout/AppHeader";
import SectionHeader from "../../components/ui/SectionHeader";
import EventTable, {
  EventRow,
  RESOLUTION_OPTIONS,
  RISK_LEVEL_LABELS,
} from "../../components/ui/EventTable";
import ConsentTable, { ConsentRow } from "./ConsentTable";
import ConsentDetailPanel from "./ConsentDetailPanel";
import EventDetailPanel from "./EventDetailPanel";
import ThreeColumnBar from "../../components/ui/ThreeColumnBar";
import PageShell from "../../components/layout/PageShell";
import ServersTab, {
  ServerDetailPanel,
  ConnectorDetailPanel,
  type ServerEntry,
  type ConnectorEntry,
  type ServersTabHandle,
} from "./ServersTab";
import { api } from "../../lib/api";
import ActivityChart from "./ActivityChart";
import SettingsScreen from "./SettingsScreen";
import PolicyTab from "./PolicyTab";
import AgentsTab from "./AgentsTab";
import { useAgents } from "../../hooks/useAgents";
import {
  useActivityEvents,
  useAllEvents,
  useEventMetadata,
  type ApiEvent,
} from "../../hooks/useEvents";
import { useConsentRequests } from "../../hooks/useDashboardApi";
import { useActivityFilters } from "../../hooks/useActivityFilters";
import type { ConsentRequest } from "../../types";
import { formatLabel, formatServerName } from "../../lib/utils";
const TABS = ["Overview", "Activity", "Servers", "Policy", "Agents"];
const DASHBOARD_HANDOFF_IN_MS = 820;
const DASHBOARD_PERSISTED_TAB_KEY = "consentry_dashboard_active_tab";

function getInitialDashboardTab() {
  const hasActiveHandoff =
    sessionStorage.getItem(DASHBOARD_HANDOFF_FLAG) === "true";
  const handoffTab = hasActiveHandoff
    ? sessionStorage.getItem(DASHBOARD_HANDOFF_TAB_KEY)
    : null;
  const persistedTab = sessionStorage.getItem(DASHBOARD_PERSISTED_TAB_KEY);
  const candidateTabs = [handoffTab, persistedTab];

  for (const candidate of candidateTabs) {
    const parsed = candidate === null ? Number.NaN : Number(candidate);
    if (Number.isInteger(parsed) && parsed >= 0 && parsed < TABS.length) {
      return parsed;
    }
  }

  return 0;
}

function formatUtcSqlDateTime(date: Date) {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

function apiEventToRow(e: ApiEvent): EventRow {
  const policyDecision = derivePolicyDecision(e);
  const outcome = deriveOutcome(e);
  return {
    id: e.id,
    timestamp: e.timestamp,
    timestampValue: e.timestamp,
    agent: e.agent_name || "Unknown",
    agentContext: e.trigger_source ? formatLabel(e.trigger_source) : undefined,
    server: e.server_name
      ? formatServerName(e.server_name)
      : e.surface_label
        ? formatServerName(e.surface_label)
        : e.server_id || undefined,
    connector:
      e.surface_kind === "remote_connector"
        ? e.server_name
          ? formatServerName(e.server_name)
          : e.connector_name
            ? formatServerName(e.connector_name)
            : e.surface_label
              ? formatServerName(e.surface_label)
              : undefined
        : e.connector_name
          ? formatServerName(e.connector_name)
          : e.server_name
            ? formatServerName(e.server_name)
            : e.surface_label
              ? formatServerName(e.surface_label)
              : undefined,
    tool: e.tool_name,
    risk: (e.risk_level ?? "low") as EventRow["risk"],
    category: e.risk_category || undefined,
    description: e.tool_description || undefined,
    gist: e.tool_gist || undefined,
    classifiedBy: e.classified_by || undefined,
    modelUsed: e.model_used || undefined,
    toolDomain: e.tool_domain ?? undefined,
    operationType: e.operation_type ?? undefined,
    targetType: e.target_type ?? undefined,
    targetScope: e.target_scope ?? undefined,
    classificationConfidence: e.classification_confidence ?? undefined,
    summary: e.human_summary || undefined,
    executionSummary: e.tool_args_json ?? undefined,
    riskSubtype: e.risk_subtype ?? undefined,
    subtypeConfidence: e.subtype_confidence ?? undefined,
    policyRuleTriggered: e.policy_rule_triggered ?? undefined,
    policyDecisionDetails: e.policy_decision_details ?? undefined,
    consentId: e.consent_id,
    resolvedAt: e.consent_resolved_at ?? undefined,
    expiresAt: e.consent_expires_at ?? undefined,
    status: e.decision ?? undefined,
    resolution: e.resolution ?? undefined,
    policyDecision,
    outcome,
    declaredIntent: e.declared_intent ?? undefined,
    declaredIntentTypes: parseDeclaredIntentTypes(e.declared_intent_types),
    intentMatch: e.intent_match ?? undefined,
    intentMatchReason: e.intent_match_reason ?? undefined,
    intentAnalysisTier: e.intent_analysis_tier ?? undefined,
  };
}

function derivePolicyDecision(e: ApiEvent): string | undefined {
  const status = (e.decision ?? "").toLowerCase();
  if (status === "allow" || status === "allowed") return "allowed";
  if (status === "blocked" || status === "block") return "blocked";
  if (
    status === "require_consent" ||
    status === "requires_consent" ||
    status === "pending" ||
    status === "allowed_once" ||
    status === "allowed_session"
  ) {
    return "require_consent";
  }
  return e.decision ?? undefined;
}

function deriveOutcome(e: ApiEvent): string | null {
  const policyDecision = derivePolicyDecision(e);
  if (policyDecision === "allowed") return "allowed";
  if (policyDecision === "blocked") return "blocked";
  if (policyDecision !== "require_consent") return null;

  const resolution = (e.resolution ?? "pending").toLowerCase();
  if (resolution === "allow_once") return "approved";
  if (resolution === "allow_session") return "approved_session";
  if (resolution === "deny") return "denied";
  if (resolution === "expired") return "expired";
  return "pending";
}

function parseDeclaredIntentTypes(raw: unknown): string[] | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return undefined;
    const values = parsed.filter(
      (value): value is string =>
        typeof value === "string" && value.trim().length > 0,
    );
    return values.length > 0 ? values : undefined;
  } catch {
    return undefined;
  }
}

function consentRequestToRow(req: ConsentRequest): ConsentRow {
  const details = req.details as Record<string, unknown>;
  const event = (req as unknown as { event?: { tool_name?: string } }).event;
  return {
    id: req.id,
    timestamp: req.created_at,
    timestampValue: req.created_at,
    server:
      typeof details.server_name === "string" && details.server_name
        ? formatServerName(details.server_name)
        : typeof details.surface_label === "string"
          ? formatServerName(details.surface_label)
          : undefined,
    connector:
      typeof details.server_name === "string" && details.server_name
        ? formatServerName(details.server_name)
        : typeof details.connector_name === "string" && details.connector_name
          ? formatServerName(details.connector_name)
          : typeof details.surface_label === "string"
            ? formatServerName(details.surface_label)
            : undefined,
    serverSource: (details.server_source as string) || undefined,
    tool: (details.tool_name as string) || event?.tool_name || "unknown.tool",
    risk: (
      (details.risk_level as string) || "medium"
    ).toLowerCase() as ConsentRow["risk"],
    status: req.status,
    reason: req.reason,
    summary: (details.human_summary as string) || req.reason,
    riskCategory: (details.risk_category as string) || undefined,
    description: (details.tool_description as string) || undefined,
    gist: (details.tool_gist as string) || undefined,
    classifiedBy: (details.classified_by as string) || undefined,
    modelUsed: (details.model_used as string) || undefined,
    toolDomain: (details.tool_domain as string) || undefined,
    operationType: (details.operation_type as string) || undefined,
    targetType: (details.target_type as string) || undefined,
    targetScope: (details.target_scope as string) || undefined,
    classificationConfidence:
      (details.classification_confidence as string) || undefined,
    riskSubtype: (details.risk_subtype as string) || undefined,
    subtypeConfidence: (details.subtype_confidence as string) || undefined,
    policyRuleTriggered:
      Array.isArray(details.policy_rules) && details.policy_rules.length === 1
        ? (details.policy_rules[0] as { rule?: string }).rule || undefined
        : undefined,
    policyDecisionDetails:
      (details.policy_decision_details as ConsentRow["policyDecisionDetails"]) ||
      (Array.isArray(details.policy_rules) && details.policy_rules.length === 1
        ? ((
            details.policy_rules[0] as {
              decisionDetails?: ConsentRow["policyDecisionDetails"];
            }
          ).decisionDetails ?? undefined)
        : undefined),
    agent: (details.agent_name as string) || undefined,
    declaredIntent: (details.declared_intent as string) || undefined,
    declaredIntentTypes: parseDeclaredIntentTypes(
      details.declared_intent_types,
    ),
    intentMatch: (details.intent_match as string) || undefined,
    intentMatchReason: (details.intent_match_reason as string) || undefined,
    intentAnalysisTier: (details.intent_analysis_tier as string) || undefined,
    executionSummary: (details.execution_summary as string) || undefined,
    policyRules: Array.isArray(details.policy_rules)
      ? (details.policy_rules as {
          rule: string;
          riskCategory: string;
          riskLevel: string;
          reason: string;
        }[])
      : [],
    policyRulesCount: (details.policy_rules_count as number) || 0,
    resolvedAt: req.resolved_at ?? undefined,
    expiresAt: req.expires_at ?? undefined,
  };
}

interface TabIndicatorState {
  left: number;
  width: number;
}

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState(() => getInitialDashboardTab());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [handoffEntering, setHandoffEntering] = useState(
    () => sessionStorage.getItem(DASHBOARD_HANDOFF_FLAG) === "true",
  );

  // Live activity data
  const todayMidnight = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return formatUtcSqlDateTime(d);
  }, []);
  const fortyEightHoursAgo = useMemo(() => {
    const d = new Date(Date.now() - 48 * 60 * 60 * 1000);
    return formatUtcSqlDateTime(d);
  }, []);
  const { resolveAgentName } = useAgents();

  const { events: todaysEvents, refetch: refetchTodaysEvents } = useAllEvents({
    dateFrom: todayMidnight,
  });
  const { events: recentEvents, refetch: refetchRecentEvents } = useAllEvents({
    dateFrom: fortyEightHoursAgo,
  });
  const {
    requests: pendingRequests,
    loading: pendingLoading,
    refetch: refetchPendingRequests,
  } = useConsentRequests("pending");
  const toolCallsToday = useMemo(() => todaysEvents.length, [todaysEvents]);
  const blockedToday = useMemo(
    () => todaysEvents.filter((e) => e.decision === "blocked").length,
    [todaysEvents],
  );

  const resolveRow = useCallback(
    (row: EventRow): EventRow => ({
      ...row,
      agent: resolveAgentName(row.agent) ?? row.agent,
    }),
    [resolveAgentName],
  );

  const recentRows = useMemo(
    () => recentEvents.map(apiEventToRow).map(resolveRow),
    [recentEvents, resolveRow],
  );
  const elevatedRows = useMemo(
    () =>
      recentEvents
        .filter((e) => e.risk_level === "high")
        .map(apiEventToRow)
        .map(resolveRow),
    [recentEvents, resolveRow],
  );
  const pendingRows = useMemo(
    () =>
      pendingRequests.map((r) => {
        const row = consentRequestToRow(r);
        return {
          ...row,
          agent: row.agent
            ? (resolveAgentName(row.agent) ?? row.agent)
            : row.agent,
        };
      }),
    [pendingRequests, resolveAgentName],
  );
  const isFirstRunEmpty =
    !pendingLoading && pendingRows.length === 0 && recentRows.length === 0;
  const {
    filters: activityFilters,
    updateFilters: updateActivityFilters,
    clearFilters: clearActivityFilters,
  } = useActivityFilters();
  const { metadata: eventMetadata } = useEventMetadata();
  const agentFilterMap = useMemo(() => {
    const map = new Map<string, string[]>();

    for (const rawAgentName of eventMetadata.agents) {
      const displayName = resolveAgentName(rawAgentName) ?? rawAgentName;
      const existing = map.get(displayName);
      if (existing) {
        if (!existing.includes(rawAgentName)) existing.push(rawAgentName);
      } else {
        map.set(displayName, [rawAgentName]);
      }
    }

    return map;
  }, [eventMetadata.agents, resolveAgentName]);
  const displayAgentFilters = useMemo(() => {
    const seen = new Set<string>();
    return activityFilters.agent
      .filter((value) => {
        const displayValue = resolveAgentName(value) ?? value;
        if (seen.has(displayValue)) return false;
        seen.add(displayValue);
        return true;
      })
      .map((value) => resolveAgentName(value) ?? value);
  }, [activityFilters.agent, resolveAgentName]);
  const expandedAgentFilters = useMemo(() => {
    const expanded = new Set<string>();

    for (const value of activityFilters.agent) {
      const displayValue = resolveAgentName(value) ?? value;
      const rawValues = agentFilterMap.get(displayValue) ?? [value];
      rawValues.forEach((rawValue) => expanded.add(rawValue));
    }

    return [...expanded];
  }, [activityFilters.agent, agentFilterMap, resolveAgentName]);
  const {
    events: filteredActivityEvents,
    total: filteredActivityTotal,
    loading: filteredActivityLoading,
    refetch: refetchFilteredActivityEvents,
  } = useActivityEvents({
    ...activityFilters,
    agent: expandedAgentFilters,
  });
  const filterOptions = useMemo(
    () => ({
      Agent: [...agentFilterMap.keys()],
      Server: eventMetadata.servers,
      Categories: eventMetadata.categories,
      Level: [...RISK_LEVEL_LABELS],
      Resolution: RESOLUTION_OPTIONS.map((option) => option.value),
    }),
    [agentFilterMap, eventMetadata],
  );
  const eventTableFilters = useMemo(
    () => ({
      ...activityFilters,
      agent: displayAgentFilters,
    }),
    [activityFilters, displayAgentFilters],
  );
  const filteredActivityRows = useMemo(
    () => filteredActivityEvents.map(apiEventToRow).map(resolveRow),
    [filteredActivityEvents, resolveRow],
  );
  const [detailRow, setDetailRow] = useState<ConsentRow | null>(null);
  const [selectedEventRow, setSelectedEventRow] = useState<EventRow | null>(
    null,
  );
  const [selectedServer, setSelectedServer] = useState<ServerEntry | null>(
    null,
  );
  const [selectedConnector, setSelectedConnector] =
    useState<ConnectorEntry | null>(null);
  const serversTabRef = useRef<ServersTabHandle>(null);
  const [serverAgents, setServerAgents] = useState<Record<string, string[]>>(
    {},
  );
  const [agentIconMap, setAgentIconMap] = useState<
    Record<string, string | null>
  >({});
  useEffect(() => {
    api
      .get<Record<string, string[]>>("/servers/agents")
      .then(setServerAgents)
      .catch(() => setServerAgents({}));
    api
      .get<Array<{ name: string; alias: string | null; icon: string | null }>>(
        "/agents",
      )
      .then((agents) => {
        const map: Record<string, string | null> = {};
        for (const a of agents) {
          map[a.name] = a.icon;
          if (a.alias) map[a.alias] = a.icon;
        }
        setAgentIconMap(map);
      })
      .catch(() => {});
  }, []);
  const handleWrap = useCallback(async (name: string) => {
    await api.post<{ protected: boolean; restartRequired: boolean }>(
      `/servers/${name}/wrap`,
    );
    await serversTabRef.current?.reload();
  }, []);
  const handlePendingResolved = useCallback(
    async (resolvedIds: string[]) => {
      if (detailRow?.id && resolvedIds.includes(detailRow.id)) {
        setDetailRow(null);
      }
      await refetchPendingRequests(false);
      refetchTodaysEvents(false);
      refetchRecentEvents(false);
      refetchFilteredActivityEvents(false);
    },
    [
      detailRow?.id,
      refetchFilteredActivityEvents,
      refetchPendingRequests,
      refetchRecentEvents,
      refetchTodaysEvents,
    ],
  );
  const [prevTab, setPrevTab] = useState(0);
  const [animating, setAnimating] = useState(false);
  const [indicator, setIndicator] = useState<TabIndicatorState>({
    left: 0,
    width: 0,
  });
  const navRef = useRef<HTMLDivElement>(null);
  const tabScrollRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [canScrollTabsRight, setCanScrollTabsRight] = useState(false);
  const updateIndicator = useCallback(() => {
    const btn = tabRefs.current[activeTab];
    const nav = navRef.current;
    if (!btn || !nav) return;

    const navLeft = nav.getBoundingClientRect().left;
    const btnRect = btn.getBoundingClientRect();
    setIndicator({
      left: btnRect.left - navLeft + nav.scrollLeft,
      width: btnRect.width,
    });
  }, [activeTab]);

  // Re-measure when the active tab changes and whenever layout shifts.
  useLayoutEffect(() => {
    updateIndicator();
  }, [updateIndicator]);

  useEffect(() => {
    const nav = navRef.current;
    const btn = tabRefs.current[activeTab];
    if (!nav || !btn) return;

    const handleResize = () => updateIndicator();
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(nav);
    resizeObserver.observe(btn);
    window.addEventListener("resize", handleResize);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", handleResize);
    };
  }, [activeTab, updateIndicator]);
  useEffect(() => {
    const node = tabScrollRef.current;
    if (!node) return;

    const updateScrollState = () => {
      setCanScrollTabsRight(
        node.scrollLeft + node.clientWidth < node.scrollWidth - 1,
      );
    };

    updateScrollState();
    const resizeObserver = new ResizeObserver(updateScrollState);
    resizeObserver.observe(node);
    node.addEventListener("scroll", updateScrollState);

    return () => {
      resizeObserver.disconnect();
      node.removeEventListener("scroll", updateScrollState);
    };
  }, []);
  useEffect(() => {
    if (!handoffEntering) return;

    const timer = window.setTimeout(() => {
      sessionStorage.removeItem(DASHBOARD_HANDOFF_FLAG);
      sessionStorage.removeItem(DASHBOARD_HANDOFF_TAB_KEY);
      window.dispatchEvent(new Event(DASHBOARD_HANDOFF_EVENT));
      setHandoffEntering(false);
    }, DASHBOARD_HANDOFF_IN_MS);

    return () => window.clearTimeout(timer);
  }, [handoffEntering]);
  useEffect(() => {
    sessionStorage.setItem(DASHBOARD_PERSISTED_TAB_KEY, String(activeTab));
  }, [activeTab]);
  const handleTabChange = (i: number) => {
    if (i === activeTab || animating) return;
    setPrevTab(activeTab);
    setActiveTab(i);
    setAnimating(true);
    setTimeout(() => setAnimating(false), 220);
  };
  const tabContent = [
    // Home
    <div key="home" className="space-y-10">
      <section>
        <ThreeColumnBar
          outerPadding="py-0"
          columnPadding="py-0"
          columns={[
            {
              content: (
                <StatsCard
                  icon={ClipboardList}
                  label="Pending approvals"
                  value={pendingRows.length}
                  valueColor="amber"
                />
              ),
            },
            {
              content: (
                <StatsCard
                  icon={Activity}
                  label="Tool calls today"
                  value={toolCallsToday}
                />
              ),
            },
            {
              content: (
                <StatsCard
                  icon={Server}
                  label="Blocked today"
                  value={blockedToday}
                />
              ),
            },
          ]}
        />
      </section>
      <section className="font-normal">
        <Divider className="mb-8 md:mb-10" />
        <SectionHeader
          title="Pending approvals"
          description="Actions waiting for your review."
          ruled={false}
        />
        {pendingLoading ? (
          <div className="rounded-[4px] border border-neutral-200 dark:border-neutral-800 flex items-center justify-center py-10">
            <span className="text-[13px] text-neutral-500 dark:text-neutral-400">
              Loading pending approvals…
            </span>
          </div>
        ) : pendingRows.length === 0 ? (
          <EmptyState
            size="lg"
            title={
              isFirstRunEmpty ? "No approvals yet" : "No pending approvals"
            }
            description={
              isFirstRunEmpty
                ? "Approvals will appear here after you use a protected server or connector for the first time."
                : "Nothing is waiting for your review right now."
            }
            action={
              isFirstRunEmpty ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleTabChange(2)}
                >
                  Go to Servers
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ConsentTable
            rows={pendingRows}
            onRowClick={setDetailRow}
            onResolved={handlePendingResolved}
          />
        )}
      </section>
      <section>
        <Divider className="mb-8 md:mb-10" />
        <SectionHeader
          title="Recent calls"
          description="Recent tool activity from the past 48 hours."
          ruled={false}
        />
        {recentRows.length === 0 ? (
          <EmptyState
            size="lg"
            title={isFirstRunEmpty ? "No activity yet" : "No recent calls"}
            description={
              isFirstRunEmpty
                ? "Once Consentry sees tool calls from a server or connector, recent activity will show up here."
                : "Tool activity from the last 48 hours will appear here."
            }
            action={
              isFirstRunEmpty ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleTabChange(2)}
                >
                  Explore Servers
                </Button>
              ) : undefined
            }
          />
        ) : (
          <EventTable
            rows={recentRows}
            onRowClick={setSelectedEventRow}
            showFooter
            paginate
            agentIcons={agentIconMap}
            footerRight={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleTabChange(1)}
              >
                View all
              </Button>
            }
          />
        )}
      </section>
    </div>,
    // Activity
    <div key="activity" className="space-y-14">
      <section>
        <SectionHeader
          title="Overview"
          description="How reviewed tool calls resolved over the selected time window, including direct policy outcomes and approval-request outcomes."
          ruled={false}
        />
        <ActivityChart
          dateFrom={activityFilters.dateFrom}
          dateTo={activityFilters.dateTo}
          onDateRangeChange={({ dateFrom, dateTo }) => {
            updateActivityFilters({ dateFrom, dateTo, page: 1 });
          }}
        />
      </section>
      <section>
        <Divider className="mb-8 md:mb-10" />
        <SectionHeader
          title="Elevated risk"
          description="Tool calls from the past 48 hours that Consentry marked as high or critical risk."
          ruled={false}
        />
        {elevatedRows.length === 0 ? (
          <EmptyState
            size="lg"
            title="No elevated risk events"
            description="Nothing higher-risk has shown up in the past 48 hours."
          />
        ) : (
          <EventTable
            rows={elevatedRows}
            onRowClick={setSelectedEventRow}
            showFooter
            paginate
            agentIcons={agentIconMap}
          />
        )}
      </section>
      <section>
        <Divider className="mb-8 md:mb-10" />
        <SectionHeader
          title="All activity"
          description="All tool calls reviewed by Consentry, including the policy decision and resolution for each."
          ruled={false}
        />
        <EventTable
          rows={filteredActivityRows}
          totalRows={filteredActivityTotal}
          onRowClick={setSelectedEventRow}
          showFilterBar
          filterOptions={filterOptions}
          filters={eventTableFilters}
          onFiltersChange={updateActivityFilters}
          onClearFilters={clearActivityFilters}
          isLoading={filteredActivityLoading}
          showFooter
          paginate
          agentIcons={agentIconMap}
        />
      </section>
    </div>,
    // Servers
    <ServersTab
      key="servers"
      ref={serversTabRef}
      onServerClick={setSelectedServer}
      onConnectorClick={setSelectedConnector}
    />,
    // Policy
    <PolicyTab key="policy" />,
    // Agents
    <AgentsTab key="agents" />,
  ];
  const direction = activeTab > prevTab ? 1 : -1;
  const tabBar = (
    <div className="relative z-10 pr-2">
      {canScrollTabsRight && (
        <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-16 bg-gradient-to-r from-transparent to-neutral-50 dark:to-neutral-950" />
      )}
      <div ref={tabScrollRef} className="overflow-x-auto scrollbar-thin">
        <nav
          ref={navRef}
          className="relative flex items-end gap-2 md:gap-4"
          style={{ minWidth: "max-content" }}
        >
          <Divider className="absolute bottom-0 left-0 right-0" />
          <span
            className="absolute bottom-0 h-[2px] bg-neutral-900 dark:bg-neutral-100 transition-all duration-200 ease-out"
            style={{ left: indicator.left, width: indicator.width }}
          />
          {TABS.map((label, i) => (
            <button
              key={label}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              onClick={() => handleTabChange(i)}
              className={`relative px-1 pb-2.5 transition-colors font-normal leading-tight tracking-tight text-[22px] min-[400px]:text-[25px] sm:text-[28px]
            ${
              i === activeTab
                ? "text-neutral-900 dark:text-neutral-100"
                : "text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
            }`}
            >
              {label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );

  // Settings "tab bar" - single tab version matching the multi-tab style
  const settingsTabBar = (
    <div className="z-10 pr-2">
      <div className="overflow-x-auto scrollbar-thin">
        <nav
          className="relative flex items-end gap-2 md:gap-4"
          style={{ minWidth: "max-content" }}
        >
          <Divider className="absolute bottom-0 left-0 right-0" />
          <span className="relative pb-2.5 font-normal leading-tight tracking-tight text-[22px] min-[400px]:text-[25px] sm:text-[28px] text-neutral-900 dark:text-neutral-100 cursor-default select-none">
            Settings
          </span>
        </nav>
      </div>
    </div>
  );

  return (
    <div className={handoffEntering ? "dashboard-handoff-in" : undefined}>
      <AppHeader
        mode={settingsOpen ? "settings" : "dashboard"}
        onSettingsOpen={() => setSettingsOpen(true)}
        onSettingsClose={() => setSettingsOpen(false)}
      />
      <PageShell tabBar={settingsOpen ? settingsTabBar : tabBar}>
        {settingsOpen ? (
          <SettingsScreen />
        ) : (
          <div className="overflow-visible">
            <div
              key={activeTab}
              style={{
                animation: animating
                  ? `slideIn${direction > 0 ? "Right" : "Left"} 200ms ease-out`
                  : undefined,
              }}
            >
              {tabContent[activeTab]}
            </div>
          </div>
        )}
        <style>{`
          @keyframes slideInRight {
            from { opacity: 0; transform: translateX(24px); }
            to   { opacity: 1; transform: translateX(0); }
          }
          @keyframes slideInLeft {
            from { opacity: 0; transform: translateX(-24px); }
            to   { opacity: 1; transform: translateX(0); }
          }
          @keyframes dashboardHandoffIn {
            0% {
              opacity: 0.24;
              filter: blur(18px);
              transform: scale(1.018);
            }
            100% {
              opacity: 1;
              filter: blur(0px);
              transform: scale(1);
            }
          }
          .dashboard-handoff-in {
            animation: dashboardHandoffIn ${DASHBOARD_HANDOFF_IN_MS}ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
            transform-origin: center top;
            will-change: opacity, filter, transform;
          }
        `}</style>
      </PageShell>
      <ConsentDetailPanel row={detailRow} onClose={() => setDetailRow(null)} />
      <EventDetailPanel
        row={selectedEventRow}
        onClose={() => setSelectedEventRow(null)}
      />
      <ServerDetailPanel
        server={selectedServer}
        agents={selectedServer ? (serverAgents[selectedServer.id] ?? []) : []}
        onClose={() => setSelectedServer(null)}
        onWrap={handleWrap}
      />
      <ConnectorDetailPanel
        connector={selectedConnector}
        agents={
          selectedConnector ? (serverAgents[selectedConnector.id] ?? []) : []
        }
        onClose={() => setSelectedConnector(null)}
        onRename={async (id, alias) => {
          await api.patch(`/connectors/${encodeURIComponent(id)}/alias`, {
            alias,
          });
          const trimmed = alias.trim();
          // Reflect the new name in the open panel immediately…
          setSelectedConnector((prev) =>
            prev && prev.id === id
              ? {
                  ...prev,
                  alias: trimmed || null,
                  displayName: trimmed || prev.displayName,
                }
              : prev,
          );
          // …then reconcile the cards/list from the server.
          await serversTabRef.current?.reload();
        }}
      />
    </div>
  );
}
