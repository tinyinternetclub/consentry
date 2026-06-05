import {
  useEffect,
  useState,
  useMemo,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  Monitor,
  Terminal,
  Server,
  Globe,
  Info,
  Cpu,
  ChevronDown,
} from "lucide-react";
import type { OnboardingState } from "../OnboardingWizard";
import StepContainer from "../../../components/ui/StepContainer";
import SectionHeader from "../../../components/ui/SectionHeader";
import { Typography } from "../../../components/ui/Typography";
import { useServers } from "../../../hooks/useServers";
import { useConnectors } from "../../../hooks/useConnectors";
import { useDetectedClients } from "../../../hooks/useDetectedClients";
import { api } from "../../../lib/api";
import { cn } from "../../../lib/utils";

interface Props {
  state: OnboardingState;
}

type SurfaceKey =
  | "claude-desktop"
  | "claude-code"
  | "openclaw"
  | "picoclaw"
  | "zeroclaw";

const PANEL_BASE_DELAY_MS = 130;
const PANEL_ROW_STAGGER_MS = 120;
const PANEL_ROW_DETAIL_OFFSET_MS = 60;

function useStaggeredVisibility(
  length: number,
  startDelayMs = PANEL_BASE_DELAY_MS,
) {
  const [visibleCount, setVisibleCount] = useState(0);

  useEffect(() => {
    setVisibleCount(0);

    if (length === 0) {
      return;
    }

    const timers: number[] = [];

    for (let index = 0; index < length; index += 1) {
      timers.push(
        window.setTimeout(
          () => {
            setVisibleCount((current) => Math.max(current, index + 1));
          },
          startDelayMs + index * PANEL_ROW_STAGGER_MS,
        ),
      );
    }

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [length, startDelayMs]);

  return visibleCount;
}

function getRevealStyle(delayMs: number): CSSProperties {
  return {
    ["--reveal-delay" as string]: `${delayMs}ms`,
  };
}

function AnimatedPanelRow({
  visible,
  delayMs,
  children,
}: {
  visible: boolean;
  delayMs: number;
  children: ReactNode;
}) {
  return (
    <div
      className="overflow-hidden transition-[max-height,opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
      style={{
        maxHeight: visible ? "5.5rem" : "0rem",
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0)" : "translateY(6px)",
        transitionDelay: `${delayMs}ms`,
      }}
    >
      {children}
    </div>
  );
}

function AnimatedRowDetail({
  visible,
  delayMs,
  className,
  children,
}: {
  visible: boolean;
  delayMs: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0)" : "translateY(4px)",
        transitionProperty: "opacity, transform",
        transitionDuration: "320ms",
        transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)",
        transitionDelay: `${delayMs}ms`,
      }}
    >
      {children}
    </div>
  );
}

function AnimatedSurfaceList<T>({
  items,
  loading,
  emptyMessage,
  title,
  description,
  renderItem,
  accent = false,
}: {
  items: T[];
  loading: boolean;
  emptyMessage: ReactNode;
  title: string;
  description?: ReactNode;
  renderItem: (item: T, visible: boolean) => ReactNode;
  accent?: boolean;
}) {
  const visibleCount = useStaggeredVisibility(items.length);

  return (
    <div className="space-y-3">
      <div className="onboarding-reveal" style={getRevealStyle(0)}>
        <Typography
          variant="small"
          uppercase
          className="mb-3 tracking-wider text-neutral-800 dark:text-neutral-200"
        >
          {title}
        </Typography>
        {description ? (
          <Typography variant="muted" size="sm">
            {description}
          </Typography>
        ) : null}
      </div>

      <div
        className={cn(
          "rounded-[4px] overflow-hidden",
          accent
            ? "border border-sage-200 bg-white dark:border-sage-700 dark:bg-neutral-900"
            : "border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900",
        )}
      >
        {loading ? (
          <div
            className="px-4 py-3 onboarding-reveal"
            style={getRevealStyle(PANEL_BASE_DELAY_MS)}
          >
            <Typography variant="muted" size="sm">
              Scanning…
            </Typography>
          </div>
        ) : items.length === 0 ? (
          <div
            className="px-4 py-3 onboarding-reveal"
            style={getRevealStyle(PANEL_BASE_DELAY_MS)}
          >
            <Typography variant="muted" size="sm">
              {emptyMessage}
            </Typography>
          </div>
        ) : (
          items.map((item, index) => {
            const visible = index < visibleCount;
            const rowDelayMs = index * PANEL_ROW_STAGGER_MS;

            return (
              <AnimatedPanelRow
                key={index}
                visible={visible}
                delayMs={rowDelayMs}
              >
                <div
                  className={cn(
                    "px-4 py-3 flex items-center gap-3",
                    index > 0 &&
                      (accent
                        ? "border-t border-sage-100 dark:border-sage-800/70"
                        : "border-t border-neutral-100 dark:border-neutral-800"),
                  )}
                >
                  {renderItem(item, visible)}
                </div>
              </AnimatedPanelRow>
            );
          })
        )}
      </div>
    </div>
  );
}

