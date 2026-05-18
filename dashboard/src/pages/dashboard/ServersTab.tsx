import {
  useState,
  useCallback,
  useEffect,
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
  Puzzle,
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
import Button from "../../components/ui/Button";
import Tooltip from "../../components/ui/Tooltip";
import { formatLabel, formatServerName } from "../../lib/utils";
import { api } from "../../lib/api";
import { useServers } from "../../hooks/useServers";
import { useConnectors, type ConnectorEntry } from "../../hooks/useConnectors";
import { useExtensions, type ExtensionEntry } from "../../hooks/useExtensions";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type Source = "registry" | "manual" | "auto-detected";
type ClassifiedBy = "catalog" | "ai" | "heuristic";
type SortMode = "risk" | "alpha";

interface DashboardStatus {
  daemonActive: boolean;
}

interface DashboardConfig {
  autoWrap?: boolean;
}

interface ServerTool {
  name: string;
  description: string;
  riskLevel: RiskLevel;
  riskSubtype: string;
  classifiedBy: ClassifiedBy;
}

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
  tools: ServerTool[];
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

/** Plain-English risk summary for side panel header */
function riskSummary(server: ServerEntry): string {
  const counts = riskCounts(server.tools);
  const parts: string[] = [];
  for (const level of RISK_ORDER) {
    const n = counts[level];
    if (n) parts.push(`${n} ${level} risk`);
  }
  return `${formatServerName(server.name)} has ${server.tools.length} tool${server.tools.length === 1 ? "" : "s"}${server.tools.length ? " - " + parts.join(", ") : ""}.`;
}

const SOURCE_LABELS: Record<Source, string> = {
  registry: "MCP Registry",
  manual: "Manually configured",
  "auto-detected": "Auto-detected",
};

const CLASSIFIED_CONFIG: Record<
  ClassifiedBy,
  { label: string; icon: ElementType; iconClass: string }
> = {
  catalog: {
    label: "Matched to a known tool",
    icon: BadgeCheck,
    iconClass: "text-sage-500 dark:text-sage-500",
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
};

const SORT_OPTIONS = [
  { label: "Risk level", value: "risk" },
  { label: "A–Z", value: "alpha" },
];

const EVIDENCE_LABELS: Record<string, string> = {
  activity: "Observed in activity",
  extension_settings: "Settings captured",
  extensions_registry: "Installed registry entry",
};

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
  gmail: Mail,
  gcal: Calendar,
  notion: FileText,
  figma: Layers,
  filesystem: FolderOpen,
  slack: MessageSquare,
  canva: Palette,
};

function connectorIcon(id: string): ElementType {
  return CONNECTOR_ICONS[id.toLowerCase()] ?? Globe;
}

function serverIcon(name: string): ElementType {
  return SERVER_ICONS[name.toLowerCase()] ?? Server;
}

function formatInstalledAt(value: string | null): string {
  if (!value) return "Unknown";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Unknown";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ---------------------------------------------------------------------------
// Protection badge (shared between list + card)
// ---------------------------------------------------------------------------

function ProtectionBadge({
  isProtected,
  protectedTooltip = "This server's tool calls follow your current Consentry policy.",
  unprotectedTooltip = "This server's tool calls are not being checked against your Consentry policy.",
}: {
  isProtected: boolean;
  protectedTooltip?: string;
  unprotectedTooltip?: string;
}) {
  return isProtected ? (
    <Tooltip content={protectedTooltip}>
      <button
        type="button"
        className="inline-flex items-center gap-1.5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-300 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-neutral-700 dark:focus-visible:ring-offset-neutral-950"
      >
        <ShieldCheck className="w-4 h-4 text-sage-500" strokeWidth={1.5} />
        <Typography
          variant="muted"
          as="span"
          className="text-[13px] text-sage-600 dark:text-sage-400"
        >
          Policy on
        </Typography>
      </button>
    </Tooltip>
  ) : (
    <Tooltip content={unprotectedTooltip}>
      <button
        type="button"
        className="inline-flex items-center gap-1.5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-300 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-neutral-700 dark:focus-visible:ring-offset-neutral-950"
      >
        <ShieldOff className="w-4 h-4 text-amber-500" strokeWidth={1.5} />
        <Typography
          variant="muted"
          as="span"
          className="text-[13px] text-amber-600 dark:text-amber-400"
        >
          Policy off
        </Typography>
      </button>
    </Tooltip>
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

  const sortedTools = [...(server?.tools ?? [])].sort((a, b) => {
    if (sort === "alpha") return a.name.localeCompare(b.name);
    return RISK_ORDER.indexOf(a.riskLevel) - RISK_ORDER.indexOf(b.riskLevel);
  });

  const panelTitle = (
    <div className="flex items-center justify-between w-full">
      <Typography variant="h1" as="span" className="leading-none">
        {server ? formatServerName(server.name) : ""}
      </Typography>
      <ProtectionBadge isProtected={server?.protected ?? false} />
    </div>
  );

  return (
    <SidePanel open={!!server} onClose={onClose} title={panelTitle} hideClose>
      {server ? (
      <div className="space-y-6">
        {/* Description + meta — key-value grid */}
        <div className="space-y-3">
          <Typography
            variant="muted"
            className="leading-relaxed text-neutral-600 dark:text-neutral-400"
          >
            {riskSummary(server)}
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
            {sortedTools.length > 0 && (
              <DropdownMenu
                value={sort}
                options={SORT_OPTIONS}
                onChange={(v) => setSort(v as SortMode)}
              />
            )}
          </div>
          {sortedTools.length === 0 ? (
            <EmptyState
              icon={Package}
              title="No tools found"
              description="This server has not reported any tools yet."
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
                    const cfg = CLASSIFIED_CONFIG[tool.classifiedBy];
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
      ) : null}
    </SidePanel>
  );
}

// ---------------------------------------------------------------------------
// Risk level helper for catalog tools (riskType + riskSubtype → RiskLevel)
// ---------------------------------------------------------------------------

function riskLevelFromCatalog(
  riskType: string,
  riskSubtype: string,
): RiskLevel {
  if (riskType === "none") return "low";
  if (riskType === "shell_command") return "critical";
  if (riskType === "filesystem_path") {
    if (riskSubtype === "delete") return "critical";
    if (riskSubtype === "write" || riskSubtype === "execute") return "high";
    return "medium";
  }
  if (riskType === "network_target") {
    if (riskSubtype === "delete") return "high";
    if (riskSubtype === "write" || riskSubtype === "network_send")
      return "medium";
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

  const sortedTools = [...(connector?.tools ?? [])].sort((a, b) => {
    const aLevel = riskLevelFromCatalog(a.riskType, a.riskSubtype);
    const bLevel = riskLevelFromCatalog(b.riskType, b.riskSubtype);
    if (sort === "alpha") return a.name.localeCompare(b.name);
    return RISK_ORDER.indexOf(aLevel) - RISK_ORDER.indexOf(bLevel);
  });

  const panelTitle = (
    <div className="flex items-center justify-between w-full">
      <span className="text-[26px] font-normal tracking-tight text-neutral-900 dark:text-neutral-100 leading-none">
        {connector?.displayName ?? ""}
      </span>
      <ProtectionBadge isProtected={connector?.hookActive ?? false} />
    </div>
  );

  return (
    <SidePanel
      open={!!connector}
      onClose={onClose}
      title={panelTitle}
      hideClose
    >
      {connector ? (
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
              const level = riskLevelFromCatalog(
                tool.riskType,
                tool.riskSubtype,
              );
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
      ) : null}
    </SidePanel>
  );
}

// ---------------------------------------------------------------------------
// Connector card (remote connectors — no wrap action)
// ---------------------------------------------------------------------------

function ConnectorCard({
  connector,
  onClick,
}: {
  connector: ConnectorEntry;
  onClick: () => void;
}) {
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
            {server.tools.length} tools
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

function ExtensionDetailPanel({
  extension,
  onClose,
}: {
  extension: ExtensionEntry | null;
  onClose: () => void;
}) {
  const sortedTools = [...(extension?.tools ?? [])].sort((a, b) => a.name.localeCompare(b.name));

  const panelTitle = (
    <div className="flex items-center justify-between w-full">
      <span className="text-[26px] font-normal tracking-tight text-neutral-900 dark:text-neutral-100 leading-none">
        {extension?.displayName ?? ""}
      </span>
      <ProtectionBadge
        isProtected={false}
        unprotectedTooltip="Consentry can detect this extension, but it does not currently intercept or review the extension's tool calls."
      />
    </div>
  );

  return (
    <SidePanel open={!!extension} onClose={onClose} title={panelTitle} hideClose>
      {extension ? (
      <div className="space-y-6">
        <div className="space-y-3">
          <Typography
            variant="muted"
            className="leading-relaxed text-neutral-600 dark:text-neutral-400"
          >
            {extension.description}
          </Typography>
          <div className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
            <Typography
              variant="muted"
              className="text-[12px] text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
            >
              Installed
            </Typography>
            <Typography
              variant="muted"
              className="text-[12px] text-neutral-600 dark:text-neutral-400"
            >
              {formatInstalledAt(extension.installedAt)}
            </Typography>

            <Typography
              variant="muted"
              className="text-[12px] text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
            >
              Source
            </Typography>
            <Typography
              variant="muted"
              className="text-[12px] text-neutral-600 dark:text-neutral-400"
            >
              {formatLabel(extension.source)}
            </Typography>

            <Typography
              variant="muted"
              className="text-[12px] text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
            >
              Status
            </Typography>
            <Typography
              variant="muted"
              className="text-[12px] text-neutral-600 dark:text-neutral-400"
            >
              {extension.enabled ? "Enabled" : "Disabled"}
            </Typography>

            <Typography
              variant="muted"
              className="text-[12px] text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
            >
              Evidence
            </Typography>
            <Typography
              variant="muted"
              className="text-[12px] text-neutral-600 dark:text-neutral-400"
            >
              {extension.evidence
                .map((entry) => EVIDENCE_LABELS[entry] ?? formatLabel(entry))
                .join(" • ")}
            </Typography>

            <Typography
              variant="muted"
              className="text-[12px] text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
            >
              Observed calls
            </Typography>
            <Typography
              variant="muted"
              className="text-[12px] text-neutral-600 dark:text-neutral-400"
            >
              {extension.observedCallCount.toLocaleString()}
            </Typography>
          </div>
        </div>

        {extension.allowedDirectories && extension.allowedDirectories.length > 0 && (
          <>
            <Divider />
            <div>
              <Typography variant="small" uppercase className="mb-2">
                Allowed directories
              </Typography>
              <div className="space-y-2">
                {extension.allowedDirectories.map((directory) => (
                  <div
                    key={directory}
                    className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-3 py-2"
                  >
                    <Typography variant="code" className="text-[12px] break-all">
                      {directory}
                    </Typography>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        <Divider />

        <div>
          <div className="flex items-center justify-between mb-1">
            <Typography variant="small" uppercase>
              Tools
            </Typography>
          </div>
          {sortedTools.length === 0 ? (
            <div className="relative overflow-hidden rounded-[20px] border border-neutral-200/80 bg-neutral-50/60 dark:border-neutral-800 dark:bg-neutral-900/40">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-32 opacity-70 [background-size:20px_20px] [background-image:radial-gradient(#c9c1b966_1px,transparent_1px)] dark:[background-image:radial-gradient(#404040_1px,transparent_1px)]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-[linear-gradient(to_bottom,rgba(250,250,249,0.2),rgba(250,250,249,0.92))] dark:bg-[linear-gradient(to_bottom,rgba(23,23,23,0.12),rgba(23,23,23,0.92))]"
              />
              <EmptyState
                size="lg"
                title="No tools found"
                description="This extension has not reported any tools yet."
                className="relative pt-24 pb-8"
              />
            </div>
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
                    {tool.description || "No description provided."}
                  </Typography>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      ) : null}
    </SidePanel>
  );
}

function ExtensionCard({
  extension,
  onClick,
}: {
  extension: ExtensionEntry;
  onClick: () => void;
}) {
  return (
    <Card
      hover
      onClick={onClick}
      className="dark:bg-neutral-900 dark:border-neutral-800 flex flex-col justify-between"
    >
      <div>
        <div className="w-9 h-9 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mb-3">
          <Puzzle
            className="w-[18px] h-[18px] text-neutral-500 dark:text-neutral-400"
            strokeWidth={1.5}
          />
        </div>
        <Typography
          variant="body"
          weight="medium"
          className="text-neutral-900 dark:text-neutral-100 text-sm mb-1"
        >
          {extension.displayName}
        </Typography>
        <Typography
          variant="muted"
          size="sm"
          className="text-xs leading-relaxed line-clamp-2"
        >
          {extension.description}
        </Typography>
      </div>
      <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
        <div className="flex items-center justify-between">
          <ProtectionBadge
            isProtected={false}
            unprotectedTooltip="Consentry can detect this extension, but it does not currently intercept or review the extension's tool calls."
          />
          <Typography variant="muted" size="sm" className="text-xs">
            {extension.tools.length} {extension.tools.length === 1 ? "tool" : "tools"}
          </Typography>
        </div>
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
  const { servers, loading: serversLoading, error: serversError, reload } = useServers();
  const {
    connectors,
    loading: connectorsLoading,
    error: connectorsError,
  } = useConnectors();
  const {
    extensions,
    loading: extensionsLoading,
    error: extensionsError,
  } = useExtensions();
  const [daemonActive, setDaemonActive] = useState<boolean | null>(null);
  const [autoWrapEnabled, setAutoWrapEnabled] = useState(true);
  const [restartPending, setRestartPending] = useState(false);
  const [selectedExtension, setSelectedExtension] = useState<ExtensionEntry | null>(null);

  useImperativeHandle(ref, () => ({ reload }), [reload]);

  useEffect(() => {
    let cancelled = false;

    void api
      .get<DashboardStatus>("/status")
      .then((status) => {
        if (!cancelled) setDaemonActive(status.daemonActive);
      })
      .catch(() => {
        if (!cancelled) setDaemonActive(null);
      });

    void api
      .get<DashboardConfig>("/config")
      .then((config) => {
        if (!cancelled && typeof config.autoWrap === "boolean") {
          setAutoWrapEnabled(config.autoWrap);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const loading = serversLoading || connectorsLoading || extensionsLoading;
  const error = serversError ?? connectorsError ?? extensionsError;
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
      <div className="flex items-center justify-center py-20">
        <Typography variant="muted" size="sm">
          Could not load servers — {error}
        </Typography>
      </div>
    );
  }

  const unprotectedServers = servers.filter((server) => !server.protected).length;
  const localServersEmptyStateDescription = autoWrapEnabled
    ? "Add servers in Claude Desktop and Consentry will detect and protect them automatically."
    : "Add servers in Claude Desktop and they will appear here automatically with protection off until you choose to protect them.";
  const automaticProtectionStatus = autoWrapEnabled ? "ON" : "OFF";
  const localServersHelperText =
    daemonActive === false
      ? "Consentry is not currently watching Claude Desktop, so new server changes may not appear until the daemon is running again."
      : autoWrapEnabled
        ? "Automatic protection is on. Newly detected Claude Desktop servers will be wrapped for you."
        : unprotectedServers > 0
          ? `${unprotectedServers} detected server${unprotectedServers === 1 ? "" : "s"} ${unprotectedServers === 1 ? "is" : "are"} currently unprotected. Open a server card to protect it manually.`
          : "Automatic protection is off. Newly detected Claude Desktop servers will still appear here, but they will stay unprotected until you protect them manually.";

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
          outerPadding="py-0"
          columnPadding="py-0"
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
                  icon={Puzzle}
                  label="Installed extensions"
                  value={extensions.length}
                />
              ),
            },
            {
              content: (
                <StatsCard
                  icon={Globe}
                  label="Remote connectors"
                  value={connectors.length}
                />
              ),
            },
          ]}
        />
      </section>

      {/* Local server cards */}
      <section>
        <Divider className="mb-10" />
        <SectionHeader
          title="Local servers"
          description="These servers run on your machine. With protection on, Consentry reviews their tool calls using your current policy."
          ruled={false}
        />
        <div className="mb-6 flex items-center justify-end">
          <Tooltip content={`${localServersHelperText} This can be adjusted in Settings.`}>
            <div className="inline-flex items-center gap-2 text-right">
              <Typography
                variant="small"
                uppercase
                className="text-[10px] text-neutral-400 dark:text-neutral-600"
              >
                Automatic protection:
              </Typography>
              <Typography
                variant="small"
                uppercase
                className={
                  autoWrapEnabled
                    ? "rounded-[4px] border border-sage-200 bg-sage-50 px-1.5 py-0.5 text-[10px] text-sage-700 dark:border-sage-800 dark:bg-sage-950/60 dark:text-sage-300"
                    : "text-[10px] text-amber-600 dark:text-amber-400"
                }
              >
                {automaticProtectionStatus}
              </Typography>
            </div>
          </Tooltip>
        </div>
        {servers.length === 0 ? (
          <EmptyState
            size="lg"
            title="No local MCP servers found"
            description={localServersEmptyStateDescription}
          />
        ) : (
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
        )}
      </section>

      {/* Installed extension cards */}
      {extensions.length > 0 && (
        <section>
          <Divider className="mb-10" />
          <SectionHeader
            title="Installed extensions"
            description="Discovered from Claude’s extension registry and settings. Consentry can detect these extensions, but does not currently intercept their tool calls."
            ruled={false}
          />
          <div className="grid grid-cols-2 gap-3">
            {extensions.map((extension) => (
              <ExtensionCard
                key={extension.id}
                extension={extension}
                onClick={() => setSelectedExtension(extension)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Remote connector cards */}
      <section>
        <Divider className="mb-10" />
        <SectionHeader
          title="Remote connectors"
          description="These are the remote connectors Consentry knows how to classify and monitor through Claude Code."
          ruled={false}
        />
        <div className="space-y-6">
          <div>
            {connectors.length > 0 && (
              <Typography variant="small" uppercase className="mb-2">
                Your connected connectors
              </Typography>
            )}
            {connectors.length === 0 ? (
              <EmptyState
                size="lg"
                title="No remote connectors detected"
                description="Connect a service through Claude.ai and Consentry will automatically monitor it."
              />
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {connectors.map((connector) => (
                  <ConnectorCard
                    key={connector.id}
                    connector={connector}
                    onClick={() => onConnectorClick?.(connector)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <ExtensionDetailPanel
        extension={selectedExtension}
        onClose={() => setSelectedExtension(null)}
      />
    </div>
  );
});

export default ServersTab;
export { ServerDetailPanel, ConnectorDetailPanel };
export type { ServerEntry };
export type { ConnectorEntry } from "../../hooks/useConnectors";
