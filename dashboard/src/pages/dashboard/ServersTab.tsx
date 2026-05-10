import {
  useState,
  useMemo,
  useCallback,
  forwardRef,
  useImperativeHandle,
  type ForwardedRef,
} from "react";
import {
  Server,
  ShieldCheck,
  ShieldOff,
  Package,
  GitBranch,
  FolderOpen,
  FileText,
  BookOpen,
  BadgeCheck,
  Sparkles,
  Wand2,
  ExternalLink,
  X,
  Globe,
  Mail,
  Calendar,
  MessageSquare,
  Layers,
  Palette,
} from "lucide-react";
import type { ElementType } from "react";
import { Typography } from "../../components/ui/Typography";
import ThreeColumnBar from "../../components/ui/ThreeColumnBar";
import StatsCard from "../../components/ui/StatsCard";
import SectionHeader from "../../components/ui/SectionHeader";
import SidePanel from "../../components/ui/SidePanel";
import RiskBadge, { RiskLevel } from "../../components/ui/RiskBadge";
import Card from "../../components/ui/Card";
import Divider from "../../components/ui/Divider";
import DropdownMenu from "../../components/ui/DropdownMenu";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";
import Button from "../../components/ui/Button";
import { formatLabel, formatServerName } from "../../lib/utils";
import { api } from "../../lib/api";
import { useServers } from "../../hooks/useServers";
import { useConnectors, type ConnectorEntry } from "../../hooks/useConnectors";
import { useServerTools, type ServerTool } from "../../hooks/useServerTools";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type Source = "registry" | "manual" | "auto-detected";
type SortMode = "risk" | "alpha";

