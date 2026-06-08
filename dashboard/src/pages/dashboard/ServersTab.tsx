import {
  useState,
  useCallback,
  useEffect,
  useRef,
  forwardRef,
  useImperativeHandle,
  type ForwardedRef,
} from "react";
import { createPortal } from "react-dom";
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
  Globe,
  Mail,
  Calendar,
  MessageSquare,
  Layers,
  Palette,
  Search,
  ChevronDown,
  Bot,
  Check,
  X,
  Pencil,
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
import FixedActionBar from "../../components/ui/FixedActionBar";
import Button from "../../components/ui/Button";
import Modal from "../../components/ui/Modal";
import Tooltip from "../../components/ui/Tooltip";
import {
  formatLabel,
  formatServerName,
  truncateToSentences,
} from "../../lib/utils";
import { api } from "../../lib/api";
import { useServers } from "../../hooks/useServers";
import { useConnectors, type ConnectorEntry } from "../../hooks/useConnectors";
import { useExtensions, type ExtensionEntry } from "../../hooks/useExtensions";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type Source = "registry" | "manual" | "auto-detected";
type ClassifiedBy = "catalog" | "ai" | "unclassified";
type SortMode = "risk" | "alpha";

interface DashboardStatus {
  daemonActive: boolean;
}

interface DashboardConfig {
  autoWrap?: boolean;
}

interface ConnectorDebugState {
  configuredConnectorIds: string[];
  observedConnectorIds: string[];
  mergedConnectorIds: string[];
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
  configSources: string[];
}

const RESTART_REMINDER_DISABLED_STORAGE_KEY =
  "consentry_restart_reminder_disabled";
const RESTART_REMINDER_PENDING_STORAGE_KEY =
  "consentry_restart_reminder_pending";

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function normalizeConnectorDebugState(value: unknown): ConnectorDebugState {
  const debug =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};

  return {
    configuredConnectorIds: asStringArray(debug.configuredConnectorIds),
    observedConnectorIds: asStringArray(debug.observedConnectorIds),
    mergedConnectorIds: asStringArray(debug.mergedConnectorIds),
  };
}

function formatDebugList(values: string[]): string {
  return values.join(", ") || "none";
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
  unclassified: {
    label: "Not yet reviewed",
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
  configured: "Found in client settings",
  extension_settings: "Settings captured",
  extensions_registry: "Installed registry entry",
};
const MCP_SERVER_DOCS_URL =
  "https://docs.anthropic.com/en/docs/claude-code/mcp";
const CONNECTOR_DOCS_URL =
  "https://support.anthropic.com/en/articles/11175166-getting-started-with-custom-integrations-using-remote-mcp";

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
  gmail_native: Mail,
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
  protectedTooltip = "Policy on",
  unprotectedTooltip = "Policy off",
}: {
  isProtected: boolean;
  protectedTooltip?: string;
  unprotectedTooltip?: string;
}) {
  return isProtected ? (
    <Tooltip content={protectedTooltip}>
      <button
        type="button"
        aria-label="Policy on"
        className="inline-flex items-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-300 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-neutral-700 dark:focus-visible:ring-offset-neutral-950"
      >
        <ShieldCheck className="w-4 h-4 text-sage-500" strokeWidth={1} />
      </button>
    </Tooltip>
  ) : (
    <Tooltip content={unprotectedTooltip}>
      <button
        type="button"
        aria-label="Policy off"
        className="inline-flex items-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-300 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-neutral-700 dark:focus-visible:ring-offset-neutral-950"
      >
        <ShieldOff className="w-4 h-4 text-amber-500" strokeWidth={1} />
      </button>
    </Tooltip>
  );
}

// ---------------------------------------------------------------------------
// Server detail panel
// ---------------------------------------------------------------------------

