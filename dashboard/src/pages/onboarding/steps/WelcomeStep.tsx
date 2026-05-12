import {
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
import { usePalette } from "../../../context/PaletteContext";

interface Topic {
  icon: LucideIcon;
  title: string;
  eyebrow: string;
  summary: string;
  proof: string;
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
        className="absolute inset-0 h-full w-full overflow-visible text-neutral-700 dark:text-neutral-500"
        viewBox="0 0 360 100"
        preserveAspectRatio="none"
        fill="none"
      >
        <defs>
          <marker
            id="translation-arrowhead"
            markerWidth="10"
            markerHeight="8"
            refX="8"
            refY="4"
            orient="auto"
          >
            <path d="M 0,0 L 10,4 L 0,8 Z" fill="currentColor" />
          </marker>
        </defs>
        <path
          d="M 42 0
             Q 42 44 86 44
             L 274 44
             Q 318 44 318 99"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="4 5"
          strokeLinecap="round"
          strokeLinejoin="round"
          markerEnd="url(#translation-arrowhead)"
        />
      </svg>
    </div>
  );
}

function FlowArrow({ id }: { id: string }) {
  return (
    <>
      <div
        className="hidden h-16 items-center justify-center text-neutral-700 dark:text-neutral-700 md:hidden"
        aria-hidden="true"
      >
        <svg width="24" height="64" viewBox="0 0 24 64" fill="none">
          <defs>
            <marker
              id={`${id}-mobile`}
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
            d="M 12 4 L 12 56"
            className="animate-dash-flow"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="4 5"
            strokeLinecap="round"
            markerEnd={`url(#${id}-mobile)`}
          />
        </svg>
      </div>
      <div
        className="hidden h-20 min-w-[48px] flex-1 items-center justify-center text-neutral-700 dark:text-neutral-700 md:flex"
        aria-hidden="true"
      >
        <svg
          className="h-6 w-full max-w-[120px]"
          viewBox="0 0 80 24"
          preserveAspectRatio="none"
          fill="none"
        >
        <defs>
          <marker
            id={id}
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
          d="M 8 12 L 72 12"
          className="animate-dash-flow"
          stroke="currentColor"
          strokeWidth="1"
          strokeDasharray="4 5"
          strokeLinecap="round"
          markerEnd={`url(#${id})`}
        />
      </svg>
      </div>
    </>
  );
}

