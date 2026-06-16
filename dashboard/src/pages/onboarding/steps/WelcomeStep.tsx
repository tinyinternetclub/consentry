import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Activity,
  Bot,
  CheckCircle2,
  FileText,
  FileTerminal,
  LayoutGrid,
  Mail,
  MessageSquare,
  Pause,
  Play,
  Server,
  ShieldCheck,
  Terminal,
  type LucideIcon,
} from "lucide-react";
import Divider from "../../../components/ui/Divider";
import ShieldCheckIcon from "../../../components/ui/ShieldCheck";
import StepContainer from "../../../components/ui/StepContainer";
import { CircularBadge } from "../../../components/ui/CircularBadge";
import { Typography } from "../../../components/ui/Typography";
import IconDetailRow from "../../../components/ui/IconDetailRow";
import { useReducedMotion } from "../../../context/ReducedMotionContext";
import { cn } from "../../../lib/utils";

interface Topic {
  icon: LucideIcon;
  title: string;
  eyebrow: string;
  summary: string;
  outcome: string;
  flowEnd: string;
  flowDetail: string;
  preview: ReactNode;
}

function TranslationConnector() {
  return (
    <div
      className="relative mx-auto h-[100px] w-full max-w-[360px]"
      aria-hidden="true"
    >
      <svg
        className="absolute inset-0 h-full w-full overflow-visible text-neutral-500/75 dark:text-neutral-300/70"
        viewBox="0 0 360 100"
        preserveAspectRatio="none"
        fill="none"
      >
        <defs>
          <marker
            id="translation-arrowhead"
            markerWidth="6"
            markerHeight="5"
            refX="3.5"
            refY="2.5"
            orient="auto"
          >
            <path d="M 0,0 L 6,2.5 L 0,5 Z" fill="currentColor" />
          </marker>
        </defs>
        <path
          d="M 42 0
             Q 42 44 86 44
             L 274 44
             Q 318 44 318 99"
          className="animate-dash-flow"
          stroke="currentColor"
          strokeWidth="1"
          strokeDasharray="4 5"
          strokeLinecap="round"
          strokeLinejoin="round"
          markerEnd="url(#translation-arrowhead)"
        />
      </svg>
    </div>
  );
}

