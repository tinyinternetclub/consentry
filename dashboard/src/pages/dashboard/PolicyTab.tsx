import { useState, useEffect, useCallback, useRef } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Folder,
  Globe,
  RotateCcw,
  ShieldAlert,
  Shield,
  Terminal,
  Zap,
} from "lucide-react";
import { api } from "../../lib/api";
import SectionHeader from "../../components/ui/SectionHeader";
import { Typography } from "../../components/ui/Typography";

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
  description: string;
}[] = [
  {
    key: "strict",
    icon: ShieldAlert,
    label: "Strict",
    description:
      "Shell and network off. Every unrecognized call is blocked unless you approve it.",
  },
  {
    key: "balanced",
    icon: Shield,
    label: "Balanced",
    description:
      "Shell on with common destructive commands blocked. Unknown calls flagged for review.",
  },
  {
    key: "yolo",
    icon: Zap,
    label: "YOLO",
    description:
      "Minimal enforcement. Passes almost everything through. Best for local, trusted environments.",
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

// ─── Reusable primitives ──────────────────────────────────────────────────────

function Toggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="relative inline-flex items-center cursor-pointer shrink-0">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only peer"
      />
      <div className="w-9 h-5 bg-neutral-200 dark:bg-neutral-700 rounded-full peer-focus:outline-none transition-colors peer-checked:bg-[var(--palette-accent)]" />
      <div className="absolute left-0.5 top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform peer-checked:translate-x-4" />
    </label>
  );
}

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
    <div className="border-b border-neutral-100 dark:border-neutral-800 last:border-b-0">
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

function ScopePanel({
  title,
  hint,
  children,
}: {
  title?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 px-4 pt-5 pb-4">
      {(title || hint) && (
        <div className="mb-4 space-y-1.5 border-b border-neutral-200/80 dark:border-neutral-800/80 pb-4">
          {title && (
            <Typography
              variant="small"
              uppercase
              className="text-neutral-500 dark:text-neutral-500"
            >
              {title}
            </Typography>
          )}
          {hint && (
            <Typography
              variant="muted"
              size="sm"
              className="leading-relaxed text-neutral-500 dark:text-neutral-600"
            >
              {hint}
            </Typography>
          )}
        </div>
      )}
      {children}
    </div>
  );
}