function ServerDetailPanel({
  server,
  agents = [],
  onClose,
  onWrap,
}: {
  server: ServerEntry | null;
  agents?: string[];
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

              {agents.length > 0 && (
                <>
                  <Typography
                    variant="muted"
                    className="text-[12px] text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
                  >
                    Connected agents
                  </Typography>
                  <Typography
                    variant="muted"
                    className="text-[12px] text-neutral-600 dark:text-neutral-400"
                  >
                    {agents.join(" · ")}
                  </Typography>
                </>
              )}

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
                    strokeWidth={1}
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
                          {tool.name}
                        </Typography>
                        <Typography
                          variant="muted"
                          className="text-[13px] text-neutral-600 dark:text-neutral-400 mt-0.5 leading-relaxed"
                        >
                          {truncateToSentences(tool.description)}
                        </Typography>
                      </div>
                      <RiskBadge risk={tool.riskLevel} />
                    </div>
                    {(() => {
                      const cfg =
                        CLASSIFIED_CONFIG[tool.classifiedBy as ClassifiedBy] ??
                        CLASSIFIED_CONFIG.unclassified;
                      const CfgIcon = cfg.icon;
                      return (
                        <div className="flex items-center gap-1 mt-1.5">
                          <CfgIcon
                            className={`w-3 h-3 flex-shrink-0 ${cfg.iconClass}`}
                            strokeWidth={1}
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
  agents = [],
  onClose,
  onRename,
}: {
  connector: ConnectorEntry | null;
  agents?: string[];
  onClose: () => void;
  onRename?: (id: string, alias: string) => Promise<void>;
}) {
  const [sort, setSort] = useState<SortMode>("risk");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Reset the editor whenever a different connector is opened.
  useEffect(() => {
    setEditing(false);
    setDraft(connector?.alias ?? "");
  }, [connector?.id, connector?.alias]);

  useEffect(() => {
    if (editing) nameInputRef.current?.focus();
  }, [editing]);

  const sortedTools = [...(connector?.tools ?? [])].sort((a, b) => {
    const aLevel = riskLevelFromCatalog(a.riskType, a.riskSubtype);
    const bLevel = riskLevelFromCatalog(b.riskType, b.riskSubtype);
    if (sort === "alpha") return a.name.localeCompare(b.name);
    return RISK_ORDER.indexOf(aLevel) - RISK_ORDER.indexOf(bLevel);
  });

  const saveName = async () => {
    if (!connector || !onRename || saving) return;
    setSaving(true);
    try {
      await onRename(connector.id, draft);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };
  const cancelName = () => {
    setDraft(connector?.alias ?? "");
    setEditing(false);
  };
  const onNameKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") void saveName();
    if (e.key === "Escape") cancelName();
  };

  // Editor for the connector display name — lives in the panel body (a
  // "Display name" row), mirroring the agent detail panel, so the header stays
  // a stable, non-shifting title.
  const displayNameEditor =
    editing && onRename ? (
      <div className="flex items-center gap-1.5">
        <input
          ref={nameInputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onNameKeyDown}
          placeholder={connector?.displayName ?? ""}
          className="w-full min-w-0 rounded border border-neutral-300 bg-white px-2 py-0.5 text-[14px] text-neutral-900 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
        />
        <button
          onClick={() => void saveName()}
          disabled={saving}
          className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded text-emerald-600 transition-colors hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
          aria-label="Save name"
        >
          <Check className="h-3 w-3" strokeWidth={2} />
        </button>
        <button
          onClick={cancelName}
          className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600 dark:hover:bg-neutral-800"
          aria-label="Cancel rename"
        >
          <X className="h-3 w-3" strokeWidth={1.5} />
        </button>
      </div>
    ) : (
      <button
        onClick={() => onRename && setEditing(true)}
        className="flex items-center gap-1.5 text-left"
        aria-label="Edit display name"
      >
        <span className="text-[14px] text-neutral-700 dark:text-neutral-300">
          {connector?.displayName ?? ""}
        </span>
        {onRename && (
          <Pencil
            className="h-3 w-3 flex-shrink-0 text-neutral-400 dark:text-neutral-500"
            strokeWidth={1.5}
          />
        )}
      </button>
    );

  const panelTitle = (
    <div className="flex items-center justify-between w-full gap-3">
      <span className="text-[26px] font-normal tracking-tight text-neutral-900 dark:text-neutral-100 leading-tight break-words">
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
            <div className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 items-center">
              {onRename && (
                <>
                  <Typography
                    variant="muted"
                    className="text-[12px] text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
                  >
                    Display name
                  </Typography>
                  {displayNameEditor}
                </>
              )}

              {onRename && connector.alias && (
                <>
                  <Typography
                    variant="muted"
                    className="text-[12px] text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
                  >
                    Internal ID
                  </Typography>
                  <Typography
                    variant="muted"
                    className="text-[12px] text-neutral-500 dark:text-neutral-500 break-all"
                  >
                    {connector.id}
                  </Typography>
                </>
              )}

              {agents.length > 0 && (
                <>
                  <Typography
                    variant="muted"
                    className="text-[12px] text-neutral-400 dark:text-neutral-600 whitespace-nowrap"
                  >
                    Connected agents
                  </Typography>
                  <Typography
                    variant="muted"
                    className="text-[12px] text-neutral-600 dark:text-neutral-400"
                  >
                    {agents.join(" · ")}
                  </Typography>
                </>
              )}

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
                {connector.source === "activity"
                  ? "Observed in AI client activity"
                  : "Detected from AI client's connected services state"}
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
            {connector.evidence.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {connector.evidence.map((item) => (
                  <span
                    key={item}
                    className="rounded-[4px] border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300"
                  >
                    {EVIDENCE_LABELS[item] ?? item}
                  </span>
                ))}
              </div>
            )}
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
                          {tool.name}
                        </Typography>
                        <Typography
                          variant="muted"
                          className="text-[13px] text-neutral-600 dark:text-neutral-400 mt-0.5 leading-relaxed"
                        >
                          {truncateToSentences(tool.description)}
                        </Typography>
                      </div>
                      <RiskBadge risk={level} />
                    </div>
                    <div className="flex items-center gap-1 mt-1.5">
                      <CfgIcon
                        className={`w-3 h-3 flex-shrink-0 ${cfg.iconClass}`}
                        strokeWidth={1}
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

const MAX_VISIBLE_AGENTS = 4;
const AVATAR_SIZE = "w-6 h-6";

function AgentAvatarStack({
  agents,
  agentIcons,
}: {
  agents: string[];
  agentIcons: Record<string, string | null>;
}) {
  if (agents.length === 0) return null;
  const visible = agents.slice(0, MAX_VISIBLE_AGENTS);
  const overflow = agents.length - visible.length;
  const overflowNames = agents.slice(MAX_VISIBLE_AGENTS).join(" · ");

  return (
    <div className="flex items-center">
      {visible.map((name, i) => {
        const icon = agentIcons[name] ?? null;
        return (
          <Tooltip key={name} content={name}>
            <div
              style={{
                zIndex: visible.length - i,
                animationDelay: `${i * 80}ms`,
              }}
              className={`${AVATAR_SIZE} rounded-[4px] border border-neutral-100 dark:border-neutral-700 bg-white dark:bg-neutral-900 flex items-center justify-center flex-shrink-0 relative animate-[fade-in_0.3s_ease-out_both] ${i > 0 ? "-ml-1.5" : ""}`}
            >
              {icon ? (
                <img
                  src={icon}
                  alt={name}
                  className="w-full h-full object-cover p-1"
                />
              ) : (
                <Bot
                  className="w-3 h-3 text-neutral-400 dark:text-neutral-500"
                  strokeWidth={1}
                />
              )}
            </div>
          </Tooltip>
        );
      })}
      {overflow > 0 && (
        <Tooltip content={overflowNames}>
          <div
            className={`${AVATAR_SIZE} rounded-[4px] border-2 border-white dark:border-neutral-900 bg-neutral-200 dark:bg-neutral-700 flex items-center justify-center flex-shrink-0 -ml-1.5`}
          >
            <span className="text-[9px] font-medium text-neutral-500 dark:text-neutral-400">
              +{overflow}
            </span>
          </div>
        </Tooltip>
      )}
    </div>
  );
}

function ConnectorCard({
  connector,
  agents = [],
  agentIcons = {},
  onClick,
}: {
  connector: ConnectorEntry;
  agents?: string[];
  agentIcons?: Record<string, string | null>;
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
        <div className="flex items-start justify-between mb-3">
          <div className="w-9 h-9 rounded-[4px] bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center">
            <Icon
              className="w-[18px] h-[18px] text-neutral-500 dark:text-neutral-400"
              strokeWidth={1}
            />
          </div>
          <AgentAvatarStack agents={agents} agentIcons={agentIcons} />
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
            {connector.tools.length}{" "}
            {connector.tools.length === 1 ? "tool" : "tools"}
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
  agents = [],
  agentIcons = {},
  onClick,
  onWrap,
}: {
  server: ServerEntry;
  agents?: string[];
  agentIcons?: Record<string, string | null>;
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
        <div className="flex items-start justify-between mb-3">
          <div className="w-9 h-9 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center">
            <Icon
              className="w-[18px] h-[18px] text-neutral-500 dark:text-neutral-400"
              strokeWidth={1}
            />
          </div>
          <AgentAvatarStack agents={agents} agentIcons={agentIcons} />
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
            {server.tools.length} {server.tools.length === 1 ? "tool" : "tools"}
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
  const sortedTools = [...(extension?.tools ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name),
  );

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
    <SidePanel
      open={!!extension}
      onClose={onClose}
      title={panelTitle}
      hideClose
    >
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

          {extension.allowedDirectories &&
            extension.allowedDirectories.length > 0 && (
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
                        <Typography
                          variant="code"
                          className="text-[12px] break-all"
                        >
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
                      {tool.name}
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
  const {
    servers,
    loading: serversLoading,
    error: serversError,
    reload,
  } = useServers();
  const {
    connectors,
    loading: connectorsLoading,
    error: connectorsError,
    reload: reloadConnectors,
  } = useConnectors();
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
  const { loading: extensionsLoading, error: extensionsError } =
    useExtensions();
  const [daemonActive, setDaemonActive] = useState<boolean | null>(null);
  const [autoWrapEnabled, setAutoWrapEnabled] = useState(true);
  const [syncingServers, setSyncingServers] = useState(false);
  const [syncingConnectors, setSyncingConnectors] = useState(false);
  const [setupHelpOpen, setSetupHelpOpen] = useState(false);
  const [connectorDebug, setConnectorDebug] =
    useState<ConnectorDebugState | null>(null);
  const [restartReminderDisabled, setRestartReminderDisabled] =
    useState<boolean>(() => {
      if (typeof window === "undefined") return false;
      return (
        window.localStorage.getItem(RESTART_REMINDER_DISABLED_STORAGE_KEY) ===
        "true"
      );
    });
  const [restartPending, setRestartPending] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return (
      window.sessionStorage.getItem(RESTART_REMINDER_PENDING_STORAGE_KEY) ===
      "true"
    );
  });
  const [selectedExtension, setSelectedExtension] =
    useState<ExtensionEntry | null>(null);
  const [localServerSearch, setLocalServerSearch] = useState("");
  const [interceptedSearch, setInterceptedSearch] = useState("");
  const [nonInterceptedOpen, setNonInterceptedOpen] = useState(false);
  const [localServerScrolled, setLocalServerScrolled] = useState(false);
  const localServerScrollRef = useRef<HTMLDivElement>(null);
  const [interceptedScrolled, setInterceptedScrolled] = useState(false);
  const interceptedScrollRef = useRef<HTMLDivElement>(null);

  useImperativeHandle(
    ref,
    () => ({
      reload: async () => {
        await Promise.all([reload(), reloadConnectors()]);
      },
    }),
    [reload, reloadConnectors],
  );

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

  useEffect(() => {
    if (!restartPending || restartReminderDisabled) return;
    const timeout = window.setTimeout(() => setRestartPending(false), 6000);
    return () => window.clearTimeout(timeout);
  }, [restartPending, restartReminderDisabled]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (restartPending) {
      window.sessionStorage.setItem(
        RESTART_REMINDER_PENDING_STORAGE_KEY,
        "true",
      );
    } else {
      window.sessionStorage.removeItem(RESTART_REMINDER_PENDING_STORAGE_KEY);
    }
  }, [restartPending]);

  const loading = serversLoading || connectorsLoading || extensionsLoading;
  const error = serversError ?? connectorsError ?? extensionsError;
  const triggerRestartReminder = useCallback(() => {
    if (restartReminderDisabled) return;
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(
        RESTART_REMINDER_PENDING_STORAGE_KEY,
        "true",
      );
    }
    setRestartPending(true);
  }, [restartReminderDisabled]);

  const handleWrap = useCallback(
    async (name: string) => {
      await api.post<{ protected: boolean; restartRequired: boolean }>(
        `/servers/${name}/wrap`,
      );
      triggerRestartReminder();
      await reload();
    },
    [reload, triggerRestartReminder],
  );

  const handleSyncServers = useCallback(async () => {
    setSyncingServers(true);
    try {
      const result = await api.post<{
        wrapped: string[];
        alreadyWrapped: string[];
        restartRequired: boolean;
      }>("/servers/sync");
      if (result.restartRequired) {
        triggerRestartReminder();
      }
      await reload();
    } finally {
      setSyncingServers(false);
    }
  }, [reload, triggerRestartReminder]);

  const handleSyncConnectors = useCallback(async () => {
    setSyncingConnectors(true);
    try {
      await reloadConnectors();
      const debug = await api.get<ConnectorDebugState>("/connectors/debug");
      setConnectorDebug(normalizeConnectorDebugState(debug));
    } finally {
      setSyncingConnectors(false);
    }
  }, [reloadConnectors]);

  const handleDisableRestartReminder = useCallback(() => {
    setRestartReminderDisabled(true);
    window.localStorage.setItem(RESTART_REMINDER_DISABLED_STORAGE_KEY, "true");
    window.sessionStorage.removeItem(RESTART_REMINDER_PENDING_STORAGE_KEY);
    setRestartPending(false);
  }, []);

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

  const unprotectedServers = servers.filter(
    (server) => !server.protected,
  ).length;
  const localServersEmptyStateDescription = autoWrapEnabled ? (
    <ol className="mx-auto max-w-[275px] list-decimal space-y-1 pl-5 text-left">
      <li>Add an MCP server in an AI client like Claude Desktop.</li>
      <li>
        Click <strong>Scan for servers</strong> to detect and wrap it.
      </li>
      <li>Restart your AI client to apply the change.</li>
    </ol>
  ) : (
    <ol className="mx-auto max-w-[275px] list-decimal space-y-1 pl-5 text-left">
      <li>Add an MCP server in an AI client like Claude Desktop.</li>
      <li>
        Click <strong>Scan for servers</strong> to detect it here.
      </li>
      <li>Restart your AI client if Consentry wraps a newly found server.</li>
    </ol>
  );
  const automaticProtectionStatus = autoWrapEnabled ? "ON" : "OFF";
  const localServersHelperText =
    daemonActive === false
      ? "Consentry is not currently watching your AI client config, so new server changes may not appear until the daemon is running again."
      : autoWrapEnabled
        ? "Automatic protection is on. Newly detected Claude Desktop servers will be wrapped for you."
        : unprotectedServers > 0
          ? `${unprotectedServers} detected server${unprotectedServers === 1 ? "" : "s"} ${unprotectedServers === 1 ? "is" : "are"} currently unprotected. Open a server card to protect it manually.`
          : "Automatic protection is off. Newly detected servers will still appear here, but they will stay unprotected until you protect them manually.";

  return (
    <div className="space-y-5 md:space-y-10">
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
                  icon={Package}
                  label="Total tools"
                  value={
                    servers.reduce((sum, s) => sum + s.tools.length, 0) +
                    connectors.reduce((sum, c) => sum + c.tools.length, 0)
                  }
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
        <Divider className="mb-8 md:mb-10" />
        <SectionHeader
          title="Local servers"
          description="These servers run on your machine. With protection on, Consentry reviews their tool calls using your current policy."
          ruled={false}
        />
        {servers.length === 0 ? (
          <EmptyState
            size="lg"
            title="No local MCP servers found"
            description={localServersEmptyStateDescription}
            action={
              <a
                href={MCP_SERVER_DOCS_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button variant="secondary" size="sm" icon={ExternalLink}>
                  Learn how to add servers
                </Button>
              </a>
            }
          />
        ) : (
          (() => {
            const q = localServerSearch.trim().toLowerCase();
            const filtered = q
              ? servers.filter(
                  (s) =>
                    formatServerName(s.name).toLowerCase().includes(q) ||
                    s.name.toLowerCase().includes(q),
                )
              : servers;
            return (
              <div>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div className="relative w-48">
                    <Search
                      className="pointer-events-none absolute right-1 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"
                      strokeWidth={1}
                    />
                    <input
                      type="search"
                      placeholder="Search…"
                      value={localServerSearch}
                      onChange={(e) => setLocalServerSearch(e.target.value)}
                      className="h-9 w-full border-0 border-b border-neutral-200 bg-transparent pl-1 pr-7 text-[13px] text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-400 focus:outline-none focus:ring-0 dark:border-neutral-800 dark:text-neutral-100"
                    />
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={syncingServers}
                    onClick={handleSyncServers}
                  >
                    {syncingServers ? "Scanning…" : "Scan for servers"}
                  </Button>
                </div>
                {filtered.length === 0 ? (
                  <EmptyState
                    title="No matches"
                    description={`No local servers match "${localServerSearch}".`}
                  />
                ) : (
                  <div className="relative">
                    <div
                      ref={localServerScrollRef}
                      className="max-h-[645px] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                      onScroll={(e) =>
                        setLocalServerScrolled(e.currentTarget.scrollTop > 0)
                      }
                    >
                      <div className="grid grid-cols-2 sm:grid-cols-2 gap-3 pb-4">
                        {filtered.map((server) => (
                          <ServerCard
                            key={server.id}
                            server={server}
                            agents={serverAgents[server.id] ?? []}
                            agentIcons={agentIconMap}
                            onClick={() => onServerClick?.(server)}
                            onWrap={handleWrap}
                          />
                        ))}
                      </div>
                    </div>
                    <div
                      className={`pointer-events-none absolute inset-x-0 top-0 h-4 bg-gradient-to-t from-transparent via-[#F7F7F7]/70 to-[#F7F7F7] dark:via-neutral-950/70 dark:to-neutral-950 transition-opacity duration-200 ${localServerScrolled ? "opacity-100" : "opacity-0"}`}
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-b from-transparent via-[#F7F7F7]/70 to-[#F7F7F7] dark:via-neutral-950/70 dark:to-neutral-950" />
                  </div>
                )}
                <Divider className="mb-1 mt-1 bg-neutral-100 dark:bg-neutral-800" />
                <div className="flex items-center justify-between gap-3">
                  <Tooltip
                    content={`${localServersHelperText} This can be adjusted in Settings.`}
                  >
                    <div className="inline-flex items-center gap-2">
                      <Typography
                        variant="small"
                        uppercase
                        className="pl-2 text-[10px] text-neutral-400 dark:text-neutral-600"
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
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSetupHelpOpen(true)}
                    className="hover:underline underline-offset-4"
                  >
                    Setup reminder
                  </Button>
                </div>
              </div>
            );
          })()
        )}
      </section>

      {/* Installed extension cards — hidden: extensions can’t be intercepted, surfacing them adds no value */}
      {/* {extensions.length > 0 && (
        <section>
          <Divider className="mb-8 md:mb-10" />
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
      )} */}

      {/* Remote connector cards */}
      <section>
        <Divider className="mb-8 md:mb-10" />
        <SectionHeader
          title="Remote connectors"
          description="Remote connectors Consentry has detected — from hook-compatible AI clients (intercepted) or web-based AI clients (not intercepted)."
          ruled={false}
        />
        {connectorDebug && (
          <div className="mb-4 rounded-[8px] border border-neutral-200 bg-white/80 px-3 py-2 text-[12px] text-neutral-600 backdrop-blur-sm dark:border-neutral-800 dark:bg-neutral-900/80 dark:text-neutral-300">
            Connector debug: configured [
            {formatDebugList(connectorDebug.configuredConnectorIds)}], observed
            [{formatDebugList(connectorDebug.observedConnectorIds)}], merged [
            {formatDebugList(connectorDebug.mergedConnectorIds)}].
          </div>
        )}
        <div className="space-y-0">
          {/* Intercepted connectors — Claude Code hook traffic */}
          {(() => {
            const observed = connectors.filter((c) => c.source === "activity");
            const q = interceptedSearch.trim().toLowerCase();
            const filtered = q
              ? observed.filter(
                  (c) =>
                    c.displayName.toLowerCase().includes(q) ||
                    c.id.toLowerCase().includes(q),
                )
              : observed;
            return (
              <div>
                {/* Title row */}
                <div className="mt-8 md:mt-0 mb-4">
                  <Typography variant="small" uppercase>
                    Intercepted connectors
                  </Typography>
                </div>
                {/* Search + scan row */}
                {observed.length > 0 && (
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div className="relative w-48">
                      <Search
                        className="pointer-events-none absolute right-1 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"
                        strokeWidth={1}
                      />
                      <input
                        type="search"
                        placeholder="Search…"
                        value={interceptedSearch}
                        onChange={(e) => setInterceptedSearch(e.target.value)}
                        className="h-9 w-full border-0 border-b border-neutral-200 bg-transparent pl-1 pr-7 text-[13px] text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-400 focus:outline-none focus:ring-0 dark:border-neutral-800 dark:text-neutral-100"
                      />
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={syncingConnectors}
                      onClick={handleSyncConnectors}
                    >
                      {syncingConnectors ? "Scanning…" : "Scan for connectors"}
                    </Button>
                  </div>
                )}
                {observed.length === 0 && connectors.length === 0 ? (
                  <EmptyState
                    size="lg"
                    title="No remote connectors detected"
                    description="Use a connector in a hook-compatible AI client, or trigger it in a web-based AI client, and Consentry will surface it here when it can detect the service."
                    action={
                      <a
                        href={CONNECTOR_DOCS_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-[4px] border border-neutral-200 bg-white px-3 py-1.5 text-[13px] text-neutral-700 transition-colors hover:bg-neutral-50 hover:text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
                      >
                        Learn how to connect a service
                        <ExternalLink className="h-3.5 w-3.5" strokeWidth={1} />
                      </a>
                    }
                  />
                ) : observed.length === 0 ? (
                  <EmptyState
                    title="No intercepted connectors"
                    description="When you use a remote connector via a hook-compatible AI client, Consentry will pick it up here."
                  />
                ) : filtered.length === 0 ? (
                  <EmptyState
                    title="No matches"
                    description={`No intercepted connectors match "${interceptedSearch}".`}
                  />
                ) : (
                  <div className="relative">
                    <div
                      ref={interceptedScrollRef}
                      className="max-h-[600px] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                      onScroll={(e) =>
                        setInterceptedScrolled(e.currentTarget.scrollTop > 0)
                      }
                    >
                      <div className="grid grid-cols-2 gap-3 pb-4">
                        {filtered.map((connector) => (
                          <ConnectorCard
                            key={connector.id}
                            connector={connector}
                            agents={serverAgents[connector.id] ?? []}
                            agentIcons={agentIconMap}
                            onClick={() => onConnectorClick?.(connector)}
                          />
                        ))}
                      </div>
                    </div>
                    <div
                      className={`pointer-events-none absolute inset-x-0 top-0 h-4 bg-gradient-to-t from-transparent via-[#F7F7F7]/70 to-[#F7F7F7] dark:via-neutral-950/70 dark:to-neutral-950 transition-opacity duration-200 ${interceptedScrolled ? "opacity-100" : "opacity-0"}`}
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-b from-transparent via-[#F7F7F7]/70 to-[#F7F7F7] dark:via-neutral-950/70 dark:to-neutral-950" />
                  </div>
                )}
              </div>
            );
          })()}

          {/* Non-intercepted connections — Claude chat / claude.ai */}
          {(() => {
            const chatOnly = connectors.filter(
              (c) => c.source === "configured",
            );
            if (chatOnly.length === 0) return null;
            return (
              <div className="pt-3 md:pt-8">
                <div>
                  <button
                    type="button"
                    onClick={() => setNonInterceptedOpen((v) => !v)}
                    className="flex w-full items-center justify-between py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-300 focus-visible:ring-offset-1 dark:focus-visible:ring-neutral-700"
                  >
                    <Typography variant="small" uppercase as="span">
                      Non-intercepted connections
                    </Typography>
                    <ChevronDown
                      className={`h-4 w-4 text-neutral-400 dark:text-neutral-600 transition-transform duration-200 ${nonInterceptedOpen ? "rotate-180" : ""}`}
                      strokeWidth={1}
                    />
                  </button>
                  <div
                    className={`grid transition-[grid-template-rows] duration-200 ease-out ${nonInterceptedOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
                  >
                    <div className="overflow-hidden">
                      <div className="pt-4 space-y-4">
                        <Typography variant="muted" size="sm">
                          These services are connected to an AI client, but
                          their calls run on the provider's servers. Consentry
                          cannot intercept them.
                        </Typography>
                        <div className="grid grid-cols-2 gap-3">
                          {chatOnly.map((connector) => (
                            <ConnectorCard
                              key={connector.id}
                              connector={{ ...connector, hookActive: false }}
                              agents={serverAgents[connector.id] ?? []}
                              agentIcons={agentIconMap}
                              onClick={() => onConnectorClick?.(connector)}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </section>

      <ExtensionDetailPanel
        extension={selectedExtension}
        onClose={() => setSelectedExtension(null)}
      />
      <Modal
        open={setupHelpOpen}
        onClose={() => setSetupHelpOpen(false)}
        title="Local Server Setup"
        size="sm"
      >
        <div className="space-y-4">
          <Typography variant="muted" className="leading-relaxed">
            If a local MCP server is not showing up yet, these are the two
            things to double-check.
          </Typography>
          <ol className=" list-decimal space-y-2 pl-5 text-left text-[13px] text-neutral-700 dark:text-neutral-300">
            <li>Add the MCP server in your AI client's settings.</li>
            <li>
              After you click <strong>Scan for servers</strong>, restart your AI
              client so the change is applied.
            </li>
          </ol>
        </div>
      </Modal>
      {restartPending &&
      !restartReminderDisabled &&
      typeof document !== "undefined"
        ? createPortal(
            <FixedActionBar
              title="Restart your AI client"
              description="A local server change needs your AI client to restart before the update is applied."
              maxWidthClassName="max-w-[624px]"
              zIndexClassName="z-[320]"
              actions={
                <>
                  <button
                    onClick={handleDisableRestartReminder}
                    className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300 disabled:opacity-40 transition-colors"
                  >
                    Don’t remind me again
                  </button>
                  <button
                    onClick={() => setRestartPending(false)}
                    className="px-4 py-2 rounded-lg bg-neutral-900 dark:bg-neutral-100 text-[13px] text-white dark:text-neutral-900 hover:bg-neutral-700 dark:hover:bg-neutral-300 transition-colors"
                  >
                    Dismiss
                  </button>
                </>
              }
            />,
            document.body,
          )
        : null}
    </div>
  );
});

export default ServersTab;
export { ServerDetailPanel, ConnectorDetailPanel };
export type { ServerEntry };
export type { ConnectorEntry } from "../../hooks/useConnectors";
