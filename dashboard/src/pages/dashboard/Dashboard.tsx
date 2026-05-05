import { useState, useRef, useLayoutEffect, useCallback, useMemo } from "react";
import { Activity, Binoculars, ClipboardList, Palmtree, Server } from "lucide-react";
import StatsCard from "./StatsCard";
import AppHeader from "../../components/layout/AppHeader";
import SectionHeader from "../../components/ui/SectionHeader";
import EventTable, { EventRow } from "../../components/ui/EventTable";
import ConsentTable, { ConsentRow } from "./ConsentTable";
import ConsentDetailPanel from "./ConsentDetailPanel";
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
import { useAllEvents, type ApiEvent } from "../../hooks/useEvents";
import { useConsentRequests } from "../../hooks/useSupabase";
import type { ConsentRequest } from "../../types";
const TABS = ["Home", "Activity", "Servers", "Policy"];

function formatEventTimestamp(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) +
    ", " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function apiEventToRow(e: ApiEvent): EventRow {
  return {
    timestamp: formatEventTimestamp(e.timestamp),
    agent: e.agent_name || "Unknown",
    tool: e.tool_name,
    risk: (e.risk_level ?? "low") as EventRow["risk"],
    status: e.decision ?? undefined,
    resolution: e.resolution ?? undefined,
  };
}

function consentRequestToRow(req: ConsentRequest): ConsentRow {
  return {
    id: req.id,
    timestamp: formatEventTimestamp(req.created_at),
    tool: (req as unknown as Record<string, unknown>).tool_name as string || req.reason || "unknown.tool",
    risk: ((req.risk_context?.severity || "medium").toLowerCase() as ConsentRow["risk"]),
    status: "pending",
    reason: req.reason,
    summary: req.risk_context?.description || req.reason,
    riskCategory: req.risk_context?.scope,
  };
}
const FILTER_OPTIONS = {
  Agent: [
    "claude-3-5",
    "code-agent",
    "research-bot",
    "Main Assistant",
    "DevOps Agent",
    "Data Analyst",
  ],
  Categories: ["Filesystem", "Network", "Shell"],
  Level: ["Critical", "High", "Medium", "Low"],
  Resolution: ["Allow once", "Allow session", "Denied", "Pending"],
};
function PendingConsentsEmptyState() {
  return (
    <div className="-mt-4 pt-6 pb-7 flex flex-col items-center gap-2">
      <Palmtree
        className="h-[72px] w-[72px] text-neutral-300 dark:text-neutral-700"
        strokeWidth={.4}
        aria-hidden="true"
      />
      <div className="text-center">
        <p className="text-[14px] font-medium text-neutral-500 dark:text-neutral-400">
          No pending consents
        </p>
        <p className="mt-1 text-[13px] text-neutral-400 dark:text-neutral-500">
          Nothing needs your approval right now.
        </p>
      </div>
    </div>
  );
}

function ParasolIllustration() {
  return (
    <svg
      viewBox="0 0 1122 1402"
      className="h-24 w-auto text-neutral-300/80 dark:text-neutral-700/80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <g
        stroke="currentColor"
        strokeWidth="22"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <line x1="561" y1="259" x2="561" y2="302" />
        <path d="M95 597 L561 302 L1027 597" />
        <line x1="561" y1="302" x2="335" y2="597" />
        <line x1="561" y1="302" x2="787" y2="597" />
        <line x1="95" y1="597" x2="1027" y2="597" />
        <path d="M95 597 L95 647 Q95 682 130 682 L291 682 Q326 682 326 647 L326 597" />
        <path d="M356 597 L356 647 Q356 682 391 682 L731 682 Q766 682 766 647 L766 597" />
        <path d="M796 597 L796 647 Q796 682 831 682 L992 682 Q1027 682 1027 647 L1027 597" />
        <line x1="561" y1="682" x2="561" y2="1225" />
        <line x1="442" y1="1225" x2="680" y2="1225" />
      </g>
    </svg>
  );
}

