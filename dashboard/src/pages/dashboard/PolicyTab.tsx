import { useState, useEffect, useCallback, useRef } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Folder,
  Globe,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Terminal,
} from "lucide-react";
import { api } from "../../lib/api";
import Divider from "../../components/ui/Divider";
import Panel from "../../components/ui/Panel";
import SectionHeader from "../../components/ui/SectionHeader";
import Toggle from "../../components/ui/Toggle";
import { Typography } from "../../components/ui/Typography";

const POLICY_DRAFT_STORAGE_KEY = "consentry-policy-draft";

// ─── Types ────────────────────────────────────────────────────────────────────

interface PolicyState {
  policy_id: string;
  filesystem: {
    mode: "project_only" | "unrestricted";
    restricted_paths: string[];
    block_hidden: boolean;
  };
  network: {
    enabled: boolean;
    allowed_domains: string[];
  };
  shell: {
    enabled: boolean;
    blocked_commands: string[];
  };
  dangerous_operations: {
    block_publish: boolean;
    block_cloud_cli: boolean;
  };
  persistence: {
    block_cron: boolean;
    block_launch_agents: boolean;
  };
  unknown_arguments: {
    behavior: "block" | "flag" | "allow";
  };
  failure_behavior: "fail_closed" | "fail_open";
  verbosity_mode: string;
}

type PresetKey = "strict" | "balanced" | "yolo";

// ─── Preset definitions ───────────────────────────────────────────────────────

const PRESET_CORE: Record<
  PresetKey,
  Omit<PolicyState, "policy_id" | "verbosity_mode">
> = {
  strict: {
    filesystem: {
      mode: "project_only",
      restricted_paths: ["~/.ssh", "~/.aws", "~/.gnupg", "~/.env"],
      block_hidden: true,
    },
    network: { enabled: false, allowed_domains: [] },
    shell: { enabled: false, blocked_commands: [] },
    dangerous_operations: { block_publish: true, block_cloud_cli: true },
    persistence: { block_cron: true, block_launch_agents: true },
    unknown_arguments: { behavior: "block" },
    failure_behavior: "fail_closed",
  },
  balanced: {
    filesystem: {
      mode: "project_only",
      restricted_paths: ["~/.ssh", "~/.aws", "~/.gnupg"],
      block_hidden: true,
    },
    network: { enabled: false, allowed_domains: [] },
    shell: { enabled: true, blocked_commands: ["git push", "rm -rf /"] },
    dangerous_operations: { block_publish: true, block_cloud_cli: true },
    persistence: { block_cron: true, block_launch_agents: true },
    unknown_arguments: { behavior: "flag" },
    failure_behavior: "fail_closed",
  },
  yolo: {
    filesystem: {
      mode: "unrestricted",
      restricted_paths: [],
      block_hidden: false,
    },
    network: { enabled: true, allowed_domains: [] },
    shell: { enabled: true, blocked_commands: [] },
    dangerous_operations: { block_publish: false, block_cloud_cli: false },
    persistence: { block_cron: false, block_launch_agents: false },
    unknown_arguments: { behavior: "allow" },
    failure_behavior: "fail_open",
  },
};

type ActivePreset = PresetKey | "custom";

function detectPreset(policy: PolicyState): ActivePreset {
  for (const [key, preset] of Object.entries(PRESET_CORE) as [
    PresetKey,
    (typeof PRESET_CORE)[PresetKey],
  ][]) {
    if (
      policy.filesystem.mode === preset.filesystem.mode &&
      policy.filesystem.block_hidden === preset.filesystem.block_hidden &&
      policy.network.enabled === preset.network.enabled &&
      policy.shell.enabled === preset.shell.enabled &&
      policy.dangerous_operations.block_publish ===
        preset.dangerous_operations.block_publish &&
      policy.dangerous_operations.block_cloud_cli ===
        preset.dangerous_operations.block_cloud_cli &&
      policy.persistence.block_cron === preset.persistence.block_cron &&
      policy.persistence.block_launch_agents ===
        preset.persistence.block_launch_agents &&
      policy.unknown_arguments.behavior === preset.unknown_arguments.behavior &&
      policy.failure_behavior === preset.failure_behavior
    )
      return key;
  }
  return "custom";
}

