import { useState, useRef, useLayoutEffect } from "react";
import { ClipboardList, Activity, Server } from "lucide-react";
import StatsCard from "./StatsCard";
import ThemeToggle from "../../components/ui/ThemeToggle";
import SectionHeader from "../../components/ui/SectionHeader";
import EventTable, { EventRow } from "../../components/ui/EventTable";
import ThreeColumnBar from "../../components/ui/ThreeColumnBar";
import { DotBackground } from "../../components/ui/DotBackground";

const TABS = ["Home", "Activity", "Servers", "Organization"];

const CONTENT_MAX = 560;
const OUTER_PAD = 24;

const ELEVATED_ROWS: EventRow[] = [
  {
    timestamp: "Apr 26, 9:58 AM",
    agent: "claude-3-5",
    tool: "bash",
    risk: "critical",
  },
  {
    timestamp: "Apr 26, 9:46 AM",
    agent: "code-agent",
    tool: "write_file",
    risk: "high",
  },
  {
    timestamp: "Apr 26, 9:29 AM",
    agent: "claude-3-5",
    tool: "computer_use",
    risk: "high",
  },
  {
    timestamp: "Apr 26, 9:00 AM",
    agent: "research-bot",
    tool: "web_search",
    risk: "medium",
  },
];

const ALL_ROWS: EventRow[] = [
  {
    timestamp: "Apr 26, 9:58 AM",
    agent: "claude-3-5",
    tool: "bash",
    risk: "critical",
  },
  {
    timestamp: "Apr 26, 9:46 AM",
    agent: "code-agent",
    tool: "write_file",
    risk: "high",
  },
  {
    timestamp: "Apr 26, 9:29 AM",
    agent: "claude-3-5",
    tool: "computer_use",
    risk: "high",
  },
  {
    timestamp: "Apr 26, 9:00 AM",
    agent: "research-bot",
    tool: "web_search",
    risk: "medium",
  },
  {
    timestamp: "Apr 26, 9:00 AM",
    agent: "code-agent",
    tool: "read_file",
    risk: "low",
  },
  {
    timestamp: "Apr 26, 8:00 AM",
    agent: "claude-3-5",
    tool: "str_replace_editor",
    risk: "low",
  },
  {
    timestamp: "Apr 26, 8:00 AM",
    agent: "research-bot",
    tool: "mcp_call",
    risk: "medium",
  },
  {
    timestamp: "Apr 26, 7:00 AM",
    agent: "code-agent",
    tool: "bash",
    risk: "high",
  },
  {
    timestamp: "Apr 26, 6:00 AM",
    agent: "claude-3-5",
    tool: "write_file",
    risk: "low",
  },
  {
    timestamp: "Apr 26, 5:00 AM",
    agent: "research-bot",
    tool: "computer_use",
    risk: "medium",
  },
];

const PENDING_ROWS: EventRow[] = [
  {
    timestamp: "Apr 26, 2:42 PM",
    agent: "ha.set_thermostat",
    tool: "ha.set_thermostat",
    risk: "medium",
  },
  {
    timestamp: "Apr 25, 11:15 AM",
    agent: "notion.query_database",
    tool: "notion.query_database",
    risk: "low",
  },
];

const RECENT_ROWS: EventRow[] = [
  {
    timestamp: "Apr 26, 9:25 AM",
    agent: "Main Assistant",
    tool: "ha.set_thermostat",
    risk: "medium",
  },
  {
    timestamp: "Apr 26, 9:23 AM",
    agent: "Main Assistant",
    tool: "shell.exec",
    risk: "high",
  },
  {
    timestamp: "Apr 26, 9:21 AM",
    agent: "Main Assistant",
    tool: "script.run",
    risk: "critical",
  },
  {
    timestamp: "Apr 26, 9:03 AM",
    agent: "DevOps Agent",
    tool: "cron.create",
    risk: "high",
  },
  {
    timestamp: "Apr 26, 8:58 AM",
    agent: "Data Analyst",
    tool: "file.write",
    risk: "low",
  },
  {
    timestamp: "Apr 26, 8:53 AM",
    agent: "Data Analyst",
    tool: "notion.query_database",
    risk: "medium",
  },
  {
    timestamp: "Apr 26, 8:48 AM",
    agent: "DevOps Agent",
    tool: "shell.exec",
    risk: "medium",
  },
  {
    timestamp: "Apr 26, 8:43 AM",
    agent: "DevOps Agent",
    tool: "github.create_pr",
    risk: "low",
  },
];

