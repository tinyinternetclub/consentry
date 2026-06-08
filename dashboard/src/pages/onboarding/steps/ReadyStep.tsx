import { Monitor, Terminal, Cpu } from "lucide-react";
import type { OnboardingState } from "../OnboardingWizard";
import StepContainer from "../../../components/ui/StepContainer";
import { Typography } from "../../../components/ui/Typography";
import { useDetectedClients } from "../../../hooks/useDetectedClients";

interface Props {
  state: OnboardingState;
}

export default function ReadyStep({ state }: Props) {
  const { detected: detectedClients } = useDetectedClients();
  const aiProviderLabel =
    state.ai.provider === "ollama"
      ? "Local model"
      : state.ai.provider === "anthropic"
        ? "Anthropic"
        : "OpenAI-compatible";
  const clientItems = [
    state.clients.includes("claude-desktop")
      ? { icon: Monitor, label: "Claude Desktop" }
      : null,
    state.clients.includes("claude-code")
      ? { icon: Terminal, label: "Claude Code" }
      : null,
    detectedClients.openClaw ? { icon: Cpu, label: "OpenClaw" } : null,
    detectedClients.picoClaw ? { icon: Cpu, label: "PicoClaw" } : null,
    detectedClients.zeroClaw ? { icon: Cpu, label: "ZeroClaw" } : null,
  ].filter(
    (item): item is { icon: typeof Monitor; label: string } => item !== null,
  );

  return (
    <StepContainer>
      <div
        className="text-center space-y-3 min-w-full onboarding-reveal"
        style={{ ["--reveal-delay" as string]: "40ms" }}
      >
        <div className="ready-badge relative mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-[url('/bg-dots.png')] bg-[length:255px_auto] bg-center dark:bg-[linear-gradient(rgba(10,10,10,0.76),rgba(10,10,10,0.76)),url('/bg-dots.png')] dark:bg-[length:255px_auto]">
          <svg
            viewBox="0 0 64 64"
            aria-hidden="true"
            className="ready-badge-icon relative z-10 h-10 w-10"
          >
            <circle
              cx="32"
              cy="32"
              r="18"
              pathLength="100"
              className="ready-badge-ring"
            />
            <path
              d="M24 32.5 29.5 38 40.5 26.5"
              pathLength="100"
              className="ready-badge-check"
            />
          </svg>
        </div>
        <Typography variant="h2" weight="light" className="break-normal pb-0 text-[22px] min-[400px]:text-1xl md:pr-6">Ready to Go</Typography>
        <Typography variant="muted">
          You're set up! Here's a quick recap of what's configured.
        </Typography>
      </div>

      <div
        className="rounded-xl border border-neutral-200 bg-white divide-y divide-neutral-100 dark:border-neutral-800 dark:bg-neutral-950 dark:divide-neutral-800 onboarding-reveal"
        style={{ ["--reveal-delay" as string]: "120ms" }}
      >
        <div className="mt-1 grid gap-3 px-5 py-4 md:grid-cols-[170px_minmax(0,1fr)] md:gap-6">
          <Typography
            variant="small"
            uppercase
            className="mt-0.5 tracking-wider text-neutral-500 dark:text-neutral-500"
          >
            Connected Clients
          </Typography>
          <div className="space-y-1.5">
            {clientItems.map((item) => (
              <div key={item.label} className="flex items-start gap-2">
                <item.icon
                  className="mt-0.5 h-3.5 w-3.5 text-neutral-400 dark:text-neutral-300"
                  strokeWidth={1}
                />
                <Typography variant="muted" className="leading-none">
                  {item.label}
                </Typography>
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-3 px-5 py-4 md:grid-cols-[170px_minmax(0,1fr)] md:gap-6">
          <Typography
            variant="small"
            uppercase
            className="mt-1 tracking-wider text-neutral-500 dark:text-neutral-500"
          >
            AI Classification
          </Typography>
          <div className="space-y-1.5">
            <Typography variant="muted" as="p" className="leading-none">
              {aiProviderLabel}
            </Typography>
            <Typography variant="muted" as="p" className="font-mono break-all">
              {state.ai.model}
            </Typography>
          </div>
        </div>

        <div className="grid gap-3 px-5 py-4 md:grid-cols-[170px_minmax(0,1fr)] md:gap-6">
          <Typography
            variant="small"
            uppercase
            className="mt-1 tracking-wider text-neutral-500 dark:text-neutral-500"
          >
            Policy Preset
          </Typography>
          <div className="space-y-1.5">
            <Typography
              variant="muted"
              as="p"
              className="capitalize leading-none"
            >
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