// ─── Preset card metadata ─────────────────────────────────────────────────────

const PRESET_CARDS: {
  key: PresetKey;
  icon: React.ElementType;
  label: string;
  badge?: string;
  bullets: string[];
}[] = [
  {
    key: "strict",
    icon: ShieldAlert,
    label: "Strict",
    bullets: [
      "No shell access",
      "No internet access",
      "Approval required outside safe defaults",
    ],
  },
  {
    key: "balanced",
    icon: ShieldCheck,
    label: "Balanced",
    badge: "Recommended",
    bullets: [
      "Project-focused access",
      "Risky commands blocked",
      "Unusual actions reviewed",
    ],
  },
  {
    key: "yolo",
    icon: ShieldOff,
    label: "YOLO",
    bullets: [
      "Very few safeguards",
      "Broad access by default",
      "Best for local, trusted setups",
    ],
  },
];

const PRESET_LABELS: Record<PresetKey, string> = {
  strict: "Strict",
  balanced: "Balanced",
  yolo: "YOLO",
};

function inferSourcePreset(policy: PolicyState): PresetKey | null {
  if (
    policy.policy_id === "strict" ||
    policy.policy_id === "balanced" ||
    policy.policy_id === "yolo"
  ) {
    return policy.policy_id;
  }

  const detected = detectPreset(policy);
  return detected === "custom" ? null : detected;
}

function normalizePolicyForComparison(policy: PolicyState) {
  return {
    filesystem: policy.filesystem,
    network: policy.network,
    shell: policy.shell,
    dangerous_operations: policy.dangerous_operations,
    persistence: policy.persistence,
    unknown_arguments: policy.unknown_arguments,
    failure_behavior: policy.failure_behavior,
    verbosity_mode: policy.verbosity_mode,
  };
}

function policiesMatch(policy: PolicyState, other: PolicyState) {
  return (
    JSON.stringify(normalizePolicyForComparison(policy)) ===
    JSON.stringify(normalizePolicyForComparison(other))
  );
}

// ─── Reusable primitives ──────────────────────────────────────────────────────

function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  labels,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  labels?: Partial<Record<T, string>>;
}) {
  return (
    <div className="flex rounded-md border border-neutral-200 dark:border-neutral-700 overflow-hidden text-[12px]">
      {options.map((opt) => (
        <button
          key={opt}
          onClick={() => onChange(opt)}
          className={`px-3 py-1.5 capitalize transition-colors ${
            value === opt
              ? "bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900"
              : "text-neutral-500 dark:text-neutral-500 hover:bg-neutral-50 dark:hover:bg-neutral-800"
          }`}
        >
          {labels?.[opt] ?? opt}
        </button>
      ))}
    </div>
  );
}

function ListEditor({
  value,
  onChange,
  placeholder,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
}) {
  const [text, setText] = useState(value.join("\n"));
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const isFocused = useRef(false);
  const lineCount = Math.max(2, text === "" ? 0 : text.split("\n").length);

  useEffect(() => {
    if (!isFocused.current) {
      setText(value.join("\n"));
    }
  }, [value]);

  return (
    <textarea
      value={text}
      onFocus={() => {
        isFocused.current = true;
      }}
      onBlur={(e) => {
        isFocused.current = false;
        const nextValue = e.target.value
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        onChange(nextValue);
        setText(nextValue.join("\n"));
      }}
      onChange={(e) => {
        setText(e.target.value);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          onChange(
            e.target.value
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean),
          );
        }, 300);
      }}
      placeholder={placeholder}
      rows={lineCount}
      className="w-full px-2.5 py-2 rounded-md border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-[12px] font-mono text-neutral-700 dark:text-neutral-300 placeholder:text-neutral-500 dark:placeholder:text-neutral-600 focus:outline-none focus:ring-1 focus:ring-neutral-400 resize-none"
    />
  );
}

// ─── Accordion section ────────────────────────────────────────────────────────