function AgentServerGroup({
  agentName,
  servers,
  showAgentLabel,
  accent = false,
}: {
  agentName: string;
  servers: { id: string; name: string; command: string; args: string[] }[];
  showAgentLabel: boolean;
  accent?: boolean;
}) {
  const visibleCount = useStaggeredVisibility(servers.length);

  return (
    <div className="space-y-1.5">
      {showAgentLabel && (
        <Typography
          variant="muted"
          size="sm"
          className="text-[11px] uppercase tracking-wider text-neutral-700 dark:text-neutral-300 px-0.5"
        >
          {agentName}
        </Typography>
      )}
      <div
        className={cn(
          "rounded-[4px] overflow-hidden",
          accent
            ? "border border-sage-200 bg-white dark:border-sage-700 dark:bg-neutral-900"
            : "border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900",
        )}
      >
        {servers.map((server, index) => {
          const visible = index < visibleCount;
          const rowDelayMs = index * PANEL_ROW_STAGGER_MS;
          return (
            <AnimatedPanelRow
              key={server.id}
              visible={visible}
              delayMs={rowDelayMs}
            >
              <div
                className={cn(
                  "px-4 py-3 flex items-center gap-3",
                  index > 0 &&
                    (accent
                      ? "border-t border-sage-100 dark:border-sage-800/70"
                      : "border-t border-neutral-100 dark:border-neutral-800"),
                )}
              >
                <Server
                  className="w-4 h-4 text-neutral-400 dark:text-neutral-500 flex-shrink-0"
                  strokeWidth={1.5}
                />
                <div className="flex-1 min-w-0">
                  <AnimatedRowDetail visible={visible} delayMs={20}>
                    <Typography
                      variant="body"
                      weight="medium"
                      as="p"
                      className="text-sm"
                    >
                      {server.name}
                    </Typography>
                  </AnimatedRowDetail>
                  <AnimatedRowDetail
                    visible={visible}
                    delayMs={PANEL_ROW_DETAIL_OFFSET_MS}
                  >
                    <Typography
                      variant="muted"
                      size="sm"
                      as="p"
                      className="font-mono truncate"
                    >
                      {server.command}
                      {server.args.length > 0
                        ? ` ${server.args.join(" ")}`
                        : ""}
                    </Typography>
                  </AnimatedRowDetail>
                </div>
              </div>
            </AnimatedPanelRow>
          );
        })}
      </div>
    </div>
  );
}

