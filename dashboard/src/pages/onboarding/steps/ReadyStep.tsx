import { CheckCircle2, Monitor, Terminal, ShieldCheck, Puzzle, Cpu } from "lucide-react";
import type { OnboardingState } from "../OnboardingWizard";
import StepContainer from "../../../components/ui/StepContainer";
import { Typography } from "../../../components/ui/Typography";
import { useExtensions } from "../../../hooks/useExtensions";
import { useDetectedClients } from "../../../hooks/useDetectedClients";

interface Props {
  state: OnboardingState;
}

export default function ReadyStep({ state }: Props) {
  const { extensions } = useExtensions();
  const { detected: detectedClients } = useDetectedClients();
  const openclawDetected = extensions.length > 0;

  return (
    <StepContainer>
      <div
        className="text-center space-y-3 min-w-full onboarding-reveal"
        style={{ ["--reveal-delay" as string]: "40ms" }}
      >
        <div className="relative mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-[url('/bg-dots.png')] bg-[length:255px_auto] bg-center dark:bg-[linear-gradient(rgba(10,10,10,0.76),rgba(10,10,10,0.76)),url('/bg-dots.png')] dark:bg-[length:255px_auto]">
          <CheckCircle2
            className="relative z-10 h-8 w-8 text-white"
            strokeWidth={1}
          />
        </div>
        <Typography variant="hero" size="large">Ready to Go</Typography>
        <Typography variant="muted">
          You're set up. Here's what you selected during onboarding.
        </Typography>
      </div>

      <div
        className="rounded-xl border border-neutral-200 bg-white divide-y divide-neutral-100 dark:border-neutral-800 dark:bg-neutral-950 dark:divide-neutral-800 onboarding-reveal"
        style={{ ["--reveal-delay" as string]: "120ms" }}
      >
        <div className="px-5 py-4 flex items-start gap-3">
          <Monitor
            className="mt-0.5 h-6 w-6 text-neutral-400 dark:text-neutral-300"
            strokeWidth={1}
          />
          <div className="flex-1 space-y-2">
            <Typography variant="body" weight="medium" as="p">
              AI Clients
            </Typography>
            <div className="flex flex-col gap-1">
              {state.clients.includes("claude-desktop") && (
                <div className="flex items-center gap-1.5">
                  <Monitor className="h-3.5 w-3.5 text-neutral-400 dark:text-neutral-300" strokeWidth={1.5} />
                  <Typography variant="muted" size="sm">Claude Desktop</Typography>
                </div>
              )}
              {state.clients.includes("claude-code") && (
                <div className="flex items-center gap-1.5">
                  <Terminal className="h-3.5 w-3.5 text-neutral-400 dark:text-neutral-300" strokeWidth={1.5} />
                  <Typography variant="muted" size="sm">Claude Code</Typography>
                </div>
              )}
              {openclawDetected && (
                <div className="flex items-center gap-1.5">
                  <Puzzle className="h-3.5 w-3.5 text-neutral-400 dark:text-neutral-300" strokeWidth={1.5} />
                  <Typography variant="muted" size="sm">OpenClaw</Typography>
                </div>
              )}
              {detectedClients.picoClaw && (
                <div className="flex items-center gap-1.5">
                  <Cpu className="h-3.5 w-3.5 text-neutral-400 dark:text-neutral-300" strokeWidth={1.5} />
                  <Typography variant="muted" size="sm">PicoClaw</Typography>
                </div>
              )}
              {detectedClients.zeroClaw && (
                <div className="flex items-center gap-1.5">
                  <Cpu className="h-3.5 w-3.5 text-neutral-400 dark:text-neutral-300" strokeWidth={1.5} />
                  <Typography variant="muted" size="sm">ZeroClaw</Typography>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="px-5 py-4 flex items-center gap-3">
          <ShieldCheck
            className="h-6 w-6 text-neutral-400 dark:text-neutral-300"
            strokeWidth={1}
          />
          <div className="flex-1 space-y-2">
            <Typography variant="body" weight="medium" as="p">
              Policy Preset
            </Typography>
            <Typography variant="muted" size="sm" as="p" className="capitalize">
              {state.preset}
            </Typography>
          </div>
        </div>
      </div>

      <Typography
        variant="muted"
        size="sm"
        className="text-center onboarding-reveal"
        style={{ ["--reveal-delay" as string]: "180ms" }}
      >
        Everything here can be changed from the dashboard.
      </Typography>
    </StepContainer>
  );
}