function ScopeSection({
  title,
  summary,
  description,
  children,
  defaultOpen,
  icon: Icon,
}: {
  title: string;
  summary: string;
  description: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  icon?: React.ElementType;
}) {
  const [open, setOpen] = useState(defaultOpen ?? false);

  return (
    <div>
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-start justify-between py-4 text-left gap-4"
      >
        <div className="space-y-0.5">
          <div className="flex items-baseline gap-2.5">
            {Icon && (
              <Icon
                className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500 shrink-0 translate-y-[1px]"
                strokeWidth={1.75}
              />
            )}
            <span className="text-[13px] font-medium text-neutral-800 dark:text-neutral-200">
              {title}
            </span>
            <span className="text-[12px] text-neutral-500 dark:text-neutral-600">
              {summary}
            </span>
          </div>
          {!open && (
            <p className="text-[12px] text-neutral-500 dark:text-neutral-600 leading-relaxed pr-4">
              {description}
            </p>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-neutral-500 shrink-0 mt-0.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          strokeWidth={1.5}
        />
      </button>
      {open && (
        <div className="pb-5 space-y-px">
          <p className="text-[12px] text-neutral-500 dark:text-neutral-600 leading-relaxed mb-4">
            {description}
          </p>
          {children}
        </div>
      )}
    </div>
  );
}

function ScopeRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-6 py-2.5">
      <div className="space-y-0.5 pt-0.5">
        <span className="text-[13px] font-medium text-neutral-800 dark:text-neutral-200">
          {label}
        </span>
        {hint && (
          <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-600">
            {hint}
          </p>
        )}
      </div>
      <div className="flex items-start gap-2 shrink-0 pt-2.5">{children}</div>
    </div>
  );
}

function ScopeRowSplit({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-3 py-2.5 md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:gap-6">
      <div className="space-y-0.5 pt-0.5">
        <span className="text-[13px] font-medium text-neutral-800 dark:text-neutral-200">
          {label}
        </span>
        {hint && (
          <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-600">
            {hint}
          </p>
        )}
      </div>
      <div className="justify-self-start pt-2.5 md:justify-self-end">
        {children}
      </div>
    </div>
  );
}