function PolicyPreview() {
  const FLOW_STEP_MS = 3000;
  const AGENT_VISUAL_STEP_MS = 2200;
  const { reduceMotion } = useReducedMotion();
  const items = [
    {
      icon: Bot,
      title: "AI Agent",
      detail: "Claude, OpenClaw, and more",
    },
    {
      icon: ShieldCheck,
      title: "Consentry",
      detail: "Policy proxy",
    },
    {
      icon: Server,
      title: "Tools",
      detail: "Local and remote",
    },
  ];
  const [activeStep, setActiveStep] = useState(0);
  const [agentVisualIndex, setAgentVisualIndex] = useState(0);
  const agentVisuals = [
    {
      src: "/onboarding-agent-claude-code.ico",
      alt: "Claude Code",
      label: "Claude Code",
    },
    {
      src: "/onboarding-agent-openclaw.svg",
      alt: "OpenClaw",
      label: "OpenClaw",
    },
    {
      src: "/onboarding-agent-picoclaw.png",
      alt: "PicoClaw",
      label: "PicoClaw",
    },
  ];

  useEffect(() => {
    if (reduceMotion) return;
    const timer = window.setInterval(() => {
      setActiveStep((current) => (current + 1) % items.length);
    }, FLOW_STEP_MS);

    return () => window.clearInterval(timer);
  }, [items.length, reduceMotion]);

  useEffect(() => {
    if (reduceMotion) {
      setAgentVisualIndex(0);
      return;
    }

    const timer = window.setInterval(() => {
      setAgentVisualIndex((current) => (current + 1) % agentVisuals.length);
    }, AGENT_VISUAL_STEP_MS);

    return () => window.clearInterval(timer);
  }, [agentVisuals.length, reduceMotion]);

  return (
    <div className="w-full pt-2 px-2">
      <div className="mx-auto flex max-w-3xl flex-col items-center md:flex-row md:items-stretch md:justify-between">
        {items.map((item, index) => (
          <Fragment key={item.title}>
            {/* Unified Card Node */}
            <div
              className={`relative z-10 flex w-full max-w-[240px] flex-col items-center transition-opacity duration-500 md:max-w-[200px] ${
                activeStep === index ? "opacity-100" : "opacity-55"
              }`}
            >
              <div className="relative flex w-full flex-col items-center px-4 pb-6 pt-2">
                {/* Floating Icon Box */}
                {(() => {
                  const isActive = activeStep === index;
                  const isConsentry = index === 1;

                  const baseClasses = isConsentry
                    ? "bg-neutral-900 text-white ring-neutral-900 dark:bg-white dark:text-neutral-950 dark:ring-white/20"
                    : "bg-white text-neutral-400 ring-neutral-300/90 dark:bg-neutral-950 dark:text-neutral-100 dark:ring-white/10";

                  const activeClasses = isConsentry
                    ? "scale-[1.02]"
                    : "scale-[1.02] text-neutral-700 dark:text-neutral-50";

                  return (
                    <div
                      className={`relative flex h-[72px] w-[72px]  items-center justify-center overflow-hidden rounded-[14px] transition-all duration-500 ease-out ${baseClasses} ${isActive ? activeClasses : ""}`}
                    >
                      {isConsentry ? (
                        <div
                          aria-hidden="true"
                          className={`absolute inset-0 bg-[url('/bg-dots.png')] bg-cover bg-center bg-no-repeat transition-opacity duration-500 ease-out ${
                            isActive ? "opacity-100" : "opacity-0"
                          }`}
                        />
                      ) : null}
                      {index === 0 ? (
                        <div className="relative z-10 h-10 w-10 overflow-hidden rounded-[10px]">
                          {agentVisuals.map((visual, visualIndex) => {
                            const isVisible = visualIndex === agentVisualIndex;
                            return (
                              <img
                                key={visual.label}
                                src={visual.src}
                                alt={isVisible ? visual.alt : ""}
                                aria-hidden={!isVisible}
                                className={`absolute inset-0 h-full w-full rounded-[10px] transition-all duration-500 ${
                                  reduceMotion
                                    ? "opacity-100 translate-y-0"
                                    : isVisible
                                      ? "opacity-100 translate-y-0 saturate-100"
                                      : "opacity-0 translate-y-1 saturate-0 brightness-90"
                                }`}
                              />
                            );
                          })}
                        </div>
                      ) : (
                        <item.icon
                          className="relative z-10 h-8 w-8"
                          strokeWidth={1}
                        />
                      )}
                    </div>
                  );
                })()}

                {/* Text Content */}
                <div className="mt-5 flex flex-col items-center text-center">
                  <p
                    className={`text-[15px] font-semibold tracking-tight transition-colors duration-500 ${
                      activeStep === index
                        ? "text-neutral-900 dark:text-neutral-100"
                        : "text-neutral-500 dark:text-neutral-400"
                    }`}
                  >
                    {item.title}
                  </p>
                  <p
                    className={`mt-1.5 text-[13px] leading-relaxed transition-colors duration-500 ${
                      activeStep === index
                        ? "text-neutral-800 dark:text-neutral-300"
                        : "text-neutral-400 dark:text-neutral-500"
                    }`}
                    style={{ textWrap: "balance" }}
                  >
                    {item.detail}
                  </p>
                </div>
              </div>
            </div>

            {/* Connectors */}
            {index < items.length - 1 && (
              <div
                className={`relative z-0 flex h-10 w-full items-center justify-center transition-colors duration-500 md:mt-[44px] md:h-auto md:flex-1 md:-mx-2 ${
                  activeStep === index
                    ? "text-neutral-900 dark:text-neutral-100"
                    : "text-neutral-400/80 dark:text-neutral-500/80"
                }`}
              >
                {/* Mobile: Vertical Arrow */}
                <svg
                  className="h-10 w-6 md:hidden"
                  viewBox="0 0 24 40"
                  fill="none"
                >
                  <defs>
                    <marker
                      id={`policy-arrow-mobile-${index}`}
                      markerWidth="8"
                      markerHeight="8"
                      refX="5"
                      refY="4"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0,1.5 L 5,4 L 0,6.5 Z" fill="currentColor" />
                    </marker>
                  </defs>
                  <path
                    d="M 12 0 L 12 34"
                    className={`animate-dash-flow transition-[stroke-width,opacity] duration-500 ${
                      activeStep === index ? "opacity-100" : "opacity-55"
                    }`}
                    stroke="currentColor"
                    strokeWidth={activeStep === index ? "1.9" : "1.5"}
                    strokeDasharray="4 6"
                    strokeLinecap="round"
                    markerEnd={`url(#policy-arrow-mobile-${index})`}
                  />
                </svg>
                {/* Desktop: Horizontal Arrow */}
                <svg
                  className="hidden h-6 w-16 lg:w-20 md:block"
                  viewBox="0 0 80 24"
                  fill="none"
                >
                  <defs>
                    <marker
                      id={`policy-arrow-desktop-${index}`}
                      markerWidth="8"
                      markerHeight="8"
                      refX="5"
                      refY="4"
                      orient="auto-start-reverse"
                    >
                      <path
                        d="M 0,1.5 L 5,4 L 0,6.5 Z"
                        fill="currentColor"
                        transform="translate(1 0)"
                      />
                    </marker>
                  </defs>
                  <path
                    d="M 0 12 L 74 12"
                    className={`animate-dash-flow transition-[stroke-width,opacity] duration-500 ${
                      activeStep === index ? "opacity-100" : "opacity-55"
                    }`}
                    stroke="currentColor"
                    strokeWidth={activeStep === index ? "1.9" : "1.5"}
                    strokeDasharray="4 6"
                    strokeLinecap="round"
                    markerEnd={`url(#policy-arrow-desktop-${index})`}
                  />
                </svg>
              </div>
            )}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

function ApprovalPreview() {
  const [mode, setMode] = useState<"local" | "remote">("local");

  const content =
    mode === "local"
      ? {
          chipIcon: Server,
          chipLabel: "Local server",
          rawCall: `{
  "tool": "filesystem__read_text_file",
  "arguments": {
    "path": "/Users/alex/Documents/Q2 hiring plan.md",
    "head": 200,
    "cwd": "/Users/alex/Workspace/acme-app",
    "encoding": "utf-8",
    "requestId": "call_01JY7X3W4M9F2K8Q6P1N",
    "reasoning": {
      "task": "draft kickoff summary",
      "steps": [
        "find latest hiring plan",
        "extract headcount targets",
        "capture recruiting owners"
      ]
    }
  }
}`,
          actionTitle:
            "The agent wants to view the note Documents/Q2 hiring plan.md.",
          toolCall:
            'filesystem__read_text_file path="/Users/alex/Documents/Q2 hiring plan.md" head=200',
          impact:
            "If you allow it, the agent can read the note title and its contents even though the file lives outside this project.",
        }
      : {
          chipIcon: Mail,
          chipLabel: "Remote connector",
          rawCall: `{
  "tool": "google_workspace__gmail_search_threads",
  "arguments": {
    "query": "from:stripe is:unread in:inbox",
    "maxResults": 10,
    "includeMessageBody": true,
    "includeRawMime": false,
    "labelIds": ["INBOX"],
    "requestContext": {
      "agent": "billing-review",
      "goal": "summarize outstanding billing tasks",
      "accountHint": "finance@acme.dev"
    }
  }
}`,
          actionTitle:
            "The agent wants to search Gmail for unread Stripe emails in your inbox.",
          toolCall:
            'google_workspace__gmail_search_threads query="from:stripe is:unread in:inbox" maxResults=10 includeMessageBody=true',
          impact:
            "In hook-compatible AI clients, Consentry can review connector calls that pass through your machine. In web-based AI clients, the service provider executes connector calls server-side, so Consentry can only show that the connector exists.",
        };

  return (
    <div className="space-y-4">
      <div className="flex justify-center pb-6">
        <div className="inline-flex rounded-md border border-neutral-200 bg-neutral-50/90 p-1 backdrop-blur dark:border-neutral-700 dark:bg-neutral-900/70">
          {[
            { key: "local", label: "Local server", icon: Server },
            { key: "remote", label: "Remote connector", icon: Mail },
          ].map(({ key, label, icon: Icon }) => {
            const active = mode === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setMode(key as "local" | "remote")}
                className={`inline-flex items-center gap-2 rounded-md border px-3 py-2 text-[12px] font-medium transition-colors ${
                  active
                    ? "border-neutral-200 bg-white text-neutral-950 dark:border-neutral-600 dark:bg-neutral-50 dark:text-neutral-950"
                    : "border-transparent text-neutral-500 hover:border-neutral-200 hover:text-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-700 dark:hover:text-neutral-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={1} />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mx-auto max-w-2xl space-y-0">
        <div className="transition-opacity duration-200 ease-out">
          <div className="rounded-[4px] border border-neutral-900/10 bg-[#11182d] p-5 text-white shadow-sm dark:border-white/10">
            <div className="flex items-center gap-2 border-b border-white/10 pb-3">
              <Terminal className="h-4 w-4 text-white/70" strokeWidth={1} />
              <span className="text-[11px] font-medium uppercase tracking-wider text-white/70">
                Raw tool call
              </span>
            </div>
            <pre className="mt-4 overflow-x-auto font-mono text-[12px] leading-[1.7] text-white transition-all duration-200 ease-out">
              <code>{content.rawCall}</code>
            </pre>
          </div>

          <TranslationConnector />

          <div className="rounded-[4px] bg-neutral-50 p-5 dark:bg-neutral-900 space-y-5">
            {[
              {
                icon: FileText,
                label: "Requested action",
                body: content.actionTitle,
                aside: `Tool call: ${content.toolCall}`,
                italic: false,
              },
              {
                icon: ShieldCheck,
                label: "Risk context",
                body: content.impact,
                aside: null,
                italic: false,
              },
            ].map(({ icon: Icon, label, body, italic }, index) => (
              <div
                key={label}
                className={
                  index === 0
                    ? ""
                    : "border-t border-neutral-200 pt-5 dark:border-neutral-800"
                }
              >
                <IconDetailRow
                  icon={Icon}
                  title={label}
                  description={body}
                  descriptionClassName={cn(
                    "text-xs font-normal leading-relaxed text-neutral-500 transition-all duration-200 ease-out dark:text-neutral-400",
                    italic && "italic",
                  )}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function ActivityPreview() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3 md:items-stretch">
        <div className="rounded-[4px] bg-emerald-50/70 p-4 text-center dark:bg-emerald-950/30">
          <CheckCircle2
            className="mx-auto h-5 w-5 text-sage-300 dark:text-sage-300"
            strokeWidth={1}
          />
          <p className="mt-3 text-[13px] font-medium text-neutral-900 dark:text-neutral-100">
            Safe requests
          </p>
          <p className="mt-1 text-[11px] leading-[1.45] text-neutral-500 dark:text-neutral-400">
            Requests allowed by your policy continue immediately.
          </p>
        </div>
        <div className="rounded-[4px] bg-neutral-800 p-4 text-center text-white dark:bg-neutral-700">
          <Activity className="mx-auto h-5 w-5" strokeWidth={1} />
          <p className="mt-3 text-[13px] font-medium text-neutral-100 dark:text-neutral-100">
            Policy engine
          </p>
          <p className="mt-1 text-[11px] tracking-wider text-neutral-400 dark:text-neutral-200">
            Checks each tool call before it runs
          </p>
        </div>
        <div className="rounded-[4px]  border-amber-200 bg-amber-50/70 p-4 text-center dark:border-amber-900/60 dark:bg-amber-950/30">
          <Pause
            className="mx-auto h-5 w-5 text-amber-600 dark:text-amber-400"
            strokeWidth={1}
          />
          <p className="mt-3 text-[13px] font-medium text-neutral-900 dark:text-neutral-100">
            Policy violations
          </p>
          <p className="mt-1 text-[11px] leading-[1.45] text-neutral-500 dark:text-neutral-400">
            Requests outside your policy are paused for approval or blocked automatically.
          </p>
        </div>
      </div>

      {/* <div className="rounded-sm bg-white p-4 shadow-sm shadow-neutral-900/5  dark:bg-neutral-950 dark:ring-neutral-800">
        <div className="grid grid-cols-1 gap-4 min-[520px]:grid-cols-3 min-[520px]:gap-0">
          <div className="min-w-0 min-[520px]:pr-3">
            <DashboardMetric
              icon={ClipboardList}
              label="Pending approvals"
              value={2}
              valueColor="text-status-amber"
            />
          </div>
          <div className="min-w-0 border-t border-neutral-200 pt-4 dark:border-neutral-800 min-[520px]:border-l min-[520px]:border-t-0 min-[520px]:px-3 min-[520px]:pt-0">
            <DashboardMetric
              icon={Activity}
              label="Blocked requests"
              value={4}
            />
          </div>
          <div className="min-w-0 border-t border-neutral-200 pt-4 dark:border-neutral-800 min-[520px]:border-l min-[520px]:border-t-0 min-[520px]:pl-3 min-[520px]:pt-0">
            <DashboardMetric icon={Server} label="Active servers" value={3} />
          </div>
        </div>
      </div> */}
      {/* 
      <div className="overflow-hidden rounded-sm bg-white dark:bg-neutral-950">
        <div className="border-b border-neutral-100 px-3 py-2 dark:border-neutral-800">
          <Typography variant="small" uppercase>
            Recent Timeline
          </Typography>
        </div>
        <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
          {rows.map(([time, status, tool, risk, badgeClass]) => (
            <div
              key={`${time}-${tool}`}
              className="grid grid-cols-[58px_1fr_auto] items-center gap-3 px-3 py-3"
            >
              <span className="text-[11px] text-neutral-400 dark:text-neutral-500">
                {time}
              </span>
              <div className="min-w-0">
                <span className="block truncate font-mono text-[12px] text-neutral-700 dark:text-neutral-300">
                  {tool}
                </span>
                <span className="mt-0.5 block text-[11px] text-neutral-400 dark:text-neutral-500">
                  {status}
                </span>
              </div>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${badgeClass}`}
              >
                {risk}
              </span>
            </div>
          ))}
        </div>
      </div> */}
    </div>
  );
}

const topics: Topic[] = [
  {
    icon: ShieldCheck,
    title: "The Intercept",
    eyebrow: "Between the agent and the tool",
    summary:
      "Consentry sits between your AI agents and the tool calls that actually pass through your machine, such as local MCP servers and compatible hook traffic from your AI clients.",
    outcome: "Intercepted where Consentry is in the execution path.",
    flowEnd: "Intercepted",
    flowDetail: "Before the tool runs",
    preview: <PolicyPreview />,
  },
  {
    icon: MessageSquare,
    title: "The Translation",
    eyebrow: "From raw call to readable approval",
    summary:
      "Raw tool calls can be hard to scan quickly. Consentry translates them into clear approval cards that explain what is being requested and what kind of access or risk is involved.",
    outcome: "Approval-needed requests become readable before you decide.",
    flowEnd: "Explained",
    flowDetail: "Readable approval context",
    preview: <ApprovalPreview />,
  },
  {
    icon: LayoutGrid,
    title: "The Enforcement",
    eyebrow: "What passes, pauses, or gets logged",
    summary:
      "Allowed requests pass through. Everything else is paused for review or blocked, and every decision is recorded.",
    outcome: "Allowed requests continue. Out-of-policy requests are paused or blocked.",
    flowEnd: "Enforced",
    flowDetail: "Allowed, paused, or logged",
    preview: <ActivityPreview />,
  },
];

const ROTATION_MS = 5000;
const DETAIL_FADE_OUT_MS = 170;
const DETAIL_FADE_IN_MS = 230;
const PREVIEW_FADE_OUT_MS = 170;
const PREVIEW_FADE_IN_MS = 230;

export default function WelcomeStep() {
  const [activeTopic, setActiveTopic] = useState(0);
  const [detailTopic, setDetailTopic] = useState(0);
  const [detailPhase, setDetailPhase] = useState<"idle" | "out" | "in">("idle");
  const [previewTopic, setPreviewTopic] = useState(0);
  const [previewPhase, setPreviewPhase] = useState<"idle" | "out" | "in">(
    "idle",
  );
  const [isPaused, setIsPaused] = useState(false);
  const [remainingMs, setRemainingMs] = useState(ROTATION_MS);
  const [detailHeight, setDetailHeight] = useState<number | null>(null);
  const [previewHeight, setPreviewHeight] = useState<number | null>(null);
  const detailMeasureRef = useRef<HTMLDivElement | null>(null);
  const previewMeasureRef = useRef<HTMLDivElement | null>(null);
  const previewVisibleRef = useRef<HTMLDivElement | null>(null);
  const timeoutStartedAtRef = useRef<number | null>(null);
  const currentTopic = topics[activeTopic];
  const visibleDetailTopic = topics[detailTopic];
  const detailIsTransitioning = detailPhase !== "idle";
  const previewIsTransitioning = previewPhase !== "idle";
  useEffect(() => {
    const measure = () => {
      if (detailMeasureRef.current) {
        setDetailHeight(detailMeasureRef.current.offsetHeight);
      }

      const measureH = previewMeasureRef.current?.offsetHeight ?? 0;
      const visibleH = previewVisibleRef.current?.offsetHeight ?? 0;
      const h = Math.max(measureH, visibleH);
      if (h > 0) setPreviewHeight(h);
    };

    measure();

    const resizeObserver = new ResizeObserver(measure);

    if (detailMeasureRef.current) {
      resizeObserver.observe(detailMeasureRef.current);
    }

    if (previewMeasureRef.current) {
      resizeObserver.observe(previewMeasureRef.current);
    }

    if (previewVisibleRef.current) {
      resizeObserver.observe(previewVisibleRef.current);
    }

    window.addEventListener("resize", measure);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [activeTopic]);

  const goToTopic = useCallback(
    (nextIndex: number) => {
      if (nextIndex === activeTopic) {
        return;
      }

      setActiveTopic(nextIndex);
      setRemainingMs(ROTATION_MS);
      timeoutStartedAtRef.current = null;
    },
    [activeTopic],
  );

  useEffect(() => {
    if (isPaused || detailIsTransitioning) {
      return;
    }

    timeoutStartedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      goToTopic((activeTopic + 1) % topics.length);
    }, remainingMs);

    return () => window.clearTimeout(timer);
  }, [activeTopic, detailIsTransitioning, goToTopic, isPaused, remainingMs]);

  useEffect(() => {
    if (detailTopic === activeTopic || detailIsTransitioning) {
      return;
    }

    setDetailPhase("out");
  }, [activeTopic, detailIsTransitioning, detailTopic]);

  useEffect(() => {
    if (detailPhase !== "out") {
      return;
    }

    const timer = window.setTimeout(() => {
      setDetailTopic(activeTopic);
      setDetailPhase("in");
    }, DETAIL_FADE_OUT_MS);

    return () => window.clearTimeout(timer);
  }, [activeTopic, detailPhase]);

  useEffect(() => {
    if (detailPhase !== "in") {
      return;
    }

    const timer = window.setTimeout(() => {
      setDetailPhase("idle");
    }, DETAIL_FADE_IN_MS);

    return () => window.clearTimeout(timer);
  }, [detailPhase]);

  useEffect(() => {
    if (previewTopic === activeTopic || previewIsTransitioning) {
      return;
    }

    setPreviewPhase("out");
  }, [activeTopic, previewIsTransitioning, previewTopic]);

  useEffect(() => {
    if (previewPhase !== "out") {
      return;
    }

    const timer = window.setTimeout(() => {
      setPreviewTopic(activeTopic);
      setPreviewPhase("in");
    }, PREVIEW_FADE_OUT_MS);

    return () => window.clearTimeout(timer);
  }, [activeTopic, previewPhase]);

  useEffect(() => {
    if (previewPhase !== "in") {
      return;
    }

    const timer = window.setTimeout(() => {
      setPreviewPhase("idle");
    }, PREVIEW_FADE_IN_MS);

    return () => window.clearTimeout(timer);
  }, [previewPhase]);

  const detailEnterAnimation = "animate-[carousel-enter_230ms_ease-out]";
  const detailExitAnimation = "animate-[carousel-exit_170ms_ease-out]";
  const previewEnterAnimation = "animate-[carousel-enter_230ms_ease-out]";
  const previewExitAnimation = "animate-[carousel-exit_170ms_ease-out]";

  const handleTogglePause = () => {
    if (!isPaused && timeoutStartedAtRef.current !== null) {
      const elapsed = Date.now() - timeoutStartedAtRef.current;
      setRemainingMs(Math.max(180, remainingMs - elapsed));
      timeoutStartedAtRef.current = null;
      setIsPaused(true);
      return;
    }

    timeoutStartedAtRef.current = null;
    setIsPaused((current) => !current);
  };

  return (
    <StepContainer>
      <div className="flex flex-col gap- pb-0 sm:grid sm:grid-cols-3 sm:gap-0 sm:items-start pt-2">
        <div className="order-2 space-y-5 sm:order-1 sm:col-span-2 sm:pr-6 pb-2">
          <div className="space-y-4">
            <Typography
              variant="hero"
              size="large"
              className="pt-8 md:pt-0 pb-2 md:pb-0 sm:max-w-[20ch] break-normal leading-tight "
            >
              Put policy between AI agents and the actions they try to take.
            </Typography>
            <Typography
              variant="body"
              className="max-w-xl leading-normal text-neutral-500 dark:text-neutral-300"
            >
              Consentry checks local tools and compatible hook traffic that pass
              through your machine, then pauses only the ones that need your
              approval.
            </Typography>
          </div>
        </div>
        <div className="order-1 sm:order-2 sm:pl-6 sm:pt-5">
          <ShieldCheckIcon className="mx-auto h-48 md:h-full md:max-w-[255px]" />
        </div>

        <div className="order-3 sm:pt-10 sm:col-span-3 pb-0 -mb-2">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            {[
              "Set policy once",
              "Approve only exceptions",
              "Review what happened anytime",
            ].map((point) => (
              <div
                key={point}
                className="inline-flex items-center gap-2 text-[13px] text-neutral-600 dark:text-neutral-300"
              >
                <CheckCircle2
                  className="h-4 w-4 text-neutral-500 dark:text-neutral-400"
                  strokeWidth={1}
                />
                <span>{point}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <Divider />

      <section className="space-y-6 md:space-y-12 pt-6 pb-8">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1px_1.5fr] md:items-stretch">
          <Typography
            variant="h2"
            weight="light"
            className="pb-0 text-[22px] min-[400px]:text-2xl break-normal md:pr-6"
          >
            How it works
          </Typography>
          <div className="hidden bg-neutral-200 dark:bg-neutral-800 md:block" />
          <Typography variant="muted" className="leading-relaxed md:pl-6">
            See how Consentry reviews tool activity before actions run.
          </Typography>
        </div>

        <div className="space-y-4">
          <div className="space-y-4">
            <div className="rounded-[4px] bg-white bg-cover bg-center bg-no-repeat p-5 dark:bg-[linear-gradient(rgba(10,10,10,0.82),rgba(10,10,10,0.82)),url('/bg-red.png')] dark:ring-1 dark:ring-white/5">
              <div
                className="relative overflow-hidden transition-[height] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={
                  detailHeight ? { height: `${detailHeight}px` } : undefined
                }
              >
                <div
                  className={
                    detailPhase === "out"
                      ? detailExitAnimation
                      : detailPhase === "in"
                        ? detailEnterAnimation
                        : ""
                  }
                >
                  <div className="flex items-start gap-4">
                    <visibleDetailTopic.icon
                      className="mt-0.5 h-5 w-5 flex-shrink-0 text-neutral-700 dark:text-neutral-200"
                      strokeWidth={1}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="mb-4 flex items-center justify-between gap-4">
                        <div className="h-5 w-24 rounded-full bg-[radial-gradient(circle_at_1px_1px,rgba(23,23,23,0.18)_1px,transparent_0)] [background-size:8px_8px] dark:bg-[radial-gradient(circle_at_1px_1px,rgba(209,213,219,0.24)_1px,transparent_0)]" />
                        <button
                          type="button"
                          onClick={handleTogglePause}
                          className="inline-flex min-h-7 min-w-[120px] items-center justify-center gap-1 rounded-[4px] border border-neutral-200 bg-white px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-neutral-500 transition-colors hover:border-neutral-300 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:border-neutral-600 dark:hover:bg-neutral-800"
                          aria-pressed={isPaused}
                          aria-label={
                            isPaused ? "Resume carousel" : "Pause carousel"
                          }
                        >
                          {isPaused ? (
                            <Play className="h-3 w-3" strokeWidth={1} />
                          ) : (
                            <Pause className="h-3 w-3" strokeWidth={1} />
                          )}
                          {isPaused ? "Resume" : "Pause"}
                        </button>
                      </div>
                      <div className="flex items-center gap-4 -ml-8 sm:ml-0">
                        <Typography
                          variant="small"
                          uppercase
                          className="text-[10px] tracking-wider text-neutral-500 dark:text-neutral-500"
                        >
                          {visibleDetailTopic.eyebrow}
                        </Typography>
                      </div>
                      <p className="-ml-8 sm:ml-0 mt-2 text-[17px] font-normal leading-snug text-neutral-950 dark:text-neutral-100">
                        {visibleDetailTopic.title}
                      </p>
                      <p className="-ml-8 sm:ml-0 mt-3 max-w-[54ch] text-[13px] leading-[1.55] text-neutral-700 dark:text-neutral-300">
                        {visibleDetailTopic.summary}
                      </p>
                    </div>
                  </div>
                </div>

                <div
                  ref={detailMeasureRef}
                  className="pointer-events-none invisible"
                  aria-hidden="true"
                >
                  <div className="flex items-start gap-4">
                    <currentTopic.icon
                      className="mt-0.5 h-5 w-5 flex-shrink-0"
                      strokeWidth={1}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="mb-4 flex items-center justify-between gap-4">
                        <div className="h-5 w-24 rounded-full bg-[radial-gradient(circle_at_1px_1px,rgba(23,23,23,0.18)_1px,transparent_0)] [background-size:8px_8px] dark:bg-[radial-gradient(circle_at_1px_1px,rgba(209,213,219,0.24)_1px,transparent_0)]" />
                        <div
                          className="min-h-7 min-w-[120px]"
                          aria-hidden="true"
                        />
                      </div>
                      <div className="flex items-center gap-4 -ml-8 sm:ml-0">
                        <Typography
                          variant="small"
                          uppercase
                          className="text-[10px] tracking-wider"
                        >
                          {currentTopic.eyebrow}
                        </Typography>
                      </div>
                      <p className="-ml-8 sm:ml-0 mt-2 text-[17px] font-normal leading-snug">
                        {currentTopic.title}
                      </p>
                      <p className="-ml-8 sm:ml-0 mt-3 max-w-[54ch] text-[13px] leading-[1.55]">
                        {currentTopic.summary}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex gap-1.5 sm:gap-2">
                {topics.map((topic, index) => {
                  const active = index === activeTopic;
                  return (
                    <button
                      key={topic.title}
                      type="button"
                      aria-label={`Show ${topic.title}`}
                      onClick={() => goToTopic(index)}
                      className="group -my-2 flex h-6 flex-1 items-center rounded-sm px-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 sm:px-1"
                    >
                      <span className="block h-0.5 w-full rounded-full bg-neutral-100 transition-colors group-hover:bg-neutral-200 dark:bg-neutral-800 dark:group-hover:bg-neutral-700">
                        <span
                          key={active ? `${topic.title}-active` : topic.title}
                          className={`block h-full rounded-[4px] bg-neutral-900 dark:bg-neutral-100 ${
                            active
                              ? `animate-[carousel-progress_var(--carousel-duration)_linear]${isPaused ? " [animation-play-state:paused]" : ""}`
                              : index < activeTopic
                                ? "w-full opacity-35"
                                : "w-0 opacity-35"
                          }`}
                          style={
                            active
                              ? {
                                  ["--carousel-duration" as string]: `${remainingMs}ms`,
                                }
                              : undefined
                          }
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-[4px] bg-[linear-gradient(rgba(255,255,255,0.8),rgba(255,255,255,0.8)),url('/bg-red.png')] bg-cover bg-center bg-no-repeat p-5 dark:bg-[linear-gradient(rgba(10,10,10,0.82),rgba(10,10,10,0.82)),url('/bg-red.png')] dark:ring-1 dark:ring-white/5">
              <div>
                <div className="mb-5">
                  <div className="flex items-start gap-4">
                    <FileTerminal
                      className="mt-0.5 h-5 w-5 flex-shrink-0 text-neutral-800 dark:text-neutral-100"
                      strokeWidth={1}
                    />
                    <div className="h-5 w-24 rounded-full bg-[radial-gradient(circle_at_1px_1px,rgba(23,23,23,0.18)_1px,transparent_0)] [background-size:8px_8px] dark:bg-[radial-gradient(circle_at_1px_1px,rgba(209,213,219,0.24)_1px,transparent_0)]" />
                  </div>
                </div>

                <div
                  className="relative overflow-hidden transition-[height] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={
                    previewHeight ? { height: `${previewHeight}px` } : undefined
                  }
                >
                  {previewPhase === "out" ? (
                    <div className={previewExitAnimation}>
                      {topics[previewTopic].preview}
                    </div>
                  ) : null}
                  {previewPhase !== "out" ? (
                    <div
                      ref={previewVisibleRef}
                      className={
                        previewPhase === "in" ? previewEnterAnimation : ""
                      }
                    >
                      {topics[previewTopic].preview}
                    </div>
                  ) : null}
                  <div
                    ref={previewMeasureRef}
                    className="pointer-events-none invisible absolute top-0 left-0 w-full"
                    aria-hidden="true"
                  >
                    {currentTopic.preview}
                  </div>
                </div>
              </div>

              <div className="mt-2 md:mt-0 mb-4 flex items-start gap-2 px-4 md:pl-9 pt-4 md:px-0 justify-center text-center md:text-left">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 flex-shrink-0 text-neutral-700 dark:text-neutral-100"
                  strokeWidth={1}
                />
                <p className="pt-[2px] text-[12px] leading-[1.45] text-neutral-700 dark:text-neutral-200 ">
                  {currentTopic.outcome}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Divider />

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-3 sm:gap-0 md:pt-2">
        <div className="pt-4 md:pt-0 mx-auto md:flex md:items-center md:justify-center">
          <CircularBadge />
        </div>
        <div className="flex flex-col justify-center gap-3 sm:col-span-2 px-6 sm:px-0 pb-1 md:pb-0">
          <Typography
            variant="body"
            size="default"
            className="leading-6 text-neutral-500"
          >
            This setup takes about{" "}
            <Typography variant="body" weight="semibold" as="span">
              2 minutes
            </Typography>
            . We’ll connect your AI client, choose a starting policy, and turn
            on monitoring so you can begin with visibility.
          </Typography>
        </div>
      </div>
    </StepContainer>
  );
}
