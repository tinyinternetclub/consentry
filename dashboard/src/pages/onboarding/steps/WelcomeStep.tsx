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

interface Props {
  onNext: () => void;
}

const features = [
  {
    icon: ShieldCheck,
    title: "Policy Enforcement",
    intro: "Structured policies with:",
    bullets: ["toggles,", "allowlists across filesystem,", "and more."],
  },
  {
    icon: MessageSquare,
    title: "Conversational Consent",
    intro: "Rich blocking and consent flows via:",
    bullets: ["Telegram, Slack,", "CLI,", "or any messaging interface."],
  },
  {
    icon: LayoutGrid,
    title: "Visual Dashboard",
    intro: "Review:",
    bullets: ["sessions,", "events,", "and policies."],
  },
];

export default function WelcomeStep({ onNext }: Props) {
  return (
    <StepContainer>
      {/* Hero */}
      <div className="flex flex-col sm:grid sm:grid-cols-3 pb-6 gap-8 sm:gap-0">
        <div className="order-2 sm:order-1 sm:col-span-2 sm:pr-6 space-y-4">
          <h2 className="text-[18px] min-[400px]:text-[24px] sm:text-[22px] font-normal text-neutral-900 dark:text-neutral-100 leading-tight break-all text-center sm:text-left">
            Welcome to Consentry
          </h2>
          <p className="text-[13px] min-[400px]:text-[14px] font-normal text-neutral-600 dark:text-neutral-400 leading-[1.6] text-center sm:text-left">
            A local MCP policy enforcement layer that prevents out-of-scope
            actions and surfaces structured consent with rich context.
          </p>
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
                <h3 className="mt-6 text-[15px] font-normal text-neutral-900 dark:text-neutral-100 leading-snug break-all md:break-normal">
                  {f.title}
                </h3>
                <p className="mt-4 text-[13px] font-normal text-neutral-700 dark:text-neutral-400 leading-[1.55]">
                  {f.intro}
                </p>
                <ul className="mt-1 space-y-0.5">
                  {f.bullets.map((b, j) => (
                    <li
                      key={j}
                      className="text-[13px] font-normal text-neutral-700 dark:text-neutral-400 leading-[1.55] flex items-start gap-2"
                    >
                      <span className="mt-[7px] w-[3px] h-[3px] rounded-full bg-neutral-700 dark:bg-neutral-500 flex-shrink-0" />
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
          <p className="text-[13px] font-normal text-neutral-700 dark:text-neutral-400 leading-[1.6] text-center md:text-left">
            This wizard will import your OpenClaw config, set your policy
            preset, configure server trust, and choose your verbosity
            preference. Takes about{" "}
            <span className="font-medium text-neutral-900 dark:text-neutral-100">
              2 minutes
            </span>
            .
          </p>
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