function ScopeGroup({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-[4px] border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
      {children}
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function PolicyTab() {
  const [policy, setPolicy] = useState<PolicyState | null>(null);
  const [savedPolicy, setSavedPolicy] = useState<PolicyState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<PolicyState>("/policy")
      .then((p) => {
        const rawDraft = window.sessionStorage.getItem(
          POLICY_DRAFT_STORAGE_KEY,
        );
        let draft: PolicyState | null = null;

        if (rawDraft) {
          try {
            draft = JSON.parse(rawDraft) as PolicyState;
          } catch {
            window.sessionStorage.removeItem(POLICY_DRAFT_STORAGE_KEY);
          }
        }

        setPolicy(draft ?? p);
        setSavedPolicy(p);
        setLoadError(null);
        setLoading(false);
      })
      .catch((err) => {
        setLoadError(
          err instanceof Error ? err.message : "Policy request failed",
        );
        setLoading(false);
      });
  }, []);

  const applyPreset = useCallback((key: PresetKey) => {
    setPolicy((prev) =>
      prev ? { ...prev, ...PRESET_CORE[key], policy_id: key } : null,
    );
  }, []);

  const isDirty =
    policy !== null &&
    savedPolicy !== null &&
    !policiesMatch(policy, savedPolicy);

  useEffect(() => {
    if (!policy || !savedPolicy) return;

    if (policiesMatch(policy, savedPolicy)) {
      window.sessionStorage.removeItem(POLICY_DRAFT_STORAGE_KEY);
      return;
    }

    window.sessionStorage.setItem(
      POLICY_DRAFT_STORAGE_KEY,
      JSON.stringify(policy),
    );
  }, [policy, savedPolicy]);

  useEffect(() => {
    if (!isDirty) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isDirty]);

  const handleSave = useCallback(async () => {
    if (!policy) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api.put("/policy", policy);
      setSavedPolicy(policy);
      window.sessionStorage.removeItem(POLICY_DRAFT_STORAGE_KEY);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }, [policy]);

  const handleReset = useCallback(async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const reset = await api.del<PolicyState>("/policy");
      setPolicy(reset);
      setSavedPolicy(reset);
      window.sessionStorage.removeItem(POLICY_DRAFT_STORAGE_KEY);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setSaving(false);
    }
  }, []);

  function patch<K extends keyof PolicyState>(key: K, value: PolicyState[K]) {
    setPolicy((prev) => (prev ? { ...prev, [key]: value } : null));
  }

  if (loading) {
    return (
      <div className="space-y-8 animate-pulse">
        <div className="h-16 rounded-[4px] bg-neutral-100 dark:bg-neutral-800 w-2/3" />
        <div className="grid grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-36 rounded-[4px] bg-neutral-100 dark:bg-neutral-800"
            />
          ))}
        </div>
        <div className="h-64 rounded-[4px] bg-neutral-100 dark:bg-neutral-800" />
      </div>
    );
  }

  if (!policy) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-neutral-500">Failed to load policy.</p>
        {loadError && (
          <p className="text-xs text-neutral-400">Error: {loadError}</p>
        )}
      </div>
    );
  }

  const activePreset = detectPreset(policy);
  const sourcePreset = inferSourcePreset(policy);
  const savedActivePreset = savedPolicy ? detectPreset(savedPolicy) : null;
  const presetSelection =
    activePreset === "custom" ? sourcePreset : activePreset;
  const hasCustomChanges = activePreset === "custom";
  const classificationLabel =
    activePreset === "custom" ? "Custom" : PRESET_LABELS[activePreset];
  const savedClassificationLabel =
    savedActivePreset === null
      ? null
      : savedActivePreset === "custom"
        ? "Custom"
        : PRESET_LABELS[savedActivePreset];
  const sourceLabel = sourcePreset ? PRESET_LABELS[sourcePreset] : null;
  const showPresetStatus =
    sourcePreset !== null &&
    (hasCustomChanges || activePreset !== sourcePreset);

  const fsSummary =
    policy.filesystem.mode === "project_only" ? "Project only" : "Unrestricted";
  const netSummary = policy.network.enabled
    ? policy.network.allowed_domains.length
      ? `${policy.network.allowed_domains.length} allowed domains`
      : "All domains allowed"
    : "Disabled";
  const shellSummary = policy.shell.enabled
    ? policy.shell.blocked_commands.length
      ? `${policy.shell.blocked_commands.length} blocked commands`
      : "Unrestricted"
    : "Disabled";
  const riskySummary =
    [
      policy.dangerous_operations.block_publish && "No publish",
      policy.dangerous_operations.block_cloud_cli && "No cloud CLI",
      policy.persistence.block_cron && "No cron",
    ]
      .filter(Boolean)
      .join(" · ") || "All allowed";
  const unknownSummary = {
    block: "Block",
    flag: "Ask first",
    allow: "Allow",
  }[policy.unknown_arguments.behavior];
  const failSummary =
    policy.failure_behavior === "fail_closed"
      ? "Block if checks fail"
      : "Allow if checks fail";

  return (
    <div className="space-y-12">
      {/* ── Page framing ────────────────────────────────────────────────── */}
      <SectionHeader
        title="Policy"
        description="Set how much access agents get. Start with a preset, then change details only if you need to."
        ruled={false}
      />

      {/* ── Protection level ─────────────────────────────────────────────── */}
      <section className="space-y-5">
        <div>
          <Typography
            variant="small"
            uppercase
            className="mb-1 tracking-wider pb-2"
          >
            Protection level
          </Typography>
          <Typography variant="muted" size="sm">
            This sets the default guardrails for files, internet access, and
            shell commands.
          </Typography>
        </div>

        <div className="grid grid-cols-1 gap-3 min-[540px]:grid-cols-2 md:grid-cols-3">
          {PRESET_CARDS.map(({ key, icon: Icon, label, badge, bullets }) => {
            const active = presetSelection === key;
            const modified = hasCustomChanges && sourcePreset === key;
            const statusBadge = modified ? "Modified" : badge;
            const statusBadgeClass = modified
              ? "bg-white text-sage-700 dark:bg-neutral-950 dark:text-sage-300"
              : "bg-sage-100 text-sage-600 dark:bg-sage-950/50 dark:text-sage-400";

            return (
              <button
                key={key}
                onClick={() => applyPreset(key)}
                data-active={active ? "true" : "false"}
                className={`policy-card-motion relative flex min-w-0 flex-col overflow-hidden text-left rounded-[4px] border p-[18px] ${
                  active
                    ? "border-sage-300 bg-sage-50 dark:border-sage-600 dark:bg-sage-900/30"
                    : "border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900 hover:border-neutral-300 dark:hover:border-neutral-700"
                } cursor-pointer`}
              >
                {active && (
                  <>
                    <div
                      aria-hidden="true"
                      className="policy-card-accent pointer-events-none absolute inset-x-0 top-0 h-28 opacity-70 [background-size:18px_18px] [background-image:radial-gradient(rgba(21,128,61,0.12)_1px,transparent_1px)] dark:opacity-80 dark:[background-image:radial-gradient(rgba(167,243,208,0.18)_1px,transparent_1px)]"
                    />
                    <div
                      aria-hidden="true"
                      className="policy-card-accent pointer-events-none absolute inset-0 hidden dark:block dark:bg-[linear-gradient(180deg,rgba(6,78,59,0.34),rgba(6,95,70,0.18)_34%,rgba(10,10,10,0.18))]"
                    />
                  </>
                )}
                <div className="relative z-[1] flex h-full flex-col gap-3">
                  <div className="relative flex flex-col gap-3">
                    {statusBadge && (
                      <span
                        key={statusBadge}
                        className={`policy-card-accent absolute right-0 top-0 rounded px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${statusBadgeClass}`}
                      >
                        {statusBadge}
                      </span>
                    )}
                    <div
                      className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-[4px] overflow-visible transition-[background-color,color,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        active
                          ? "bg-sage-200 text-sage-700 dark:bg-sage-800 dark:text-sage-100 scale-[1.03]"
                          : "bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400"
                      }`}
                    >
                      <Icon className="w-5 h-5" strokeWidth={1.5} />
                      {active && !modified && (
                        <span className="policy-card-accent absolute -right-[6px] -top-[6px] z-10 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-neutral-900 dark:bg-sage-200">
                          <Check
                            className="h-[9px] w-[9px] text-white dark:text-neutral-900"
                            strokeWidth={3}
                          />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 pr-10">
                      <p className="text-sm font-semibold text-neutral-800 dark:text-neutral-100">
                        {label}
                      </p>
                    </div>
                  </div>
                  <div
                    aria-hidden="true"
                    className={`policy-card-accent h-px w-full ${
                      active
                        ? "bg-sage-200/80 dark:bg-sage-700/70"
                        : "bg-neutral-200 dark:bg-neutral-800"
                    }`}
                  />
                  <ul
                    className={`space-y-1 text-[11px] leading-relaxed ${
                      active
                        ? "text-neutral-700 dark:text-sage-100/80"
                        : "text-neutral-500 dark:text-neutral-600"
                    }`}
                  >
                    {bullets.map((bullet) => (
                      <li key={bullet} className="flex items-start gap-1.5">
                        <span className="mt-[0.45rem] h-1 w-1 shrink-0 rounded-full bg-current opacity-70 " />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>


              </button>
            );
          })}
        </div>

        {hasCustomChanges && !isDirty && (
          <p className="text-[12px] text-neutral-400 dark:text-neutral-500">
            Saved as a custom policy
          </p>
        )}

        {showPresetStatus && (
          <div className="rounded-[4px] border border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/60 px-4 py-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-neutral-500 dark:text-neutral-500">
                  <span>
                    Draft:{" "}
                    <span className="text-neutral-800 dark:text-neutral-200">
                      {classificationLabel}
                    </span>
                  </span>
                  {sourceLabel && (
                    <span>
                      Started from:{" "}
                      <span className="text-neutral-800 dark:text-neutral-200">
                        {sourceLabel}
                      </span>
                    </span>
                  )}
                  {savedClassificationLabel && (
                    <span>
                      Saved policy:{" "}
                      <span className="text-neutral-800 dark:text-neutral-200">
                        {savedClassificationLabel}
                      </span>
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-neutral-500 dark:text-neutral-500">
                  {isDirty
                    ? hasCustomChanges
                      ? `You are editing a custom draft based on ${sourceLabel}. Your protection does not change until you save.`
                      : `Your current edits now match ${classificationLabel}, but your saved protection stays the same until you save.`
                    : hasCustomChanges
                      ? `Your saved protection is a custom policy based on ${sourceLabel}.`
                      : `The current rules now match ${classificationLabel}, even though this policy originally started from ${sourceLabel}.`}
                </p>
                {isDirty && (
                  <p className="text-[12px] text-neutral-400 dark:text-neutral-500">
                    Unsaved changes are only a draft.
                  </p>
                )}
              </div>
              {hasCustomChanges && sourcePreset && (
                <button
                  onClick={() => applyPreset(sourcePreset)}
                  className="text-left text-[12px] text-neutral-700 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
                >
                  Revert to {sourceLabel}
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* ── Scope configuration ──────────────────────────────────────────── */}
      <section className="space-y-8">
        <Divider className="mb-10" />
        <SectionHeader
          title="Scope"
          description="Choose what agents can access. Open advanced settings only if something needs special handling."
          ruled={false}
        />

        <div className="space-y-4 pt-2">
          <div className="space-y-3">
            <div>
              <Typography
                variant="small"
                uppercase
                className="mb-1 tracking-wider pb-2"
              >
                Common settings
              </Typography>
              <Typography variant="muted" size="sm" className="pb-2">
                Configure how agents work with files, network requests, and
                shell commands.
              </Typography>
            </div>
            <ScopeGroup>
              <div className="px-5 divide-y divide-neutral-100 dark:divide-neutral-800">
                <ScopeSection
                  title="Files & directories"
                  summary={fsSummary}
                  description="Choose which files agents can work with."
                  icon={Folder}
                >
                  <div className="space-y-3">
                    <Panel
                      title="Access rules"
                      hint="Choose where agents can work, then add a few extra safeguards."
                    >
                      <div className="space-y-1">
                        <ScopeRowSplit
                          label="Access mode"
                          hint="Project only keeps agents inside the current project."
                        >
                          <SegmentedControl
                            options={["project_only", "unrestricted"] as const}
                            value={policy.filesystem.mode}
                            onChange={(v) =>
                              patch("filesystem", {
                                ...policy.filesystem,
                                mode: v,
                              })
                            }
                            labels={{
                              project_only: "Project only",
                              unrestricted: "Unrestricted",
                            }}
                          />
                        </ScopeRowSplit>
                        <ScopeRow
                          label="Hide dotfiles"
                          hint="Blocks hidden files and folders like .env and .git."
                        >
                          <Toggle
                            enabled={policy.filesystem.block_hidden}
                            onChange={(v) =>
                              patch("filesystem", {
                                ...policy.filesystem,
                                block_hidden: v,
                              })
                            }
                          />
                        </ScopeRow>
                      </div>
                    </Panel>

                    <Panel
                      title="Always blocked paths"
                      hint="Agents cannot access these paths, even if you allow wider file access."
                    >
                      <div className="space-y-1.5 pb-1">
                        <p className="text-[13px] text-neutral-700 dark:text-neutral-300">
                          Restricted paths
                        </p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-600">
                          Enter one path per line. Paths that start with ~ use
                          your home folder.
                        </p>
                        <ListEditor
                          value={policy.filesystem.restricted_paths}
                          onChange={(v) =>
                            patch("filesystem", {
                              ...policy.filesystem,
                              restricted_paths: v,
                            })
                          }
                          placeholder={"~/.ssh\n~/.aws\n~/.gnupg"}
                        />
                      </div>
                    </Panel>
                  </div>
                </ScopeSection>

                <ScopeSection
                  title="Network access"
                  summary={netSummary}
                  description="Choose whether agents can reach the internet."
                  icon={Globe}
                >
                  <Panel
                    title="Connection rules"
                    hint="Turn this on only if agents need to reach websites or APIs outside this project."
                  >
                    <ScopeRow
                      label="Allow internet access"
                      hint="When off, agents cannot make outside requests."
                    >
                      <Toggle
                        enabled={policy.network.enabled}
                        onChange={(v) =>
                          patch("network", { ...policy.network, enabled: v })
                        }
                      />
                    </ScopeRow>
                  </Panel>
                  {policy.network.enabled && (
                    <div className="pt-3">
                      <Panel
                        title="Allowed destinations"
                        hint="Leave this empty to allow any site, or list the domains agents can reach."
                      >
                        <div className="space-y-1.5 pb-1">
                          <p className="text-[13px] text-neutral-700 dark:text-neutral-300">
                            Allowed domains
                          </p>
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-600">
                            Leave blank to allow any domain.
                          </p>
                          <p className="text-[11px] text-neutral-400 dark:text-neutral-600">
                            Examples: api.github.com, *.anthropic.com
                          </p>
                          <ListEditor
                            value={policy.network.allowed_domains}
                            onChange={(v) =>
                              patch("network", {
                                ...policy.network,
                                allowed_domains: v,
                              })
                            }
                            placeholder={"Type one domain per line"}
                          />
                        </div>
                      </Panel>
                    </div>
                  )}
                </ScopeSection>

                <ScopeSection
                  title="Shell commands"
                  summary={shellSummary}
                  description="Choose whether agents can run terminal commands."
                  icon={Terminal}
                >
                  <Panel
                    title="Command access"
                    hint="Turn this on only if agents need to run commands in your terminal."
                  >
                    <ScopeRow
                      label="Allow shell commands"
                      hint="Turn this off to block terminal access entirely."
                    >
                      <Toggle
                        enabled={policy.shell.enabled}
                        onChange={(v) =>
                          patch("shell", { ...policy.shell, enabled: v })
                        }
                      />
                    </ScopeRow>
                  </Panel>
                  {policy.shell.enabled && (
                    <div className="pt-3">
                      <Panel
                        title="Blocked commands"
                        hint="These commands are always blocked, even when shell access is on."
                      >
                        <div className="space-y-1.5 pb-1">
                          <p className="text-[13px] text-neutral-700 dark:text-neutral-300">
                            Blocked commands
                          </p>
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-600">
                            One command per line.
                          </p>
                          <ListEditor
                            value={policy.shell.blocked_commands}
                            onChange={(v) =>
                              patch("shell", {
                                ...policy.shell,
                                blocked_commands: v,
                              })
                            }
                            placeholder={"git push\nrm -rf /"}
                          />
                        </div>
                      </Panel>
                    </div>
                  )}
                </ScopeSection>
              </div>
            </ScopeGroup>
          </div>

          <div className="space-y-3">
            <div className="pt-6">
              <Typography
                variant="small"
                uppercase
                className="mb-1 tracking-wider pb-2"
              >
                Advanced settings
              </Typography>
              <Typography variant="muted" size="sm" className="pb-2">
                Use these when you want tighter control over publish actions,
                persistence, unknown tools, or error handling.
              </Typography>
            </div>
            <ScopeGroup>
              <div className="px-5 divide-y divide-neutral-100 dark:divide-neutral-800">
                <ScopeSection
                  title="High-risk operations"
                  summary={riskySummary}
                  description="Block actions with bigger consequences."
                  icon={AlertTriangle}
                >
                  <ScopeRow
                    label="Block publish actions"
                    hint="Stops agents from deploying or publishing to external services."
                  >
                    <Toggle
                      enabled={policy.dangerous_operations.block_publish}
                      onChange={(v) =>
                        patch("dangerous_operations", {
                          ...policy.dangerous_operations,
                          block_publish: v,
                        })
                      }
                    />
                  </ScopeRow>
                  <ScopeRow
                    label="Block cloud commands"
                    hint="Stops AWS, GCP, Azure, and similar CLI tools."
                  >
                    <Toggle
                      enabled={policy.dangerous_operations.block_cloud_cli}
                      onChange={(v) =>
                        patch("dangerous_operations", {
                          ...policy.dangerous_operations,
                          block_cloud_cli: v,
                        })
                      }
                    />
                  </ScopeRow>
                  <ScopeRow
                    label="Block scheduled tasks"
                    hint="Stops agents from setting up recurring background jobs."
                  >
                    <Toggle
                      enabled={policy.persistence.block_cron}
                      onChange={(v) =>
                        patch("persistence", {
                          ...policy.persistence,
                          block_cron: v,
                        })
                      }
                    />
                  </ScopeRow>
                  <ScopeRow
                    label="Block launch agents"
                    hint="Stops agents from installing login-time background processes on macOS."
                  >
                    <Toggle
                      enabled={policy.persistence.block_launch_agents}
                      onChange={(v) =>
                        patch("persistence", {
                          ...policy.persistence,
                          block_launch_agents: v,
                        })
                      }
                    />
                  </ScopeRow>
                </ScopeSection>

                <ScopeSection
                  title="Unknown tools"
                  summary={unknownSummary}
                  description="Choose what happens when Consentry cannot tell what kind of action a request is trying to take."
                >
                  <ScopeRow
                    label="If Consentry is not sure what kind of action this is"
                    hint="Block stops it. Flag pauses it and asks for approval. Allow lets it run."
                  >
                    <SegmentedControl
                      options={["block", "flag", "allow"] as const}
                      value={policy.unknown_arguments.behavior}
                      onChange={(v) =>
                        patch("unknown_arguments", { behavior: v })
                      }
                    />
                  </ScopeRow>
                </ScopeSection>

                <ScopeSection
                  title="On error"
                  summary={failSummary}
                  description="Choose what happens when Consentry cannot decide whether a request is safe."
                >
                  <ScopeRow
                    label="If Consentry cannot decide"
                    hint="Block is safer. Allow keeps the agent moving."
                  >
                    <SegmentedControl
                      options={["fail_closed", "fail_open"] as const}
                      value={policy.failure_behavior}
                      onChange={(v) => patch("failure_behavior", v)}
                      labels={{ fail_closed: "Block", fail_open: "Allow" }}
                    />
                  </ScopeRow>
                </ScopeSection>
              </div>
            </ScopeGroup>
          </div>
        </div>
      </section>

      {/* ── Action bar ───────────────────────────────────────────────────── */}
      {isDirty && (
        <>
          <div className="h-28" aria-hidden="true" />

          <div className="fixed inset-x-0 bottom-0 z-30">
            <div className="mx-auto w-full max-w-[1120px] px-6 pb-6">
              <div className="rounded-[4px] border border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-neutral-950/95 backdrop-blur">
                <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="space-y-1">
                    <p className="text-[13px] font-medium text-neutral-900 dark:text-neutral-100">
                      Unsaved policy draft
                    </p>
                    <p className="text-[12px] text-neutral-500 dark:text-neutral-500">
                      Your edits are cached locally for now. Your current
                      protection stays in place until you save and apply this
                      draft.
                    </p>
                    {saveError && (
                      <p className="text-[12px] text-red-500">{saveError}</p>
                    )}
                  </div>
                  <div className="flex w-full items-center justify-end gap-2 sm:w-auto sm:shrink-0">
                    <button
                      onClick={handleReset}
                      disabled={saving}
                      className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300 disabled:opacity-40 transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" strokeWidth={1.5} />
                      Reset to default
                    </button>
                    <button
                      onClick={handleSave}
                      disabled={saving}
                      className="px-4 py-2 rounded-lg bg-neutral-900 dark:bg-neutral-100 text-[13px] text-white dark:text-neutral-900 hover:bg-neutral-700 dark:hover:bg-neutral-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      {saving ? "Saving…" : "Save and apply policy"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