function RecentCallsEmptyState() {
  return (
    <div className="-mt-4 pt-6 pb-7 flex flex-col items-center gap-2">
      <ParasolIllustration />
      <div className="text-center">
        <p className="text-[14px] font-medium text-neutral-500 dark:text-neutral-400">
          No recent calls
        </p>
        <p className="mt-1 text-[13px] text-neutral-400 dark:text-neutral-500">
          Tool activity from the last 48 hours will appear here.
        </p>
      </div>
    </div>
  );
}

function ElevatedRiskEmptyState() {
  return (
    <div className="-mt-4 pt-6 pb-7 flex flex-col items-center gap-2">
      <Binoculars
        className="h-[72px] w-[72px] text-neutral-300 dark:text-neutral-700"
        strokeWidth={0.4}
        aria-hidden="true"
      />
      <div className="text-center">
        <p className="text-[14px] font-medium text-neutral-500 dark:text-neutral-400">
          No elevated risk events
        </p>
        <p className="mt-1 text-[13px] text-neutral-400 dark:text-neutral-500">
          Nothing high-risk has surfaced in the past 48 hours.
        </p>
      </div>
    </div>
  );
}

interface TabIndicatorState {
  left: number;
  width: number;
}

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Live activity data
  const fortyEightHoursAgo = useMemo(() => {
    const d = new Date(Date.now() - 48 * 60 * 60 * 1000);
    return d.toISOString();
  }, []);
  const { events: allEvents } = useAllEvents();
  const { events: recentEvents } = useAllEvents({ dateFrom: fortyEightHoursAgo });
  const { requests: pendingRequests, loading: pendingLoading } = useConsentRequests("pending");

  const allRows = useMemo(() => allEvents.map(apiEventToRow), [allEvents]);
  const recentRows = useMemo(() => recentEvents.map(apiEventToRow), [recentEvents]);
  const elevatedRows = useMemo(
    () => recentEvents
      .filter((e) => e.risk_level === "high" || (e.risk_level as string) === "critical")
      .map(apiEventToRow),
    [recentEvents],
  );
  const pendingRows = useMemo(
    () => pendingRequests.map(consentRequestToRow),
    [pendingRequests],
  );
  const [detailRow, setDetailRow] = useState<ConsentRow | null>(null);
  const [selectedServer, setSelectedServer] = useState<ServerEntry | null>(
    null,
  );
  const [selectedConnector, setSelectedConnector] =
    useState<ConnectorEntry | null>(null);
  const serversTabRef = useRef<ServersTabHandle>(null);
  const handleWrap = useCallback(async (name: string) => {
    await api.post<{ protected: boolean; restartRequired: boolean }>(
      `/servers/${name}/wrap`,
    );
    await serversTabRef.current?.reload();
  }, []);
  const [prevTab, setPrevTab] = useState(0);
  const [animating, setAnimating] = useState(false);
  const [indicator, setIndicator] = useState<TabIndicatorState>({
    left: 0,
    width: 0,
  });
  const navRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Update indicator position when active tab changes or on mount
  useLayoutEffect(() => {
    const btn = tabRefs.current[activeTab];
    if (btn) {
      const nav = navRef.current;
      const navLeft = nav ? nav.getBoundingClientRect().left : 0;
      const btnRect = btn.getBoundingClientRect();
      setIndicator({
        left: btnRect.left - navLeft + (nav?.scrollLeft ?? 0),
        width: btnRect.width,
      });
    }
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
          columnPadding="py-0"
          className="py-0"
          columns={[
            {
              content: (
                <StatsCard
                  icon={ClipboardList}
                  label="Pending Consents"
                  value={pendingRows.length}
                  valueColor="amber"
                />
              ),
            },
            {
              content: (
                <StatsCard icon={Activity} label="Active Sessions" value={1} />
              ),
            },
            {
              content: (
                <StatsCard icon={Server} label="Active Servers" value={3} />
              ),
            },
          ]}
        />
      </section>
      <section className="font-normal">
        <div className="h-px bg-neutral-200 dark:bg-neutral-800 mb-8" />
        <SectionHeader
          title="Pending Consents"
          description="Events flagged as high risk in the past 48 hours based on your policy at the time"
          ruled={false}
        />
        {pendingLoading ? (
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 flex items-center justify-center py-10">
            <span className="text-[13px] text-neutral-500 dark:text-neutral-400">
              Loading pending consents…
            </span>
          </div>
        ) : pendingRows.length === 0 ? (
          <PendingConsentsEmptyState />
        ) : (
          <ConsentTable rows={pendingRows} onRowClick={setDetailRow} />
        )}
      </section>
      <section>
        <div className="h-px bg-neutral-200 dark:bg-neutral-800 mb-8" />
        <SectionHeader
          title="Recent calls"
          description="Recent calls in the past 48 hours based on your policy at the time"
          ruled={false}
        />
        {recentRows.length === 0 ? (
          <RecentCallsEmptyState />
        ) : (
          <EventTable
            rows={recentRows}
            showFooter
            footerRight={
              <button
                onClick={() => handleTabChange(1)}
                className="text-sm text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
              >
                View all
              </button>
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
          description="A summary of policy enforcement activity over the selected time window."
          ruled={false}
        />
        <ActivityChart />
      </section>
      <section>
        <div className="h-px bg-neutral-200 dark:bg-neutral-800 mb-10" />
        <SectionHeader
          title="Elevated Risk"
          description="Tool calls classified as high or critical risk in the past 48 hours."
          ruled={false}
        />
        {elevatedRows.length === 0 ? (
          <ElevatedRiskEmptyState />
        ) : (
          <EventTable
            rows={elevatedRows}
            showFooter
            footerRight={`Viewing 1–${elevatedRows.length} of ${elevatedRows.length} Events`}
          />
        )}
      </section>
      <section>
        <div className="h-px bg-neutral-200 dark:bg-neutral-800 mb-10" />
        <SectionHeader
          title="All"
          description="All tool call events processed by Consentry."
          ruled={false}
        />
        <EventTable
          rows={allRows}
          showStatusColumns
          showFilterBar
          filterOptions={FILTER_OPTIONS}
          showFooter
          paginate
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
  ];
  const direction = activeTab > prevTab ? 1 : -1;
  const tabBar = (
    <div className="z-10 overflow-x-auto scrollbar-thin pr-2">
      <nav
        ref={navRef}
        className="relative flex items-end gap-7"
        style={{ minWidth: "max-content" }}
      >
        <div className="absolute bottom-0 left-0 right-0 h-px bg-neutral-200 dark:bg-neutral-800" />
        {/* Sliding indicator */}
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
            className={`relative pb-2.5 transition-colors font-normal leading-tight tracking-tight text-[22px] min-[400px]:text-[25px] sm:text-[28px]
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
  );

  return (
    <>
      <AppHeader
        mode={settingsOpen ? "settings" : "dashboard"}
        onSettingsOpen={() => setSettingsOpen(true)}
        onSettingsClose={() => setSettingsOpen(false)}
      />
      <PageShell tabBar={tabBar}>
        <div className="overflow-hidden">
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
        <style>{`
          @keyframes slideInRight {
            from { opacity: 0; transform: translateX(24px); }
            to   { opacity: 1; transform: translateX(0); }
          }
          @keyframes slideInLeft {
            from { opacity: 0; transform: translateX(-24px); }
            to   { opacity: 1; transform: translateX(0); }
          }
        `}</style>
      </PageShell>
      <SettingsScreen
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
      <ConsentDetailPanel row={detailRow} onClose={() => setDetailRow(null)} />
      <ServerDetailPanel
        server={selectedServer}
        onClose={() => setSelectedServer(null)}
        onWrap={handleWrap}
      />
      <ConnectorDetailPanel
        connector={selectedConnector}
        onClose={() => setSelectedConnector(null)}
      />
    </>
  );
}
