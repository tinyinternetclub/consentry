import { ChevronDown, Cpu, Globe, KeyRound } from "lucide-react";
import type { OnboardingState } from "../OnboardingWizard";
import StepContainer from "../../../components/ui/StepContainer";
import SectionHeader from "../../../components/ui/SectionHeader";
import { Typography } from "../../../components/ui/Typography";
import { cn } from "../../../lib/utils";

interface Props {
  state: OnboardingState;
  setState: React.Dispatch<React.SetStateAction<OnboardingState>>;
}

export type AIProviderOption = "anthropic" | "openai-compatible" | "ollama";

const PROVIDER_ORDER: AIProviderOption[] = [
  "ollama",
  "anthropic",
  "openai-compatible",
];

const PROVIDER_DEFAULTS: Record<
  AIProviderOption,
  {
    baseUrl: string;
    model: string;
    needsKey: boolean;
    label: string;
    summary: string;
  }
> = {
  anthropic: {
    baseUrl: "https://api.anthropic.com",
    model: "claude-haiku-4-5-20251001",
    needsKey: true,
    label: "Anthropic",
    summary:
      "Use Anthropic directly if you want classification to run through a Claude model.",
  },
  "openai-compatible": {
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    needsKey: true,
    label: "OpenAI-compatible",
    summary:
      "Use any OpenAI-style endpoint that supports chat completions and your preferred model.",
  },
  ollama: {
    baseUrl: "http://localhost:11434/v1",
    model: "qwen2.5:7b",
    needsKey: false,
    label: "Ollama (local)",
    summary:
      "Keep classification local by pointing Consentry at an Ollama-served model on your machine.",
  },
};

function ProviderAccordionItem({
  label,
  summary,
  selected,
  onClick,
  icon: Icon,
  children,
}: {
  label: string;
  summary: string;
  selected: boolean;
  onClick: () => void;
  icon: typeof Cpu;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-[4px] border transition-colors",
        selected
          ? "border-sage-300 bg-sage-50 dark:border-sage-600 dark:bg-sage-900/40"
          : "border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900",
      )}
    >
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-start gap-4 px-5 py-5 text-left"
      >
        <div
          className={cn(
            "mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[4px]",
            selected
              ? "bg-sage-200 text-sage-700 dark:bg-sage-700 dark:text-sage-100"
              : "bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400",
          )}
        >
          <Icon className="h-4.5 w-4.5 p-0.5" strokeWidth={1} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-4">
            <Typography
              variant="body"
              weight="medium"
              as="span"
              className="pt-0.5 text-[15px] text-neutral-900 dark:text-neutral-100"
            >
              {label}
            </Typography>
            <ChevronDown
              className={cn(
                "h-4 w-4 flex-shrink-0 text-neutral-400 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] dark:text-neutral-500",
                selected && "rotate-180",
              )}
              strokeWidth={1.5}
            />
          </div>
          <Typography variant="muted" size="sm" className="mt-1 pr-8">
            {summary}
          </Typography>
        </div>
      </button>
      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          selected ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="overflow-hidden">
          <div
            className={cn(
              "px-5 py-5",
              selected
                ? "border-t border-sage-200 dark:border-sage-700"
                : "border-t border-neutral-200 dark:border-neutral-800",
            )}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  required = false,
  accent = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
  accent?: boolean;
}) {
  return (
    <label className="space-y-2">
      <div className="flex items-center gap-2">
        <Typography
          variant="small"
          uppercase
          className="tracking-wider text-neutral-800 dark:text-neutral-200"
        >
          {label}
        </Typography>
        {required ? (
          <span className="text-[11px] text-neutral-600 dark:text-neutral-300">
            Required
          </span>
        ) : null}
      </div>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={cn(
          "w-full rounded-[4px] bg-white px-3 py-2 text-[14px] text-neutral-800 placeholder:text-neutral-400 focus:outline-none focus:ring-1 dark:bg-neutral-900 dark:text-neutral-200 dark:placeholder:text-neutral-600",
          accent
            ? "border border-sage-200 focus:ring-sage-300 dark:border-sage-700 dark:focus:ring-sage-600"
            : "border border-neutral-200 focus:ring-neutral-400 dark:border-neutral-700 dark:focus:ring-neutral-500",
        )}
      />
    </label>
  );
}

export default function AISetupStep({ state, setState }: Props) {
  const setAiState = (patch: Partial<OnboardingState["ai"]>) => {
    setState((prev) => ({
      ...prev,
      ai: {
        ...prev.ai,
        ...patch,
      },
    }));
  };

  const handleProviderSelect = (provider: AIProviderOption) => {
    const defaults = PROVIDER_DEFAULTS[provider];
    setAiState({
      provider,
      baseUrl: defaults.baseUrl,
      model: defaults.model,
      apiKey: provider === "ollama" ? "" : state.ai.apiKey,
    });
  };

  return (
    <StepContainer>
      <div
        className="onboarding-reveal"
        style={{ ["--reveal-delay" as string]: "40ms" }}
      >
        <SectionHeader
          title="Set Up AI Classification"
          description="Choose the provider Consentry should use when a tool is missing from the built-in catalog."
          ruled={false}
        />
      </div>

      <div
        className="onboarding-reveal"
        style={{ ["--reveal-delay" as string]: "120ms" }}
      >
        <Typography
          variant="small"
          uppercase
          className="mb-1 tracking-wider pb-2 text-neutral-800 dark:text-neutral-200"
        >
          AI fallback
        </Typography>
        <Typography variant="muted" size="sm" className="pb-2">
          Accurate tool classification matters because Consentry relies on it to
          make better policy decisions for tools outside the built-in catalog.
        </Typography>
      </div>

      <div
        className="space-y-3 onboarding-reveal"
        style={{ ["--reveal-delay" as string]: "120ms" }}
      >
        {PROVIDER_ORDER.map((provider) => {
          const config = PROVIDER_DEFAULTS[provider];
          const isSelected = state.ai.provider === provider;

          return (
            <ProviderAccordionItem
              key={provider}
              selected={isSelected}
              onClick={() => handleProviderSelect(provider)}
              icon={
                provider === "ollama"
                  ? Cpu
                  : provider === "anthropic"
                    ? KeyRound
                    : Globe
              }
              label={config.label}
              summary={config.summary}
            >
              <div className="space-y-5">
                <div className="grid gap-5 md:grid-cols-2 md:gap-x-6 md:gap-y-5">
                  <Field
                    label="Base URL"
                    value={state.ai.baseUrl}
                    onChange={(value) => setAiState({ baseUrl: value })}
                    placeholder={config.baseUrl}
                    required
                    accent={isSelected}
                  />
                  <Field
                    label="Model"
                    value={state.ai.model}
                    onChange={(value) => setAiState({ model: value })}
                    placeholder={config.model}
                    required
                    accent={isSelected}
                  />
                  {config.needsKey ? (
                    <div className="md:col-span-2">
                      <Field
                        label="API key"
                        value={state.ai.apiKey}
                        onChange={(value) => setAiState({ apiKey: value })}
                        placeholder="sk-..."
                        type="password"
                        required
                        accent={isSelected}
                      />
                    </div>
                  ) : null}
                </div>
              </div>
            </ProviderAccordionItem>
          );
        })}
      </div>
    </StepContainer>
  );
}
