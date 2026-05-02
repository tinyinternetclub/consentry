import { CheckCircle2, Users, ShieldCheck, ArrowRight } from "lucide-react";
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
        <div className="w-16 h-16 rounded-2xl bg-[#9CCCD0] flex items-center justify-center mx-auto shadow-lg shadow-[#9CCCD0]/20">
          <CheckCircle2 className="w-8 h-8 text-white" strokeWidth={1} />
        </div>
        <Typography variant="hero" size="large">Ready to Go</Typography>
        <Typography variant="muted">
          You're set up. Here's what Consentry is configured to do.
        </Typography>
      </div>

      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-xl divide-y divide-neutral-100 dark:divide-neutral-800">
        <div className="px-5 py-4 flex items-center gap-3">
          <Users
            className="w-6 h-6 text-neutral-400 dark:text-neutral-500"
            strokeWidth={1}
          />
          <div className="flex-1 space-y-2">
            <Typography variant="body" weight="medium" as="p">
              Agents
            </Typography>
            <Typography variant="muted" size="sm" as="p">
              {state.agents.length} agents imported
            </Typography>
          </div>
          <div className="flex -space-x-1">
            {state.agents.slice(0, 4).map((a) => (
              <div
                key={a.key}
                className="w-7 h-7 rounded-full bg-neutral-200 dark:bg-neutral-700 border-2 border-white dark:border-neutral-900 flex items-center justify-center"
                title={a.name}
              >
                <span className="text-[10px] font-semibold text-neutral-600 dark:text-neutral-300">
                  {a.name.charAt(0).toUpperCase()}
                </span>
              </div>
            ))}
            {state.agents.length > 4 && (
              <div className="w-7 h-7 rounded-full bg-neutral-100 dark:bg-neutral-800 border-2 border-white dark:border-neutral-900 flex items-center justify-center">
                <span className="text-[10px] font-medium text-neutral-500 dark:text-neutral-400">
                  +{state.agents.length - 4}
                </span>
              </div>
            )}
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
