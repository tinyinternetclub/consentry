import {
  ArrowRight,
  ShieldCheck,
  MessageSquare,
  LayoutGrid,
} from "lucide-react";
import StepContainer from "../../../components/ui/StepContainer";
import Button from "../../../components/ui/Button";
import ThreeColumnBar from "../../../components/ui/ThreeColumnBar";
import { CircularBadge } from "../../../components/ui/CircularBadge";
import { Typography } from "../../../components/ui/Typography";

interface Props {
  onNext: () => void;
}

const features = [
  {
    icon: ShieldCheck,
    title: "Policy Enforcement",
    lead: "Rules for every scope, set by you.",
    bullets: ["File access, web, shell commands", "Toggles and allowlists per scope"],
  },
  {
    icon: MessageSquare,
    title: "Consent Routing",
    lead: "Uncertain actions come to you first.",
    bullets: ["Via Slack, Telegram, or CLI", "Full context on every request"],
  },
  {
    icon: LayoutGrid,
    title: "Visual Dashboard",
    lead: "One view of everything that happened.",
    bullets: ["Sessions, tool calls, decisions", "Timelines and policy controls"],
  },
];

export default function WelcomeStep({ onNext }: Props) {
  return (
    <StepContainer>
      {/* Hero */}
      <div className="flex flex-col sm:grid sm:grid-cols-3 pb-6 gap-8 sm:gap-0">
        <div className="order-2 sm:order-1 sm:col-span-2 sm:pr-6 space-y-4">
          <Typography variant="hero">Welcome to Consentry</Typography>
          <Typography variant="lead" as="p">
            Consentry sits between Claude and your tools. It enforces your
            policies before every action — and routes anything uncertain to you
            for approval, with full context on what's being asked and why.
          </Typography>
        </div>
        <div className="mx-auto md:order-1 sm:order-2 sm:pl-6 md:flex md:items-center md:justify-start sm:justify-end">
          <img
            src="/shield-check.png"
            alt="Shield with checkmark"
            className="w-40 md:w-24 sm:w-full object-contain dark:opacity-80"
          />
        </div>
      </div>

      {/* Divider */}
      <div className="h-px bg-neutral-200 dark:bg-neutral-800" />

      {/* Features */}
      <ThreeColumnBar
        columnPadding="py-0"
        columns={
          features.map((f) => ({
            content: (
              <>
                <f.icon
                  className="w-[24px] h-[24px] text-neutral-500 dark:text-neutral-200"
                  strokeWidth={1}
                />
                <Typography variant="h3" className="py-4 leading-5">{f.title}</Typography>
                <Typography variant="body" size="sm" className="leading-[1.55]">
                  {f.lead}
                </Typography>
                <ul className="mt-1.5 space-y-1">
                  {f.bullets.map((b, j) => (
                    <li
                      key={j}
                      className="text-[13px] font-normal text-neutral-600 dark:text-neutral-400 leading-[1.5] flex items-start gap-2"
                    >
                      <span className="mt-[6px] w-[3px] h-[3px] rounded-full bg-neutral-400 dark:bg-neutral-500 flex-shrink-0" />
                      {b}
                    </li>
                  ))}
                </ul>
              </>
            ),
          })) as [
            { content: React.ReactNode },
            { content: React.ReactNode },
            { content: React.ReactNode },
          ]
        }
      />

      <div className="h-px bg-neutral-200 dark:bg-neutral-800" />

      {/* Setup info */}
      <div className="grid grid-cols-1 sm:grid-cols-3 md:pt-10 gap-6 sm:gap-0">
        <div className="mx-auto md:flex mdLitems-center md:justify-center">
          <CircularBadge />
        </div>
        <div className="sm:col-span-2 sm:px-6 sm:border-l border-neutral-200/0 dark:border-neutral-800/0 flex items-center">
          <Typography variant="body" size="default" className="leading-5 text-neutral-600">
            This wizard will connect your AI clients, set your enforcement
            policy, and get you up and running. Takes about{" "}
            <Typography variant="body" weight="semibold" as="span">
              2 minutes
            </Typography>
            .
          </Typography>
        </div>
      </div>

      {/* Divider + Next button */}
      <div className="pt-0 pb-10">
        <Button variant="primary" fullWidth icon={ArrowRight} onClick={onNext}>
          Next
        </Button>
      </div>
    </StepContainer>
  );
}