function ScopeGroup({
  title,
  description,
  children,
  defaultOpen = false,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden">
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left"
      >
        <div className="space-y-1">
          <p className="text-[12px] font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-500">
            {title}
          </p>
          <p className="text-[12px] text-neutral-500 dark:text-neutral-500">
            {description}
          </p>
        </div>
        <ChevronDown
          className={`mt-0.5 h-4 w-4 shrink-0 text-neutral-500 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          strokeWidth={1.5}
        />
      </button>
      {open && children}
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
  const [scopeKey, setScopeKey] = useState(0);

  useEffect(() => {
    api
      .get<PolicyState>("/policy")
      .then((p) => {
        setPolicy(p);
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
    setScopeKey((k) => k + 1);
    setPolicy((prev) =>
      prev ? { ...prev, ...PRESET_CORE[key], policy_id: key } : null,
    );
  }, []);

  const isDirty =
    policy !== null &&
    savedPolicy !== null &&
    JSON.stringify(policy) !== JSON.stringify(savedPolicy);

  const handleSave = useCallback(async () => {
    if (!policy) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api.put("/policy", policy);
      setSavedPolicy(policy);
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
      setScopeKey((k) => k + 1);
      setPolicy(reset);
      setSavedPolicy(reset);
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
        <div className="h-16 rounded-lg bg-neutral-100 dark:bg-neutral-800 w-2/3" />
        <div className="grid grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-36 rounded-xl bg-neutral-100 dark:bg-neutral-800"
            />
          ))}
        </div>
        <div className="h-64 rounded-xl bg-neutral-100 dark:bg-neutral-800" />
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
  const presetSelection =
    activePreset === "custom" ? sourcePreset : activePreset;
  const hasCustomChanges = activePreset === "custom";
  const classificationLabel =
    activePreset === "custom" ? "Custom" : PRESET_LABELS[activePreset];
  const sourceLabel = sourcePreset ? PRESET_LABELS[sourcePreset] : null;
  const showPresetStatus =
    sourcePreset !== null && (hasCustomChanges || activePreset !== sourcePreset);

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
    flag: "Flag for review",
    allow: "Allow",
  }[policy.unknown_arguments.behavior];
  const failSummary =
    policy.failure_behavior === "fail_closed"
      ? "Block on error"
      : "Allow on error";

  return (
    <div className="space-y-12">
      {/* ── Page framing ────────────────────────────────────────────────── */}
      <SectionHeader
        title="Policy"
        description="Choose how much freedom agents should have, then adjust the details only if you need to."
        ruled={false}
      />

      {/* ── Protection level ─────────────────────────────────────────────── */}
      <section className="space-y-5">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-widest text-neutral-500 dark:text-neutral-600 mb-1">
            Protection level
          </p>
          <p className="text-[13px] text-neutral-500 dark:text-neutral-500">
            Pick the closest fit. Most people can stop here.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {PRESET_CARDS.map(({ key, icon: Icon, label, description }) => {
            const active = presetSelection === key;
            const modified = hasCustomChanges && sourcePreset === key;

            return (
              <button
                key={key}
                onClick={() => applyPreset(key)}
                className={`relative text-left rounded-xl border p-4 transition-all duration-200 bg-white dark:bg-neutral-900 ${
                  active
                    ? "border-neutral-400 dark:border-neutral-500 shadow-sm"
                    : "border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 hover:shadow-sm"
                } cursor-pointer`}
              >
                {active && !modified && (
                  <span className="absolute top-3 right-3 w-4 h-4 rounded-full bg-neutral-800 dark:bg-neutral-200 flex items-center justify-center">
                    <Check
                      className="w-2.5 h-2.5 text-white dark:text-neutral-900"
                      strokeWidth={3}
                    />
                  </span>
                )}
                {modified && (
                  <span className="absolute top-3 right-3 rounded-full border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-neutral-600 dark:text-neutral-300">
                    Modified
                  </span>
                )}
                <Icon
                  className={`w-4 h-4 mb-3 ${active ? "text-neutral-700 dark:text-neutral-300" : "text-neutral-500 dark:text-neutral-600"}`}
                  strokeWidth={1.5}
                />
                <p
                  className={`text-[13px] font-medium mb-1.5 ${active ? "text-neutral-900 dark:text-neutral-100" : "text-neutral-500 dark:text-neutral-500"}`}
                >
                  {label}
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-600 leading-relaxed">
                  {description}
                </p>
              </button>
            );
          })}
        </div>

        {showPresetStatus && (
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/60 px-4 py-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-neutral-500 dark:text-neutral-500">
                  <span>
                    Current state:{" "}
                    <span className="text-neutral-800 dark:text-neutral-200">
                      {classificationLabel}
                    </span>
                  </span>
                  <span>
                    Started from:{" "}
                    <span className="text-neutral-800 dark:text-neutral-200">
                      {sourceLabel}
                    </span>
                  </span>
                </div>
                <p className="text-[12px] text-neutral-500 dark:text-neutral-500">
                  {hasCustomChanges
                    ? `This policy started from ${sourceLabel} and now includes custom changes.`
                    : `The current rules now match ${classificationLabel}, even though this policy originally started from ${sourceLabel}.`}
                </p>
              </div>
              {hasCustomChanges && (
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
        <div className="h-px bg-neutral-200 dark:bg-neutral-800" />
        <SectionHeader
          title="Scope"
          description="Adjust the basics here. Expand advanced settings only if you need more control."
          ruled={false}
        />

        <div
          key={scopeKey}
          style={{ animation: "policyFadeIn 180ms ease-out" }}
          className="space-y-4 pt-3"
        >
          <ScopeGroup
            title="Common settings"
            description="The main controls most people care about."
            defaultOpen
          >
            <div className="px-5 divide-y divide-neutral-100 dark:divide-neutral-800">
              <ScopeSection
                title="Files & directories"
                summary={fsSummary}
                description="Controls which files and folders agents can access."
                icon={Folder}
              >
                <div className="space-y-3">
                  <ScopePanel
                    title="Access rules"
                    hint="Choose where agents can work, then add a few extra safeguards."
                  >
                    <div className="space-y-1">
                      <ScopeRowSplit
                        label="Access mode"
                        hint="Project only limits agents to the current working directory tree."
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
                        label="Block hidden files"
                        hint="Prevents access to dotfiles and hidden directories."
                      >
                        <Toggle
                          checked={policy.filesystem.block_hidden}
                          onChange={(v) =>
                            patch("filesystem", {
                              ...policy.filesystem,
                              block_hidden: v,
                            })
                          }
                        />
                      </ScopeRow>
                    </div>
                  </ScopePanel>

                  <ScopePanel
                    title="Always blocked paths"
                    hint="These locations stay off-limits no matter which access mode you choose."
                  >
                    <div className="space-y-1.5 pb-1">
                      <p className="text-[13px] text-neutral-700 dark:text-neutral-300">
                        Restricted paths
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-600">
                        One path per line — ~ is expanded.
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
                  </ScopePanel>
                </div>
              </ScopeSection>

              <ScopeSection
                title="Network access"
                summary={netSummary}
                description="Controls whether agents can use the internet."
                icon={Globe}
              >
                <ScopePanel
                  title="Connection rules"
                  hint="Turn this on only if agents need to reach outside services."
                >
                  <ScopeRow
                    label="Allow network requests"
                    hint="When off, all outbound network calls from tool use are blocked."
                  >
                    <Toggle
                      checked={policy.network.enabled}
                      onChange={(v) =>
                        patch("network", { ...policy.network, enabled: v })
                      }
                    />
                  </ScopeRow>
                </ScopePanel>
                {policy.network.enabled && (
                  <div className="pt-3">
                    <ScopePanel
                      title="Allowed destinations"
                      hint="Leave this empty to allow any domain, or list the ones agents can reach."
                    >
                      <div className="space-y-1.5 pb-1">
                        <p className="text-[13px] text-neutral-700 dark:text-neutral-300">
                          Allowed domains
                        </p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-600">
                          One domain per line — wildcards like *.anthropic.com
                          are supported.
                        </p>
                        <ListEditor
                          value={policy.network.allowed_domains}
                          onChange={(v) =>
                            patch("network", {
                              ...policy.network,
                              allowed_domains: v,
                            })
                          }
                          placeholder={"api.github.com\n*.anthropic.com"}
                        />
                      </div>
                    </ScopePanel>
                  </div>
                )}
              </ScopeSection>

              <ScopeSection
                title="Shell commands"
                summary={shellSummary}
                description="Controls whether agents can run terminal commands."
                icon={Terminal}
              >
                <ScopePanel
                  title="Command access"
                  hint="Terminal access is powerful, so keep it narrow unless you trust the environment."
                >
                  <ScopeRow
                    label="Allow shell commands"
                    hint="Disabling this prevents agents from running any terminal commands."
                  >
                    <Toggle
                      checked={policy.shell.enabled}
                      onChange={(v) =>
                        patch("shell", { ...policy.shell, enabled: v })
                      }
                    />
                  </ScopeRow>
                </ScopePanel>
                {policy.shell.enabled && (
                  <div className="pt-3">
                    <ScopePanel
                      title="Blocked commands"
                      hint="These command prefixes are always denied even when shell access is on."
                    >
                      <div className="space-y-1.5 pb-1">
                        <p className="text-[13px] text-neutral-700 dark:text-neutral-300">
                          Blocked commands
                        </p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-600">
                          One prefix per line.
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
                    </ScopePanel>
                  </div>
                )}
              </ScopeSection>
            </div>
          </ScopeGroup>

          <ScopeGroup
            title="Advanced settings"
            description="Extra safeguards for edge cases and higher-risk behavior."
          >
            <div className="px-5 divide-y divide-neutral-100 dark:divide-neutral-800">
              <ScopeSection
                title="High-risk operations"
                summary={riskySummary}
                description="Blocks actions with bigger consequences, like publish or cloud changes."
                icon={AlertTriangle}
              >
                <ScopeRow
                  label="Block publish operations"
                  hint="Prevents agents from publishing or deploying content to external services."
                >
                  <Toggle
                    checked={policy.dangerous_operations.block_publish}
                    onChange={(v) =>
                      patch("dangerous_operations", {
                        ...policy.dangerous_operations,
                        block_publish: v,
                      })
                    }
                  />
                </ScopeRow>
                <ScopeRow
                  label="Block cloud CLI commands"
                  hint="Blocks AWS, GCP, Azure, and similar CLI tools that modify infrastructure."
                >
                  <Toggle
                    checked={policy.dangerous_operations.block_cloud_cli}
                    onChange={(v) =>
                      patch("dangerous_operations", {
                        ...policy.dangerous_operations,
                        block_cloud_cli: v,
                      })
                    }
                  />
                </ScopeRow>
                <ScopeRow
                  label="Block cron jobs"
                  hint="Prevents agents from scheduling persistent background tasks."
                >
                  <Toggle
                    checked={policy.persistence.block_cron}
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
                  hint="Prevents agents from installing macOS LaunchAgents that run at login."
                >
                  <Toggle
                    checked={policy.persistence.block_launch_agents}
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
                title="Unrecognized tools"
                summary={unknownSummary}
                description="Choose what happens when Consentry sees something it cannot classify."
              >
                <ScopeRow label="When an argument type is unrecognized">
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
                description="Choose what happens if Consentry cannot confidently evaluate a request."
              >
                <ScopeRow label="If policy evaluation fails">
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
      </section>

      {/* ── Action bar ───────────────────────────────────────────────────── */}
      <div
        className={`flex items-center justify-between gap-4 transition-opacity duration-200 ${isDirty ? "opacity-100" : "opacity-0 pointer-events-none"}`}
      >
        <div className="flex items-center gap-3">
          <button
            onClick={handleReset}
            disabled={saving}
            className="flex items-center gap-1.5 text-[13px] text-neutral-500 hover:text-neutral-600 dark:hover:text-neutral-500 disabled:opacity-40 transition-colors"
          >
            <RotateCcw className="w-3 h-3" strokeWidth={1.5} />
            Reset to default
          </button>
          {saveError && (
            <span className="text-[12px] text-red-500">{saveError}</span>
          )}
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-neutral-900 dark:bg-neutral-100 text-[13px] text-white dark:text-neutral-900 hover:bg-neutral-700 dark:hover:bg-neutral-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {saving ? "Saving…" : "Save changes"}
        </button>
      </div>

      <style>{`
        @keyframes policyFadeIn {
          from { opacity: 0; transform: translateY(5px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}
