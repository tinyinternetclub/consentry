import { CheckCircle2, Monitor, Terminal, ShieldCheck, ArrowRight } from "lucide-react";
import type { OnboardingState } from "../OnboardingWizard";
import StepContainer from "../../../components/ui/StepContainer";
import { Typography } from "../../../components/ui/Typography";
import Button from "../../../components/ui/Button";

interface Props {
  state: OnboardingState;
  onComplete: () => void;
}

export default function ReadyStep({ state, onComplete }: Props) {
  return (
    <StepContainer>
      <div className="text-center space-y-3 min-w-full">
        <div
          className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto"
          style={{
            backgroundImage: 'url(/bg-gray.png)',
            backgroundSize: '255px auto',
            backgroundPosition: 'center center',
          }}
        >
          <CheckCircle2 className="w-8 h-8 text-neutral-600" strokeWidth={1} />
        </div>
        <Typography variant="hero" size="large">Ready to Go</Typography>
        <Typography variant="muted">
          You're set up. Here's what Consentry is configured to do.
        </Typography>
      </div>

      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl divide-y divide-neutral-100 dark:divide-neutral-800">
        <div className="px-5 py-4 flex items-start gap-3">
          <Monitor
            className="w-6 h-6 text-neutral-400 dark:text-neutral-500 mt-0.5"
            strokeWidth={1}
          />
          <div className="flex-1 space-y-2">
            <Typography variant="body" weight="medium" as="p">
              AI Clients
            </Typography>
            <div className="flex flex-col gap-1">
              {state.clients.includes("claude-desktop") && (
                <div className="flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5 text-neutral-400" strokeWidth={1.5} />
                  <Typography variant="muted" size="sm">Claude Desktop</Typography>
                </div>
              )}
              {state.clients.includes("claude-code") && (
                <div className="flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-neutral-400" strokeWidth={1.5} />
                  <Typography variant="muted" size="sm">Claude Code</Typography>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="px-5 py-4 flex items-center gap-3">
          <ShieldCheck
            className="w-6 h-6 text-neutral-400 dark:text-neutral-500"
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

      <div className="pt-6 pb-2">
        <Button
          variant="primary"
          fullWidth
          icon={ArrowRight}
          onClick={onComplete}
        >
          Open Dashboard
        </Button>
      </div>

      <Typography variant="muted" size="sm" className="text-center pb-6">
        Everything here can be changed from the dashboard.
      </Typography>
    </StepContainer>
  );
}