function SurfaceAccordionItem({
  title,
  icon: Icon,
  description,
  countLabel,
  expanded,
  onToggle,
  children,
}: {
  title: string;
  icon: typeof Monitor;
  description: ReactNode;
  countLabel: string;
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-[4px] border transition-colors",
        expanded
          ? "border-sage-300 bg-sage-50 dark:border-sage-600 dark:bg-sage-900/20"
          : "border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-950",
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-start gap-4 px-5 py-5 text-left"
      >
        <div
          className={cn(
            "mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[4px]",
            expanded
              ? "bg-sage-200 text-sage-700 dark:bg-sage-700 dark:text-sage-100"
              : "bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400",
          )}
        >
          <Icon className="h-4.5 w-4.5 p-0.5" strokeWidth={1} />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <Typography
                variant="body"
                weight="medium"
                as="span"
                className="pt-0.5 text-[15px] text-neutral-900 dark:text-neutral-100"
              >
                {title}
              </Typography>
              <span
                className={cn(
                  "mt-0.5 rounded-[4px] px-2 py-0.5 text-[10.5px]",
                  expanded
                    ? "bg-sage-100 text-sage-700 dark:bg-sage-800/70 dark:text-sage-100"
                    : "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-400",
                )}
              >
                {countLabel}
              </span>
            </div>
            <ChevronDown
              className={cn(
                "h-4 w-4 flex-shrink-0 text-neutral-400 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] dark:text-neutral-500",
                expanded && "rotate-180",
              )}
              strokeWidth={1.5}
            />
          </div>
          <Typography
            variant="muted"
            size="sm"
            className="pr-8 leading-relaxed"
          >
            {description}
          </Typography>
        </div>
      </button>

      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="overflow-hidden">
          <div
            className={cn(
              "px-5 py-5",
              expanded
                ? "border-t border-sage-200 dark:border-sage-700"
                : "border-t border-neutral-200 dark:border-neutral-800",
            )}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ImportConfigStep({}: Props) {
  const { servers, loading: serversLoading } = useServers();
  const { connectors, loading: connectorsLoading } = useConnectors();
  const { detected: detectedClients } = useDetectedClients();
  const [serverAgents, setServerAgents] = useState<Record<string, string[]>>(
    {},
  );
  const [expandedSurface, setExpandedSurface] =
    useState<SurfaceKey>("claude-desktop");

  useEffect(() => {
    api
      .get<Record<string, string[]>>("/servers/agents")
      .then(setServerAgents)
      .catch(() => setServerAgents({}));
  }, []);

  const claudeDesktopServers = useMemo(
    () =>
      servers.filter((s) => s.configSources.includes("claude_desktop_config")),
    [servers],
  );
  const openClawServers = useMemo(
    () => servers.filter((s) => s.configSources.includes("openclaw_config")),
    [servers],
  );
  const picoClawServers = useMemo(
    () => servers.filter((s) => s.configSources.includes("picoclaw_config")),
    [servers],
  );
  const zeroClawServers = useMemo(
    () => servers.filter((s) => s.configSources.includes("zeroclaw_config")),
    [servers],
  );

  const agentGroups = useMemo(() => {
    const map = new Map<string, typeof servers>();
    for (const server of claudeDesktopServers) {
      const agentNames = serverAgents[server.id] ?? [];
      const key = agentNames.length > 0 ? agentNames[0] : "Unassigned";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(server);
    }
    return [...map.entries()];
  }, [claudeDesktopServers, serverAgents]);

  const openclawDetected = detectedClients.openClaw;
  const hasMultipleAgents =
    agentGroups.length > 1 ||
    (agentGroups.length === 1 && agentGroups[0][0] !== "Unassigned");

  const surfaceCountLabel = {
    "claude-desktop": `${claudeDesktopServers.length} server${claudeDesktopServers.length === 1 ? "" : "s"}`,
    "claude-code": `${connectors.length} connector${connectors.length === 1 ? "" : "s"}`,
    openclaw: `${openClawServers.length} server${openClawServers.length === 1 ? "" : "s"}`,
    picoclaw: `${picoClawServers.length} server${picoClawServers.length === 1 ? "" : "s"}`,
    zeroclaw: `${zeroClawServers.length} server${zeroClawServers.length === 1 ? "" : "s"}`,
  } as const;

  return (
    <StepContainer>
      <div
        className="onboarding-reveal"
        style={{ ["--reveal-delay" as string]: "40ms" }}
      >
        <SectionHeader
          title="Connect Your AI Client"
          description="Consentry detects and configures the integration surfaces it can see in your AI clients."
          ruled={false}
        />
      </div>

      <div
        className="space-y-3 onboarding-reveal"
        style={{ ["--reveal-delay" as string]: "120ms" }}
      >
        <SurfaceAccordionItem
          icon={Monitor}
          title="Claude Desktop"
          countLabel={surfaceCountLabel["claude-desktop"]}
          expanded={expandedSurface === "claude-desktop"}
          onToggle={() => setExpandedSurface("claude-desktop")}
          description={
            <>
              Consentry will read your{" "}
              <Typography variant="code" className="bg-white">
                claude_desktop_config.json
              </Typography>{" "}
              and wrap detected local MCP servers automatically. No manual edits
              needed.
            </>
          }
        >
          {serversLoading ? (
            <div className="rounded-[4px] border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-3">
              <Typography variant="muted" size="sm">
                Scanning…
              </Typography>
            </div>
          ) : servers.length === 0 ? (
            <div className="rounded-[4px] border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-3">
              <Typography variant="muted" size="sm">
                No servers detected.
              </Typography>
            </div>
          ) : (
            <div className="space-y-4">
              {agentGroups.map(([agentName, agentServers]) => (
                <AgentServerGroup
                  key={agentName}
                  agentName={agentName}
                  servers={agentServers}
                  showAgentLabel={
                    agentGroups.length > 1 || agentName !== "Unassigned"
                  }
                  accent
                />
              ))}
              {hasMultipleAgents && (
                <div className="flex items-start gap-2 pt-1">
                  <Info
                    className="w-3.5 h-3.5 text-sage-400 dark:text-neutral-500 flex-shrink-0 mt-0.5"
                    strokeWidth={1.5}
                  />
                  <Typography
                    variant="muted"
                    size="sm"
                    className="text-neutral-500 dark:text-neutral-500 leading-snug"
                  >
                    Agent names are auto-detected and may appear as IDs or
                    internal names. You can set display names from the Agents
                    tab after onboarding.
                  </Typography>
                </div>
              )}
            </div>
          )}
        </SurfaceAccordionItem>

        <SurfaceAccordionItem
          icon={Terminal}
          title="Claude Code"
          countLabel={surfaceCountLabel["claude-code"]}
          expanded={expandedSurface === "claude-code"}
          onToggle={() => setExpandedSurface("claude-code")}
          description={
            <>
              Consentry uses the hook in{" "}
              <Typography variant="code" className="bg-white">
                ~/.claude/settings.json
              </Typography>{" "}
              to review supported Claude Code tool calls that pass through your
              machine before they execute.
            </>
          }
        >
          <AnimatedSurfaceList
            title="Remote connectors"
            loading={connectorsLoading}
            items={connectors}
            description="Connector surfaces Consentry has seen from AI client activity. Some AI clients run connector calls on their own servers, so Consentry cannot intercept those calls before they run."
            emptyMessage="No remote connectors detected."
            accent
            renderItem={(connector, visible) => (
              <>
                <Globe
                  className="w-4 h-4 text-neutral-400 dark:text-neutral-500 flex-shrink-0"
                  strokeWidth={1.5}
                />
                <div className="flex-1 min-w-0">
                  <AnimatedRowDetail visible={visible} delayMs={20}>
                    <Typography
                      variant="body"
                      weight="medium"
                      as="p"
                      className="text-sm"
                    >
                      {connector.displayName}
                    </Typography>
                  </AnimatedRowDetail>
                  <AnimatedRowDetail
                    visible={visible}
                    delayMs={PANEL_ROW_DETAIL_OFFSET_MS}
                  >
                    <Typography
                      variant="muted"
                      size="sm"
                      as="p"
                      className="truncate"
                    >
                      {connector.tools.length}{" "}
                      {connector.tools.length === 1
                        ? "supported tool"
                        : "supported tools"}
                    </Typography>
                  </AnimatedRowDetail>
                </div>
              </>
            )}
          />
        </SurfaceAccordionItem>

        <SurfaceAccordionItem
          icon={Cpu}
          title="OpenClaw"
          countLabel={surfaceCountLabel.openclaw}
          expanded={expandedSurface === "openclaw"}
          onToggle={() => setExpandedSurface("openclaw")}
          description="Consentry detects MCP servers configured through OpenClaw's settings and surfaces them for visibility."
        >
          {serversLoading ? (
            <div className="rounded-[4px] border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-3">
              <Typography variant="muted" size="sm">
                Scanning…
              </Typography>
            </div>
          ) : openClawServers.length === 0 ? (
            <div className="rounded-[4px] border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-3">
              <Typography variant="muted" size="sm">
                {openclawDetected
                  ? "No servers found in OpenClaw config."
                  : "No OpenClaw installation detected."}
              </Typography>
            </div>
          ) : (
            <AgentServerGroup
              agentName="OpenClaw"
              servers={openClawServers}
              showAgentLabel={false}
              accent
            />
          )}
        </SurfaceAccordionItem>

        <SurfaceAccordionItem
          icon={Cpu}
          title="PicoClaw"
          countLabel={surfaceCountLabel.picoclaw}
          expanded={expandedSurface === "picoclaw"}
          onToggle={() => setExpandedSurface("picoclaw")}
          description="Consentry detects MCP servers configured through PicoClaw's settings and surfaces them for visibility."
        >
          {serversLoading ? (
            <div className="rounded-[4px] border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-3">
              <Typography variant="muted" size="sm">
                Scanning…
              </Typography>
            </div>
          ) : picoClawServers.length === 0 ? (
            <div className="rounded-[4px] border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-3">
              <Typography variant="muted" size="sm">
                {detectedClients.picoClaw
                  ? "No servers found in PicoClaw config."
                  : "No PicoClaw installation detected."}
              </Typography>
            </div>
          ) : (
            <AgentServerGroup
              agentName="PicoClaw"
              servers={picoClawServers}
              showAgentLabel={false}
              accent
            />
          )}
        </SurfaceAccordionItem>

        <SurfaceAccordionItem
          icon={Cpu}
          title="ZeroClaw"
          countLabel={surfaceCountLabel.zeroclaw}
          expanded={expandedSurface === "zeroclaw"}
          onToggle={() => setExpandedSurface("zeroclaw")}
          description="Consentry detects MCP servers configured through ZeroClaw's settings and surfaces them for visibility."
        >
          {serversLoading ? (
            <div className="rounded-[4px] border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-3">
              <Typography variant="muted" size="sm">
                Scanning…
              </Typography>
            </div>
          ) : zeroClawServers.length === 0 ? (
            <div className="rounded-[4px] border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-3">
              <Typography variant="muted" size="sm">
                {detectedClients.zeroClaw
                  ? "No servers found in ZeroClaw config."
                  : "No ZeroClaw installation detected."}
              </Typography>
            </div>
          ) : (
            <AgentServerGroup
              agentName="ZeroClaw"
              servers={zeroClawServers}
              showAgentLabel={false}
              accent
            />
          )}
        </SurfaceAccordionItem>
      </div>
    </StepContainer>
  );
}