function PolicyPreview() {
  return (
    <div className="">
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(40px,72px)_minmax(0,1fr)_minmax(40px,72px)_minmax(0,1fr)] md:items-start md:gap-3">
        {[
          {
            icon: Bot,
            title: "AI Agent",
            detail: "Claude, Codex, and more",
            dark: false,
          },
          {
            icon: ShieldCheck,
            title: "Consentry",
            detail: "Policy proxy",
            dark: true,
          },
          {
            icon: Server,
            title: "Tools",
            detail: "Local and remote",
            dark: false,
          },
        ].map(({ icon: Icon, title, detail, dark }, index) => (
          <div
            key={title}
            className="flex flex-col items-center text-center md:contents"
          >
            {index > 0 ? (
              <div className="flex h-16 items-center justify-center text-neutral-700 dark:text-neutral-700 md:hidden">
                <svg width="24" height="64" viewBox="0 0 24 64" fill="none">
                  <defs>
                    <marker
                      id={`policy-arrow-mobile-${index}`}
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
                    d="M 12 4 L 12 56"
                    className="animate-dash-flow"
                    stroke="currentColor"
                    strokeWidth="1"
                    strokeDasharray="4 5"
                    strokeLinecap="round"
                    markerEnd={`url(#policy-arrow-mobile-${index})`}
                  />
                </svg>
              </div>
            ) : null}
            {index > 0 ? <FlowArrow id={`policy-arrow-${index}`} /> : null}
            <div className="flex w-full max-w-[176px] flex-col items-center text-center justify-self-center">
              <div
                className={`flex h-20 w-20 items-center justify-center rounded-[4px] shadow-sm ${
                  dark
                    ? "border-neutral-900 bg-neutral-950 text-white dark:border-neutral-700 dark:bg-white dark:text-neutral-950"
                    : "border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200"
                }`}
              >
                <Icon className="h-8 w-8" strokeWidth={1} />
              </div>
              <div className="mt-4 flex min-h-[76px] w-full flex-col items-center justify-start rounded-[4px] bg-white/35 px-3 py-2 backdrop-blur-[2px] dark:bg-neutral-950/25">
                <p className="text-[14px] font-medium text-neutral-900 dark:text-neutral-100">
                  {title}
                </p>
                <p
                  className="mt-1 max-w-[14ch] text-[12px] leading-[1.45] text-neutral-700 dark:text-neutral-400"
                  style={{ textWrap: "balance" }}
                >
                  {detail}
                </p>
              </div>
            </div>
          </div>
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
  "tool": "read_note",
  "arguments": {
    "path": "Documents/Q2 hiring plan.md"
  }
}`,
          actionTitle:
            "The agent wants to view the note Documents/Q2 hiring plan.md.",
          toolCall: "read_note Documents/Q2 hiring plan.md",
          reason:
            '"Review the Q2 hiring plan before drafting the kickoff summary."',
          impact:
            "If you allow it, the agent can read the note title and its contents even though the file lives outside this project.",
        }
      : {
          chipIcon: Mail,
          chipLabel: "Remote connector",
          rawCall: `{
  "tool": "gmail.search",
  "arguments": {
    "query": "from:stripe is:unread label:inbox"
  }
}`,
          actionTitle:
            "The agent wants to search Gmail for unread Stripe emails in your inbox.",
          toolCall: 'gmail.search query="from:stripe is:unread label:inbox"',
          reason:
            '"Find the latest unread Stripe messages before summarizing outstanding billing tasks."',
          impact:
            "If you allow it, the agent can search your inbox and read the matching email subjects and contents from that connector.",
        };

  return (
    <div className="space-y-4">
      <div className="flex justify-center pb-6">
        <div className="inline-flex rounded-md border border-white/65 bg-white/70 p-1 shadow-sm backdrop-blur dark:border-neutral-700 dark:bg-neutral-900/70">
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
                className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-[12px] font-medium transition-colors ${
                  active
                    ? "bg-white text-neutral-950 shadow-sm dark:bg-neutral-50 dark:text-neutral-950"
                    : "text-neutral-500 hover:text-neutral-800 dark:text-neutral-300 dark:hover:text-neutral-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mx-auto max-w-2xl space-y-0">
        <div className="rounded-[4px] border border-neutral-900/10 bg-[#11182d] p-5 text-white shadow-sm dark:border-white/10">
          <div className="flex items-center gap-2 border-b border-white/10 pb-3">
            <Terminal className="h-4 w-4 text-white/70" strokeWidth={1} />
            <span className="text-[11px] font-medium uppercase tracking-wider text-white/70">
              Raw tool call
            </span>
          </div>
          <pre className="mt-4 overflow-x-auto font-mono text-[12px] leading-[1.7] text-white">
            <code>{content.rawCall}</code>
          </pre>
        </div>

        <TranslationConnector />

        <div className="rounded-[4px] bg-white p-5 shadow-sm dark:bg-neutral-950 space-y-5">
          {[
            {
              icon: FileText,
              label: "Requested action",
              body: content.actionTitle,
              aside: `Tool call: ${content.toolCall}`,
              italic: false,
            },
            {
              icon: Bot,
              label: "Agent's stated reason",
              body: content.reason,
              aside: null,
              italic: true,
            },
            {
              icon: ShieldCheck,
              label: "Impact",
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
                  : "border-t border-neutral-100 pt-5 dark:border-neutral-800"
              }
            >
              <div className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-neutral-400 ">
                <Icon className="h-3.5 w-3.5" strokeWidth={1} />
                {label}
              </div>
              <p
                className={`mt-3 text-[14px] leading-[1.55] pl-[22px] ${
                  italic
                    ? "italic text-neutral-800 dark:text-neutral-300"
                    : "text-neutral-800 dark:text-neutral-300"
                }`}
              >
                {body}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ActivityPreview() {
  return (
    <div className="space-y-4 bg">
      <div className="grid gap-3 md:grid-cols-3 md:items-stretch">
        <div className="rounded-[4px] bg-emerald-50/70 p-4 text-center dark:bg-emerald-950/30">
          <CheckCircle2
            className="mx-auto h-5 w-5 text-sage-300 dark:text-sage-300"
            strokeWidth={1.8}
          />
          <p className="mt-3 text-[13px] font-medium text-neutral-900 dark:text-neutral-100">
            Safe requests
          </p>
          <p className="mt-1 text-[11px] leading-[1.45] text-neutral-500 dark:text-neutral-400">
            Actions that match your policy continue immediately.
          </p>
        </div>
        <div className="rounded-[4px] bg-neutral-800 p-4 text-center text-white dark:bg-neutral-700">
          <Activity className="mx-auto h-5 w-5" strokeWidth={1.8} />
          <p className="mt-3 text-[13px] font-medium text-neutral-100 dark:text-neutral-100">
            Policy engine
          </p>
          <p className="mt-1 text-[11px] tracking-wider text-neutral-400 dark:text-neutral-600">
            Evaluates in real time
          </p>
        </div>
        <div className="rounded-[4px]  border-amber-200 bg-amber-50/70 p-4 text-center dark:border-amber-900/60 dark:bg-amber-950/30">
          <Pause
            className="mx-auto h-5 w-5 text-amber-600 dark:text-amber-400"
            strokeWidth={1.8}
          />
          <p className="mt-3 text-[13px] font-medium text-neutral-900 dark:text-neutral-100">
            Exceptions
          </p>
          <p className="mt-1 text-[11px] leading-[1.45] text-neutral-500 dark:text-neutral-400">
            Requests outside policy pause for approval or get blocked.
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
      "Consentry sits between your AI agent and its tools, intercepting requests before they reach local servers or remote connectors.",
    proof:
      "Every action is checked at the boundary first, so shell commands, MCP servers, filesystem access, and connector calls can be evaluated before they run.",
    outcome: "Every request is intercepted before it reaches the tool.",
    flowEnd: "Intercepted",
    flowDetail: "Before the tool runs",
    preview: <PolicyPreview />,
  },
  {
    icon: MessageSquare,
    title: "The Translation",
    eyebrow: "From raw call to readable approval",
    summary:
      "Raw tool calls are hard to scan quickly. Consentry translates them into clear approval cards that explain what the agent wants, why it asked, and what allowing it would mean.",
    proof:
      "Instead of parsing terse tool syntax, you get the requested action, the agent's stated reason, and the impact packaged into a readable decision surface.",
    outcome: "Approval-needed requests become readable before you decide.",
    flowEnd: "Explained",
    flowDetail: "Clear approval context",
    preview: <ApprovalPreview />,
  },
  {
    icon: LayoutGrid,
    title: "The Enforcement",
    eyebrow: "What passes, pauses, or gets logged",
    summary:
      "Consentry does not stop everything. It evaluates requests against your policy, lets safe actions pass through, and pauses only the exceptions that need review.",
    proof:
      "The dashboard records what was allowed, what was paused, and what was blocked so you can review activity later without reconstructing the run from logs.",
    outcome: "Safe requests pass through. Exceptions pause or get recorded.",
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

const PALETTE_SURFACES: Record<string, { accent: string; flow: string }> = {
  grove: {
    accent:
      "bg-[linear-gradient(135deg,rgba(198,217,194,0.92),rgba(163,188,156,0.72))] dark:bg-[linear-gradient(135deg,rgba(42,58,45,0.88),rgba(59,80,55,0.74))]",
    flow: "bg-[linear-gradient(135deg,rgba(198,217,194,0.56),rgba(163,188,156,0.34))] dark:bg-[linear-gradient(135deg,rgba(48,66,51,0.80),rgba(64,86,60,0.64))]",
  },
  tidal: {
    accent:
      "bg-[linear-gradient(135deg,rgba(198,215,236,0.92),rgba(140,172,212,0.70))] dark:bg-[linear-gradient(135deg,rgba(38,50,70,0.88),rgba(50,74,106,0.74))]",
    flow: "bg-[linear-gradient(135deg,rgba(198,215,236,0.58),rgba(140,172,212,0.34))] dark:bg-[linear-gradient(135deg,rgba(44,58,78,0.80),rgba(58,82,116,0.64))]",
  },
  dune: {
    accent:
      "bg-[linear-gradient(135deg,rgba(198,221,242,0.92),rgba(113,174,224,0.70))] dark:bg-[linear-gradient(135deg,rgba(30,57,79,0.88),rgba(25,89,133,0.74))]",
    flow: "bg-[linear-gradient(135deg,rgba(198,221,242,0.58),rgba(113,174,224,0.34))] dark:bg-[linear-gradient(135deg,rgba(36,66,92,0.80),rgba(30,100,148,0.64))]",
  },
  slate: {
    accent:
      "bg-[linear-gradient(135deg,rgba(224,236,253,0.94),rgba(177,209,247,0.72))] dark:bg-[linear-gradient(135deg,rgba(33,48,75,0.88),rgba(53,89,137,0.74))]",
    flow: "bg-[linear-gradient(135deg,rgba(224,236,253,0.60),rgba(177,209,247,0.36))] dark:bg-[linear-gradient(135deg,rgba(40,58,84,0.80),rgba(59,97,147,0.64))]",
  },
  terra: {
    accent:
      "bg-[linear-gradient(135deg,rgba(183,221,214,0.92),rgba(108,166,151,0.72))] dark:bg-[linear-gradient(135deg,rgba(28,69,63,0.88),rgba(40,102,92,0.74))]",
    flow: "bg-[linear-gradient(135deg,rgba(183,221,214,0.58),rgba(108,166,151,0.34))] dark:bg-[linear-gradient(135deg,rgba(34,78,71,0.80),rgba(46,112,101,0.64))]",
  },
};

export default function WelcomeStep() {
  const { theme } = usePalette();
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
  const timeoutStartedAtRef = useRef<number | null>(null);
  const currentTopic = topics[activeTopic];
  const visibleDetailTopic = topics[detailTopic];
  const detailIsTransitioning = detailPhase !== "idle";
  const previewIsTransitioning = previewPhase !== "idle";
  const paletteSurface = PALETTE_SURFACES[theme.id] ?? PALETTE_SURFACES.grove;

  useEffect(() => {
    const measure = () => {
      if (detailMeasureRef.current) {
        setDetailHeight(detailMeasureRef.current.offsetHeight);
      }

      if (previewMeasureRef.current) {
        setPreviewHeight(previewMeasureRef.current.offsetHeight);
      }
    };

    measure();

    const resizeObserver = new ResizeObserver(measure);

    if (detailMeasureRef.current) {
      resizeObserver.observe(detailMeasureRef.current);
    }

    if (previewMeasureRef.current) {
      resizeObserver.observe(previewMeasureRef.current);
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
      <div className="flex flex-col gap-8 pb-0 sm:grid sm:grid-cols-3 sm:gap-0 sm:items-start pt-2">
        <div className="order-2 space-y-5 sm:order-1 sm:col-span-2 sm:pr-6 ">
          <div className="space-y-4">
            <Typography
              variant="hero"
              size="large"
              className="max-w-[20ch] break-normal leading-tight"
            >
              Put policy between AI agents and the actions they try to take.
            </Typography>
            <Typography
              variant="body"
              className="max-w-xl leading-normal text-neutral-600 dark:text-neutral-300"
            >
              Consentry checks requests to local tools and remote connectors
              against your policy, then pauses only the ones that need your
              approval.
            </Typography>
          </div>
        </div>
        <div className="order-1 sm:order-2 sm:pl-6 sm:pt-5">
          <ShieldCheckIcon className="mx-auto max-w-[255px]" />
        </div>

        <div className="order-3 pt-10 sm:col-span-3 pb-6">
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
                  strokeWidth={1.75}
                />
                <span>{point}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <Divider />

      <section className="space-y-12 pt-2 pb-8">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1px_1.5fr] md:items-stretch">
          <Typography
            variant="h2"
            weight="light"
            className="pb-0 text-2xl break-normal md:pr-6"
          >
            How it works
          </Typography>
          <div className="hidden bg-neutral-200 dark:bg-neutral-800 md:block" />
          <Typography variant="muted" className="leading-relaxed md:pl-6">
            Follow the flow to see how Consentry intercepts requests, translates
            approval context, and enforces your policy.
          </Typography>
        </div>

        <div className="space-y-4">
          <div className="space-y-4">
            <div className="rounded-lg bg-neutral-50/95 p-5 dark:bg-neutral-950/95">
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
                      strokeWidth={1.6}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="mb-4 flex items-center justify-between gap-4">
                        <div className="h-5 w-24 rounded-full bg-[radial-gradient(circle_at_1px_1px,rgba(23,23,23,0.18)_1px,transparent_0)] [background-size:8px_8px] dark:bg-[radial-gradient(circle_at_1px_1px,rgba(209,213,219,0.24)_1px,transparent_0)]" />
                        <button
                          type="button"
                          onClick={handleTogglePause}
                          className="inline-flex min-h-7 min-w-[120px] items-center justify-center gap-1 rounded-full bg-neutral-100 px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-neutral-500 transition-colors hover:bg-neutral-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800"
                          aria-pressed={isPaused}
                          aria-label={
                            isPaused ? "Resume carousel" : "Pause carousel"
                          }
                        >
                          {isPaused ? (
                            <Play className="h-3 w-3" strokeWidth={1.8} />
                          ) : (
                            <Pause className="h-3 w-3" strokeWidth={1.8} />
                          )}
                          {isPaused ? "Resume" : "Pause"}
                        </button>
                      </div>
                      <div className="flex items-center gap-4">
                        <Typography
                          variant="small"
                          uppercase
                          className="text-[10px] tracking-wider text-neutral-400 dark:text-neutral-500"
                        >
                          {visibleDetailTopic.eyebrow}
                        </Typography>
                      </div>
                      <p className="mt-2 text-[17px] font-normal leading-snug text-neutral-950 dark:text-neutral-100">
                        {visibleDetailTopic.title}
                      </p>
                      <p className="mt-3 max-w-[54ch] text-[13px] leading-[1.55] text-neutral-600 dark:text-neutral-300">
                        {visibleDetailTopic.summary}
                      </p>
                      <p className="mt-5 max-w-[56ch] border-t border-dotted border-neutral-200 pb-2 pt-5 text-[12px] leading-[1.6] text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                        {visibleDetailTopic.proof}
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
                      strokeWidth={1.6}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="mb-4 h-5 w-24 rounded-full bg-[radial-gradient(circle_at_1px_1px,rgba(23,23,23,0.18)_1px,transparent_0)] [background-size:8px_8px] dark:bg-[radial-gradient(circle_at_1px_1px,rgba(209,213,219,0.24)_1px,transparent_0)]" />
                      <div className="flex items-center gap-4">
                        <Typography
                          variant="small"
                          uppercase
                          className="text-[10px] tracking-wider"
                        >
                          {currentTopic.eyebrow}
                        </Typography>
                      </div>
                      <p className="mt-2 text-[17px] font-normal leading-snug">
                        {currentTopic.title}
                      </p>
                      <p className="mt-3 max-w-[54ch] text-[13px] leading-[1.55]">
                        {currentTopic.summary}
                      </p>
                      <p className="mt-5 max-w-[56ch] border-t border-dotted border-neutral-200 pb-2 pt-5 text-[12px] leading-[1.6] dark:border-neutral-800">
                        {currentTopic.proof}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex gap-2">
                {topics.map((topic, index) => {
                  const active = index === activeTopic;
                  return (
                    <button
                      key={topic.title}
                      type="button"
                      aria-label={`Show ${topic.title}`}
                      onClick={() => goToTopic(index)}
                      className="group -my-2 flex h-6 flex-1 items-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400"
                    >
                      <span className="block h-0.5 w-full rounded-full bg-neutral-100 transition-colors group-hover:bg-neutral-200 dark:bg-neutral-800 dark:group-hover:bg-neutral-700">
                        <span
                          key={active ? `${topic.title}-active` : topic.title}
                          className={`block h-full rounded-full bg-neutral-900 dark:bg-neutral-100 ${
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

            <div className={`rounded-lg p-5 pb-10 ${paletteSurface.accent}`}>
              <div>
                <div className="mb-5">
                  <div className="flex items-start gap-4">
                    <FileTerminal
                      className="mt-0.5 h-5 w-5 flex-shrink-0 text-neutral-800 dark:text-neutral-100"
                      strokeWidth={1.6}
                    />
                    <div className="h-5 w-24 rounded-full bg-[radial-gradient(circle_at_1px_1px,rgba(23,23,23,0.18)_1px,transparent_0)] [background-size:8px_8px] dark:bg-[radial-gradient(circle_at_1px_1px,rgba(209,213,219,0.24)_1px,transparent_0)]" />
                  </div>
                </div>
                <div className="pl-9">
                  <div
                    className="relative overflow-hidden transition-[height] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={
                      previewHeight
                        ? { height: `${previewHeight}px` }
                        : undefined
                    }
                  >
                    {previewPhase === "out" ? (
                      <div className={previewExitAnimation}>
                        {topics[previewTopic].preview}
                      </div>
                    ) : null}
                    {previewPhase !== "out" ? (
                      <div
                        className={
                          previewPhase === "in" ? previewEnterAnimation : ""
                        }
                      >
                        {topics[previewTopic].preview}
                      </div>
                    ) : null}
                    <div
                      ref={previewMeasureRef}
                      className="pointer-events-none invisible"
                      aria-hidden="true"
                    >
                      {currentTopic.preview}
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex items-start gap-2 pl-9 pt-4 ">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 flex-shrink-0 text-neutral-800 dark:text-neutral-100"
                  strokeWidth={1.6}
                />
                <p className="text-[12px] leading-[1.45] text-neutral-800 dark:text-neutral-100 pt-[2px]">
                  {currentTopic.outcome}
                </p>
              </div>
            </div>
          </div>

          {/* <div className="rounded-lg bg-neutral-50/95 p-4 dark:bg-neutral-950/95">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_40px_minmax(0,1fr)_40px_minmax(0,1fr)] sm:items-stretch">
              <FlowNode
                icon={Terminal}
                label="Agent action"
                detail="Tool or connector call"
                active={activeTopic === 0}
                activeClass={paletteSurface.flow}
              />
              <FlowLine />
              <FlowNode
                icon={LockKeyhole}
                label="Consentry"
                detail="Policy is evaluated"
                active
                activeClass={paletteSurface.flow}
              />
              <FlowLine />
              <FlowNode
                icon={
                  activeTopic === 0
                    ? GitBranch
                    : activeTopic === 1
                      ? Clock3
                      : LayoutGrid
                }
                label={currentTopic.flowEnd}
                detail={currentTopic.flowDetail}
                active={activeTopic > 0}
                activeClass={paletteSurface.flow}
              />
            </div>
          </div> */}
        </div>
      </section>

      <Divider />

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-3 sm:gap-0 md:py-6">
        <div className="mx-auto md:flex md:items-center md:justify-center">
          <CircularBadge />
        </div>
        <div className="flex flex-col justify-center gap-3 sm:col-span-2 sm:px-6">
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