interface ServerEntry {
  id: string;
  name: string;
  description: string;
  command: string;
  args: string[];
  source: Source;
  registryIdentifier?: string;
  registryUrl?: string;
  protected: boolean;
  lastScanned: string;
  callCount: number;
  // tools are now fetched on-demand via useServerTools
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const RISK_ORDER: RiskLevel[] = ["critical", "high", "medium", "low"];

function riskCounts(tools: ServerTool[]) {
  const counts: Partial<Record<RiskLevel, number>> = {};
  for (const t of tools) counts[t.riskLevel] = (counts[t.riskLevel] ?? 0) + 1;
  return counts;
}

const SOURCE_LABELS: Record<Source, string> = {
  registry: "MCP Registry",
  manual: "Manually configured",
  "auto-detected": "Auto-detected",
};

const CLASSIFIED_CONFIG: Record<
  string,
  { label: string; icon: ElementType; iconClass: string }
> = {
  catalog: {
    label: "Matched to a known tool",
    icon: BadgeCheck,
    iconClass: "text-emerald-500 dark:text-emerald-500",
  },
  ai: {
    label: "Labeled by AI",
    icon: Sparkles,
    iconClass: "text-violet-400 dark:text-violet-500",
  },
  heuristic: {
    label: "Labeled automatically",
    icon: Wand2,
    iconClass: "text-neutral-400 dark:text-neutral-500",
  },
  manual: {
    label: "Labeled manually",
    icon: BadgeCheck,
    iconClass: "text-blue-500 dark:text-blue-500",
  },
};

const SORT_OPTIONS = [
  { label: "Risk level", value: "risk" },
  { label: "A–Z", value: "alpha" },
];

// Server → icon mapping
const SERVER_ICONS: Record<string, ElementType> = {
  github: GitBranch,
  filesystem: FolderOpen,
  notion: FileText,
  obsidian: BookOpen,
  "obsidian-vault": BookOpen,
  "obsidian vault": BookOpen,
};

// Remote connector → icon mapping
const CONNECTOR_ICONS: Record<string, ElementType> = {
  gmail:      Mail,
  gcal:       Calendar,
  notion:     FileText,
  figma:      Layers,
  filesystem: FolderOpen,
  slack:      MessageSquare,
  canva:      Palette,
};

function connectorIcon(id: string): ElementType {
  return CONNECTOR_ICONS[id.toLowerCase()] ?? Globe;
}

function serverIcon(name: string): ElementType {
  return SERVER_ICONS[name.toLowerCase()] ?? Server;
}

// ---------------------------------------------------------------------------
// Protection badge (shared between list + card)
// ---------------------------------------------------------------------------

function ProtectionBadge({ isProtected }: { isProtected: boolean }) {
  return isProtected ? (
    <span className="relative group inline-flex items-center gap-1.5">
      <ShieldCheck className="w-4 h-4 text-sage-500" strokeWidth={1.5} />
      <Typography
        variant="muted"
        as="span"
        className="text-[13px] text-sage-600 dark:text-sage-400"
      >
        Policy on
      </Typography>
      <span
        className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-56 -translate-x-1/2 rounded-lg
          bg-neutral-900 px-2.5 py-2 text-[11px] leading-relaxed text-white shadow-lg opacity-0
          transition-opacity duration-150 group-hover:opacity-100 dark:bg-neutral-100 dark:text-neutral-900"
      >
        This server's tool calls follow your current Consentry policy.
        <span className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-neutral-900 dark:border-t-neutral-100" />
      </span>
    </span>
  ) : (
    <span className="relative group inline-flex items-center gap-1.5">
      <ShieldOff className="w-4 h-4 text-amber-500" strokeWidth={1.5} />
      <Typography
        variant="muted"
        as="span"
        className="text-[13px] text-amber-600 dark:text-amber-400"
      >
        Policy off
      </Typography>
      <span
        className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-56 -translate-x-1/2 rounded-lg
          bg-neutral-900 px-2.5 py-2 text-[11px] leading-relaxed text-white shadow-lg opacity-0
          transition-opacity duration-150 group-hover:opacity-100 dark:bg-neutral-100 dark:text-neutral-900"
      >
        This server's tool calls are not being checked against your Consentry policy.
        <span className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-neutral-900 dark:border-t-neutral-100" />
      </span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Server detail panel
// ---------------------------------------------------------------------------

function ServerDetailPanel({
  server,
  onClose,
  onWrap,
}: {
  server: ServerEntry | null;
  onClose: () => void;
  onWrap?: (name: string) => Promise<void>;
}) {
  const [sort, setSort] = useState<SortMode>("risk");
  const [wrapping, setWrapping] = useState(false);
  const { tools, loading: toolsLoading, error: toolsError } = useServerTools(server?.id ?? null);

  const handleProtect = useCallback(async () => {
    if (!server || !onWrap) return;
    setWrapping(true);
    try {
      await onWrap(server.name);
      onClose();
    } finally {
      setWrapping(false);
    }
  }, [server, onWrap, onClose]);

  if (!server) return null;

  const sortedTools = [...tools].sort((a, b) => {
    if (sort === "alpha") return a.name.localeCompare(b.name);
    return RISK_ORDER.indexOf(a.riskLevel) - RISK_ORDER.indexOf(b.riskLevel);
  });

  const panelTitle = (
    <div className="flex items-center justify-between w-full">
      <Typography variant="h1" as="span" className="leading-none">
        {formatServerName(server.name)}
      </Typography>
      <ProtectionBadge isProtected={server.protected} />
    </div>
  );

  // Build risk summary from real tools data
  const counts = riskCounts(tools);
  const parts: string[] = [];
  for (const level of RISK_ORDER) {
    const n = counts[level];
    if (n) parts.push(`${n} ${level} risk`);
  }
  const summary = tools.length 
    ? `${formatServerName(server.name)} has ${tools.length} tool${tools.length === 1 ? "" : "s"}${parts.length ? " - " + parts.join(", ") : ""}.`
    : `${formatServerName(server.name)} has no tools discovered yet.`;

  return (
    <SidePanel open={!!server} onClose={onClose} title={panelTitle} hideClose>
      <div className="space-y-6">
        {/* Description + meta — key-value grid */}
        <div className="space-y-3">
          <Typography
            variant="muted"
            className="leading-relaxed text-neutral-600 dark:text-neutral-400"
          >
            {summary}
          </Typography>
          <div className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
            <Typography
              variant="muted"
              className="text-[12px] text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
            >
              Last checked
            </Typography>
            <Typography
              variant="muted"
              className="text-[12px] text-neutral-600 dark:text-neutral-400"
            >
              {server.lastScanned}
            </Typography>

            <Typography
              variant="muted"
              className="text-[12px] text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
            >
              Times used
            </Typography>
            <Typography
              variant="muted"
              className="text-[12px] text-neutral-600 dark:text-neutral-400"
            >
              {server.callCount ? server.callCount.toLocaleString() : "0"}
            </Typography>

            <Typography
              variant="muted"
              className="text-[12px] text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
            >
              Added from
            </Typography>
            {server.source === "registry" && server.registryUrl ? (
              <a
                href={server.registryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[12px] text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 inline-flex items-center gap-1 transition-colors"
              >
                {SOURCE_LABELS[server.source]}
                <ExternalLink
                  className="w-3 h-3 flex-shrink-0"
                  strokeWidth={1.5}
                />
              </a>
            ) : (
              <Typography
                variant="muted"
                className="text-[12px] text-neutral-600 dark:text-neutral-400"
              >
                {SOURCE_LABELS[server.source]}
              </Typography>
            )}
          </div>
        </div>

        {/* Protect action */}
        {!server.protected && onWrap && (
          <Button
            fullWidth
            icon={ShieldCheck}
            iconPosition="left"
            disabled={wrapping}
            onClick={handleProtect}
          >
            {wrapping ? "Protecting…" : "Protect this server"}
          </Button>
        )}

        {/* Separator */}
        <Divider />

        {/* Tools */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <Typography variant="small" uppercase>
              Tools
            </Typography>
            {sortedTools.length > 0 && !toolsLoading && !toolsError && (
              <DropdownMenu
                value={sort}
                options={SORT_OPTIONS}
                onChange={(v) => setSort(v as SortMode)}
              />
            )}
          </div>
          {toolsLoading ? (
            <Typography variant="muted" size="sm" className="py-4">
              Loading tools…
            </Typography>
          ) : toolsError ? (
            <Typography variant="muted" size="sm" className="py-4 text-amber-600">
              Failed to load tools
            </Typography>
          ) : sortedTools.length === 0 ? (
            <EmptyState
              icon={Package}
              title="No tools discovered yet"
              description="This server has not reported any tools yet. Tools will appear here after the server is used."
            />
          ) : (
            <div>
              {sortedTools.map((tool, i) => (
                <div
                  key={tool.name}
                  className={`py-3 ${
                    i < sortedTools.length - 1
                      ? "border-b border-neutral-100 dark:border-neutral-800/60"
                      : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <Typography
                        variant="muted"
                        className="text-[13px] text-neutral-800 dark:text-neutral-200"
                      >
                        {formatLabel(tool.name)}
                      </Typography>
                      <Typography
                        variant="muted"
                        className="text-[13px] text-neutral-600 dark:text-neutral-400 mt-0.5 leading-relaxed"
                      >
                        {tool.description}
                      </Typography>
                    </div>
                    <RiskBadge risk={tool.riskLevel} />
                  </div>
                  {(() => {
                    const cfg = CLASSIFIED_CONFIG[tool.classifiedBy] ?? CLASSIFIED_CONFIG.heuristic;
                    const CfgIcon = cfg.icon;
                    return (
                      <div className="flex items-center gap-1 mt-1.5">
                        <CfgIcon
                          className={`w-3 h-3 flex-shrink-0 ${cfg.iconClass}`}
                          strokeWidth={1.5}
                        />
                        <Typography
                          variant="muted"
                          className="text-[11px] text-neutral-400 dark:text-neutral-600"
                        >
                          {cfg.label}
                        </Typography>
                      </div>
                    );
                  })()}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </SidePanel>
  );
}

// ---------------------------------------------------------------------------
// Risk level helper for catalog tools (riskType + riskSubtype → RiskLevel)
// ---------------------------------------------------------------------------

function riskLevelFromCatalog(riskType: string, riskSubtype: string): RiskLevel {
  if (riskType === "none") return "low";
  if (riskType === "shell_command") return "critical";
  if (riskType === "filesystem_path") {
    if (riskSubtype === "delete") return "critical";
    if (riskSubtype === "write" || riskSubtype === "execute") return "high";
    return "medium";
  }
  if (riskType === "network_target") {
    if (riskSubtype === "delete") return "high";
    if (riskSubtype === "write" || riskSubtype === "network_send") return "medium";
    return "low";
  }
  return "medium";
}

// ---------------------------------------------------------------------------
// Connector detail panel
// ---------------------------------------------------------------------------

function ConnectorDetailPanel({
  connector,
  onClose,
}: {
  connector: ConnectorEntry | null;
  onClose: () => void;
}) {
  const [sort, setSort] = useState<SortMode>("risk");

  if (!connector) return null;

  const sortedTools = [...connector.tools].sort((a, b) => {
    const aLevel = riskLevelFromCatalog(a.riskType, a.riskSubtype);
    const bLevel = riskLevelFromCatalog(b.riskType, b.riskSubtype);
    if (sort === "alpha") return a.name.localeCompare(b.name);
    return RISK_ORDER.indexOf(aLevel) - RISK_ORDER.indexOf(bLevel);
  });

  const panelTitle = (
    <div className="flex items-center justify-between w-full">
      <span className="text-[26px] font-normal tracking-tight text-neutral-900 dark:text-neutral-100 leading-none">
        {connector.displayName}
      </span>
      <ProtectionBadge isProtected={connector.hookActive} />
    </div>
  );

  return (
    <SidePanel open={!!connector} onClose={onClose} title={panelTitle} hideClose>
      <div className="space-y-6">
        {/* Description + meta */}
        <div className="space-y-3">
          <Typography
            variant="muted"
            className="leading-relaxed text-neutral-600 dark:text-neutral-400"
          >
            {connector.description}
          </Typography>
          <div className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
            <Typography
              variant="muted"
              className="text-[12px] text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
            >
              Protected through
            </Typography>
            <Typography
              variant="muted"
              className="text-[12px] text-neutral-600 dark:text-neutral-400"
            >
              Consentry in Claude Code
            </Typography>

            <Typography
              variant="muted"
              className="text-[12px] text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
            >
              Available tools
            </Typography>
            <Typography
              variant="muted"
              className="text-[12px] text-neutral-600 dark:text-neutral-400"
            >
              {connector.tools.length}
            </Typography>
          </div>
        </div>

        {/* Separator */}
        <Divider />

        {/* Tools */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <Typography variant="small" uppercase>
              Tools
            </Typography>
            {sortedTools.length > 0 && (
              <DropdownMenu
                value={sort}
                options={SORT_OPTIONS}
                onChange={(v) => setSort(v as SortMode)}
              />
            )}
          </div>
          <div>
            {sortedTools.map((tool, i) => {
              const level = riskLevelFromCatalog(tool.riskType, tool.riskSubtype);
              const cfg = CLASSIFIED_CONFIG["catalog"];
              const CfgIcon = cfg.icon;
              return (
                <div
                  key={tool.name}
                  className={`py-3 ${
                    i < sortedTools.length - 1
                      ? "border-b border-neutral-100 dark:border-neutral-800/60"
                      : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <Typography
                        variant="muted"
                        className="text-[13px] text-neutral-800 dark:text-neutral-200"
                      >
                        {formatLabel(tool.name)}
                      </Typography>
                      <Typography
                        variant="muted"
                        className="text-[13px] text-neutral-600 dark:text-neutral-400 mt-0.5 leading-relaxed"
                      >
                        {tool.description}
                      </Typography>
                    </div>
                    <RiskBadge risk={level} />
                  </div>
                  <div className="flex items-center gap-1 mt-1.5">
                    <CfgIcon
                      className={`w-3 h-3 flex-shrink-0 ${cfg.iconClass}`}
                      strokeWidth={1.5}
                    />
                    <Typography
                      variant="muted"
                      className="text-[11px] text-neutral-400 dark:text-neutral-600"
                    >
                      {cfg.label}
                    </Typography>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </SidePanel>
  );
}

// ---------------------------------------------------------------------------
// Connector card (remote connectors — no wrap action)
// ---------------------------------------------------------------------------

function ConnectorCard({ connector, onClick }: { connector: ConnectorEntry; onClick: () => void }) {
  const Icon = connectorIcon(connector.id);
  return (
    <Card
      hover
      onClick={onClick}
      className="dark:bg-neutral-900 dark:border-neutral-800 flex flex-col justify-between"
    >
      <div>
        <div className="w-9 h-9 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mb-3">
          <Icon
            className="w-[18px] h-[18px] text-neutral-500 dark:text-neutral-400"
            strokeWidth={1.5}
          />
        </div>
        <Typography
          variant="body"
          weight="medium"
          className="text-neutral-900 dark:text-neutral-100 text-sm mb-1"
        >
          {connector.displayName}
        </Typography>
        <Typography
          variant="muted"
          size="sm"
          className="text-xs leading-relaxed line-clamp-2"
        >
          {connector.description}
        </Typography>
      </div>
      <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800">
        <div className="flex items-center justify-between">
          <ProtectionBadge isProtected={connector.hookActive} />
          <Typography variant="muted" size="sm" className="text-xs">
            {connector.tools.length} tools
          </Typography>
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------

function ServerCard({
  server,
  onClick,
  onWrap,
}: {
  server: ServerEntry;
  onClick: () => void;
  onWrap?: (name: string) => Promise<void>;
}) {
  const Icon = serverIcon(server.name);
  const [wrapping, setWrapping] = useState(false);

  const handleProtect = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!onWrap) return;
      setWrapping(true);
      try {
        await onWrap(server.name);
      } finally {
        setWrapping(false);
      }
    },
    [onWrap, server.name],
  );

  return (
    <Card
      hover
      onClick={onClick}
      className="dark:bg-neutral-900 dark:border-neutral-800 flex flex-col justify-between"
    >
      <div>
        <div className="w-9 h-9 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mb-3">
          <Icon
            className="w-[18px] h-[18px] text-neutral-500 dark:text-neutral-400"
            strokeWidth={1.5}
          />
        </div>
        <Typography
          variant="body"
          weight="medium"
          className="text-neutral-900 dark:text-neutral-100 text-sm mb-1"
        >
          {formatServerName(server.name)}
        </Typography>
        <Typography
          variant="muted"
          size="sm"
          className="text-xs leading-relaxed line-clamp-2"
        >
          {server.description}
        </Typography>
      </div>
      <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
        <div className="flex items-center justify-between">
          <ProtectionBadge isProtected={server.protected} />
          <Typography variant="muted" size="sm" className="text-xs">
            View details →
          </Typography>
        </div>
        {!server.protected && onWrap && (
          <Button
            size="sm"
            fullWidth
            icon={ShieldCheck}
            iconPosition="left"
            disabled={wrapping}
            onClick={handleProtect}
          >
            {wrapping ? "Protecting…" : "Protect this server"}
          </Button>
        )}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

export interface ServersTabHandle {
  reload: () => Promise<void>;
}

interface ServersTabProps {
  onServerClick?: (server: ServerEntry) => void;
  onConnectorClick?: (connector: ConnectorEntry) => void;
}

const ServersTab = forwardRef(function ServersTab(
  { onServerClick, onConnectorClick }: ServersTabProps,
  ref: ForwardedRef<ServersTabHandle>,
) {
  const { servers, loading, error, reload } = useServers();
  const { connectors } = useConnectors();
  const [restartPending, setRestartPending] = useState(false);

  useImperativeHandle(ref, () => ({ reload }), [reload]);

  // Tools are now fetched on-demand per server, so we can't show total count
  // without making individual requests. We'll show just local + remote servers.
  const unprotected = useMemo(
    () => servers.filter((s) => !s.protected).length,
    [servers],
  );

  const handleWrap = useCallback(
    async (name: string) => {
      await api.post<{ protected: boolean; restartRequired: boolean }>(
        `/servers/${name}/wrap`,
      );
      setRestartPending(true);
      await reload();
    },
    [reload],
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Typography variant="muted" size="sm">
          Loading servers…
        </Typography>
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState
        size="lg"
        error={error}
        action={
          <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
            Retry
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-10">
      {/* Restart notice */}
      {restartPending && (
        <div className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[13px] text-amber-700 dark:text-amber-400">
          <span>Restart Claude Desktop to apply changes.</span>
          <button
            onClick={() => setRestartPending(false)}
            className="ml-3 flex-shrink-0 text-amber-500 hover:text-amber-700 dark:hover:text-amber-300 transition-colors"
            aria-label="Dismiss"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* Stats */}
      <section>
        <ThreeColumnBar
          columnPadding="py-0"
          className="py-0"
          columns={[
            {
              content: (
                <StatsCard
                  icon={Server}
                  label="Local servers"
                  value={servers.length}
                />
              ),
            },
            {
              content: (
                <StatsCard
                  icon={ShieldOff}
                  label="Protection off"
                  value={unprotected}
                  valueColor={unprotected > 0 ? "amber" : "neutral"}
                />
              ),
            },
            {
              content: (
                <StatsCard
                  icon={Package}
                  label="Connectors"
                  value={connectors.length}
                />
              ),
            },
          ]}
        />
      </section>

      {/* Local server cards */}
      <section>
        <Divider className="mb-8" />
        <SectionHeader
          title="Local servers"
          description="These servers run on your machine. With protection on, Consentry reviews their tool calls using your current policy."
          ruled={false}
        />
        <div className="grid grid-cols-2 gap-3">
          {servers.map((server) => (
            <ServerCard
              key={server.id}
              server={server}
              onClick={() => onServerClick?.(server)}
              onWrap={handleWrap}
            />
          ))}
        </div>
      </section>

      {/* Remote connector cards */}
      {connectors.length > 0 && (
        <section>
          <Divider className="mb-8" />
          <SectionHeader
            title="Remote connectors"
            description="These connectors reach web services through Claude Code. Consentry can review each tool call before it runs."
            ruled={false}
          />
          <div className="grid grid-cols-2 gap-3">
            {connectors.map((connector) => (
              <ConnectorCard
                key={connector.id}
                connector={connector}
                onClick={() => onConnectorClick?.(connector)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
});

export default ServersTab;
export { ServerDetailPanel, ConnectorDetailPanel };
export type { ServerEntry };
export type { ConnectorEntry } from "../../hooks/useConnectors";
