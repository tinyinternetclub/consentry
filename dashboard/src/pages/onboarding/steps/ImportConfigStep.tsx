import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Monitor, Terminal, Server, Puzzle, Globe } from "lucide-react";
import type { OnboardingState } from "../OnboardingWizard";
import StepContainer from "../../../components/ui/StepContainer";
import SelectableCard from "../../../components/ui/SelectableCard";
import { Typography } from "../../../components/ui/Typography";
import { useServers } from "../../../hooks/useServers";
import { useConnectors } from "../../../hooks/useConnectors";
import { useExtensions } from "../../../hooks/useExtensions";

interface Props {
  state: OnboardingState;
}

const PANEL_BASE_DELAY_MS = 130;
const PANEL_ROW_STAGGER_MS = 120;
const PANEL_ROW_DETAIL_OFFSET_MS = 60;

function useStaggeredVisibility(length: number, startDelayMs = PANEL_BASE_DELAY_MS) {
  const [visibleCount, setVisibleCount] = useState(0);

  useEffect(() => {
    setVisibleCount(0);

    if (length === 0) {
      return;
    }

    const timers: number[] = [];

    for (let index = 0; index < length; index += 1) {
      timers.push(
        window.setTimeout(() => {
          setVisibleCount((current) => Math.max(current, index + 1));
        }, startDelayMs + index * PANEL_ROW_STAGGER_MS),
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
}: {
  items: T[];
  loading: boolean;
  emptyMessage: ReactNode;
  title: string;
  description?: ReactNode;
  renderItem: (item: T, visible: boolean) => ReactNode;
}) {
  const visibleCount = useStaggeredVisibility(items.length);

  return (
    <div className="space-y-3">
      <div className="onboarding-reveal" style={getRevealStyle(0)}>
        <Typography
          variant="small"
          uppercase
          className="mb-3 tracking-wider text-neutral-600"
        >
          {title}
        </Typography>
        {description ? (
          <Typography variant="muted" size="sm">
            {description}
          </Typography>
        ) : null}
      </div>

      <div className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 overflow-hidden">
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
                  className={`px-4 py-3 flex items-center gap-3 ${
                    index > 0
                      ? "border-t border-neutral-100 dark:border-neutral-800"
                      : ""
                  }`}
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

export default function ImportConfigStep({ state }: Props) {
  const { servers, loading: serversLoading } = useServers();
  const { connectors, loading: connectorsLoading } = useConnectors();
  const { extensions, loading: extensionsLoading } = useExtensions();

  return (
    <StepContainer>
      <div
        className="onboarding-reveal"
        style={{ ["--reveal-delay" as string]: "40ms" }}
      >
        <Typography variant="h2">Connect Your AI Client</Typography>
        <Typography variant="muted" size="default" className="mt-1">
          Consentry detects and configures the integration surfaces it can see
          in Claude Desktop and Claude Code. This step shows what Consentry can
          actively review and what it can only surface for reference.
        </Typography>
      </div>

      <div
        className="space-y-3 onboarding-reveal"
        style={{ ["--reveal-delay" as string]: "120ms" }}
      >
        <SelectableCard
          type="checkbox"
          selected={state.clients.includes("claude-desktop")}
          onToggle={() => {}}
          readOnly
          icon={Monitor}
          title="Claude Desktop"
          badge=""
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
          <div className="pt-4">
            <AnimatedSurfaceList
              title="Detected Servers"
              loading={serversLoading}
              items={servers}
              emptyMessage="No servers detected. Open Claude Desktop at least once, then return here."
              renderItem={(server, visible) => (
                <>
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
                </>
              )}
            />
          </div>
        </SelectableCard>

        <SelectableCard
          type="checkbox"
          selected={state.clients.includes("claude-code")}
          onToggle={() => {}}
          readOnly
          icon={Terminal}
          title="Claude Code"
          badge=""
          description={
            <>
              Consentry uses the hook in{" "}
              <Typography variant="code" className="bg-white">
                ~/.claude/settings.json
              </Typography>{" "}
              to review supported remote connector calls before they execute.
            </>
          }
        >
          <div className="pt-4">
            <AnimatedSurfaceList
              title="Remote connectors"
              loading={connectorsLoading}
              items={connectors}
              description="When the Claude Code hook is active, Consentry can evaluate supported remote connector calls against your policy before they run."
              emptyMessage="No remote connectors surfaced yet. Once the Claude Code hook is active, Consentry can review supported connector calls here and in the dashboard."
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
                      <Typography variant="muted" size="sm" as="p" className="truncate">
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
          </div>

          <div className="space-y-3">
            <div className="pt-6">
              <AnimatedSurfaceList
                title="Installed extensions"
                loading={extensionsLoading}
                items={extensions}
                description={
                  <>
                    Consentry can surface Claude extensions it detects here for
                    reference, but it does{" "}
                    <span className="font-bold">not</span> currently intercept
                    their tool calls.
                  </>
                }
                emptyMessage={
                  <>
                    No extensions installed. Add them from Claude&apos;s
                    extension marketplace.
                  </>
                }
                renderItem={(extension, visible) => (
                  <>
                    <Puzzle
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
                          {extension.displayName}
                        </Typography>
                      </AnimatedRowDetail>
                      <AnimatedRowDetail
                        visible={visible}
                        delayMs={PANEL_ROW_DETAIL_OFFSET_MS}
                      >
                        <Typography variant="muted" size="sm" as="p" className="truncate">
                          {extension.tools.length}{" "}
                          {extension.tools.length === 1 ? "tool" : "tools"}
                        </Typography>
                      </AnimatedRowDetail>
                    </div>
                  </>
                )}
              />
            </div>
          </div>
        </SelectableCard>
      </div>
    </StepContainer>
  );
}