const FILTER_OPTIONS = {
  Risk: ["Critical", "High", "Medium", "Low"],
  Agent: [
    "claude-3-5",
    "code-agent",
    "research-bot",
    "Main Assistant",
    "DevOps Agent",
    "Data Analyst",
  ],
  Categories: ["Filesystem", "Network", "Shell"],
  Tool: ["bash", "write_file", "shell.exec", "web_search", "script.run"],
};

interface TabIndicatorState {
  left: number;
  width: number;
}

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState(0);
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
    <div key="home">
      <section className="mb-8">
        <ThreeColumnBar
          columnPadding="py-0"
          columns={[
            {
              content: (
                <StatsCard
                  icon={ClipboardList}
                  label="Pending Consents"
                  value={2}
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

      <div className="h-px bg-neutral-200 dark:bg-neutral-800" />

      <div className="mb-8" />

      <section className="mb-12">
        <SectionHeader
          title="Pending Consents"
          description="Events flagged as high risk in the past 48 hours based on your policy at the time"
        />
        <EventTable
          rows={PENDING_ROWS}
          showResolution
          showFooter
          footerRight={
            <button className="bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 px-4 py-2 rounded text-sm font-medium">
              Save
            </button>
          }
        />
      </section>

      <div className="h-px bg-neutral-200 dark:bg-neutral-800 mb-8" />

      <section>
        <SectionHeader
          title="Recent calls"
          description="Recent calls in the past 24 hours based on your policy at the time"
        />
        <EventTable
          rows={RECENT_ROWS}
          showFooter
          footerRight={
            <button className="text-sm text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors">
              View all
            </button>
          }
        />
      </section>
    </div>,

    // Activity
    <div key="activity">
      <section className="pt-8">
        <SectionHeader
          title="Overview"
          description="A summary of policy enforcement activity over the selected time window."
        />
        <div
          className="w-full rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-[13px] text-neutral-400 dark:text-neutral-600"
          style={{ height: 180 }}
        >
          Chart placeholder
        </div>
      </section>

      <div className="h-px bg-neutral-200 dark:bg-neutral-800 my-8" />

      <section>
        <SectionHeader
          title="Elevated Risk"
          description="Events flagged as high risk in the past 48 hours based on your policy at the time."
        />
        <EventTable rows={ELEVATED_ROWS} />
      </section>

      <div className="h-px bg-neutral-200 dark:bg-neutral-800 my-8" />

      <section>
        <SectionHeader
          title="All"
          description="All events flagged as high risk in the past 48 hours based on your policy at the time."
        />
        <EventTable
          rows={ALL_ROWS}
          showFilterBar
          filterOptions={FILTER_OPTIONS}
          showFooter
          footerLeft={
            <>
              <span className="font-medium">12</span>
              <span>Tool Triggers</span>
            </>
          }
          footerRight="Viewing 1–10 of 12 Scans"
        />
      </section>
    </div>,

    // Servers
    <div key="servers" className="pt-16 flex items-center justify-center">
      <p className="text-sm text-neutral-400 dark:text-neutral-500">
        Servers — coming soon
      </p>
    </div>,

    // Organization
    <div key="organization" className="pt-16 flex items-center justify-center">
      <p className="text-sm text-neutral-400 dark:text-neutral-500">
        Organization — coming soon
      </p>
    </div>,
  ];

  const direction = activeTab > prevTab ? 1 : -1;

  return (
    <DotBackground>
      <div className="relative min-h-screen  dark:bg-neutral-950 flex flex-col transition-colors duration-200">
        <header className="h-14 flex items-center flex-shrink-0">
          <div className="w-full mx-auto px-6 flex items-center justify-between">
            <span className="font-medium text-[18px] text-neutral-900 dark:text-neutral-100 tracking-tight">
              Consentry
            </span>
            <ThemeToggle />
          </div>
        </header>

        <div className="min-h-screen flex flex-col transition-colors duration-200 mx-auto w-full max-w-[624px]">
          {/* Tab bar */}
          <div className="">
            <div className="mt-10 md:mt-10 w-full mx-auto max-w-[624px] px-6">
              <div className="z-10 overflow-x-auto scrollbar-thin pr-2 bg-b">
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
                      className={`relative text-3xl pb-2.5 transition-colors font-normal leading-tight tracking-tight text-[22px] min-[400px]:text-[25px] sm:text-[28px]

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
          </div>

          {/* Content with slide+fade animation */}
          <div
            className="w-full mx-auto px-6 pb-16 overflow-hidden"
            style={{ maxWidth: CONTENT_MAX + OUTER_PAD * 2 }}
          >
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
        </div>
      </div>
    </DotBackground>
  );
}
