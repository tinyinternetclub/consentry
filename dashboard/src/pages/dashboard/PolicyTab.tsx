import { useState, useEffect, useCallback, useRef } from 'react';
import { Check, ChevronDown, RotateCcw, ShieldAlert, Shield, Zap, Sliders } from 'lucide-react';
import { api } from '../../lib/api';
import SectionHeader from '../../components/ui/SectionHeader';

// ─── Types ────────────────────────────────────────────────────────────────────

interface PolicyState {
  policy_id: string;
  filesystem: {
    mode: 'project_only' | 'unrestricted';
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
    behavior: 'block' | 'flag' | 'allow';
  };
  failure_behavior: 'fail_closed' | 'fail_open';
  verbosity_mode: string;
}

type PresetKey = 'strict' | 'balanced' | 'yolo';

// ─── Preset definitions ───────────────────────────────────────────────────────

const PRESET_CORE: Record<PresetKey, Omit<PolicyState, 'policy_id' | 'verbosity_mode'>> = {
  strict: {
    filesystem: { mode: 'project_only', restricted_paths: ['~/.ssh', '~/.aws', '~/.gnupg', '~/.env'], block_hidden: true },
    network: { enabled: false, allowed_domains: [] },
    shell: { enabled: false, blocked_commands: [] },
    dangerous_operations: { block_publish: true, block_cloud_cli: true },
    persistence: { block_cron: true, block_launch_agents: true },
    unknown_arguments: { behavior: 'block' },
    failure_behavior: 'fail_closed',
  },
  balanced: {
    filesystem: { mode: 'project_only', restricted_paths: ['~/.ssh', '~/.aws', '~/.gnupg'], block_hidden: true },
    network: { enabled: false, allowed_domains: [] },
    shell: { enabled: true, blocked_commands: ['git push', 'rm -rf /'] },
    dangerous_operations: { block_publish: true, block_cloud_cli: true },
    persistence: { block_cron: true, block_launch_agents: true },
    unknown_arguments: { behavior: 'flag' },
    failure_behavior: 'fail_closed',
  },
  yolo: {
    filesystem: { mode: 'unrestricted', restricted_paths: [], block_hidden: false },
    network: { enabled: true, allowed_domains: [] },
    shell: { enabled: true, blocked_commands: [] },
    dangerous_operations: { block_publish: false, block_cloud_cli: false },
    persistence: { block_cron: false, block_launch_agents: false },
    unknown_arguments: { behavior: 'allow' },
    failure_behavior: 'fail_open',
  },
};

type ActivePreset = PresetKey | 'custom';

function detectPreset(policy: PolicyState): ActivePreset {
  for (const [key, preset] of Object.entries(PRESET_CORE) as [PresetKey, typeof PRESET_CORE[PresetKey]][]) {
    if (
      policy.filesystem.mode === preset.filesystem.mode &&
      policy.filesystem.block_hidden === preset.filesystem.block_hidden &&
      policy.network.enabled === preset.network.enabled &&
      policy.shell.enabled === preset.shell.enabled &&
      policy.dangerous_operations.block_publish === preset.dangerous_operations.block_publish &&
      policy.dangerous_operations.block_cloud_cli === preset.dangerous_operations.block_cloud_cli &&
      policy.persistence.block_cron === preset.persistence.block_cron &&
      policy.persistence.block_launch_agents === preset.persistence.block_launch_agents &&
      policy.unknown_arguments.behavior === preset.unknown_arguments.behavior &&
      policy.failure_behavior === preset.failure_behavior
    ) return key;
  }
  return 'custom';
}

// ─── Preset card metadata ─────────────────────────────────────────────────────

const PRESET_CARDS: { key: ActivePreset; icon: React.ElementType; label: string; description: string }[] = [
  {
    key: 'strict',
    icon: ShieldAlert,
    label: 'Strict',
    description: 'Shell and network off. Blocks anything unrecognized. Best when you want Consentry to ask before anything significant happens.',
  },
  {
    key: 'balanced',
    icon: Shield,
    label: 'Balanced',
    description: 'Shell enabled with a short blocklist. Network off. Flags unknown tool calls for review. Good default for most setups.',
  },
  {
    key: 'yolo',
    icon: Zap,
    label: 'YOLO',
    description: 'Minimal enforcement. Passes almost everything through. Useful for local, trusted environments where you want visibility without friction.',
  },
  {
    key: 'custom',
    icon: Sliders,
    label: 'Custom',
    description: 'Your current settings don\'t match any preset. Adjust the scope controls below, or pick a preset to start from.',
  },
];

// ─── Reusable primitives ──────────────────────────────────────────────────────

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="relative inline-flex items-center cursor-pointer shrink-0">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="sr-only peer" />
      <div className="w-9 h-5 bg-neutral-200 dark:bg-neutral-700 rounded-full peer-focus:outline-none transition-colors peer-checked:bg-[var(--palette-accent)]" />
      <div className="absolute left-0.5 top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform peer-checked:translate-x-4" />
    </label>
  );
}

function SegmentedControl<T extends string>({ options, value, onChange, labels }: {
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
              ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900'
              : 'text-neutral-500 dark:text-neutral-500 hover:bg-neutral-50 dark:hover:bg-neutral-800'
          }`}
        >
          {(labels?.[opt]) ?? opt}
        </button>
      ))}
    </div>
  );
}

function ListEditor({ value, onChange, placeholder }: {
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
}) {
  const [text, setText] = useState(value.join('\n'));
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => { setText(value.join('\n')); }, [value]);

  return (
    <textarea
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          onChange(e.target.value.split('\n').map((s) => s.trim()).filter(Boolean));
        }, 300);
      }}
      placeholder={placeholder}
      rows={3}
      className="w-full px-2.5 py-2 rounded-md border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-[12px] font-mono text-neutral-700 dark:text-neutral-300 placeholder:text-neutral-500 dark:placeholder:text-neutral-600 focus:outline-none focus:ring-1 focus:ring-neutral-400 resize-none"
    />
  );
}

// ─── Accordion section ────────────────────────────────────────────────────────

function ScopeSection({ title, summary, description, children, defaultOpen }: {
  title: string;
  summary: string;
  description: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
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
            <span className="text-[13px] font-medium text-neutral-800 dark:text-neutral-200">{title}</span>
            <span className="text-[12px] text-neutral-500 dark:text-neutral-600">{summary}</span>
          </div>
          {!open && (
            <p className="text-[12px] text-neutral-500 dark:text-neutral-600 leading-relaxed pr-4">
              {description}
            </p>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-neutral-500 shrink-0 mt-0.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          strokeWidth={1.5}
        />
      </button>
      {open && (
        <div className="pb-5 space-y-px">
          <p className="text-[12px] text-neutral-500 dark:text-neutral-600 leading-relaxed mb-4">{description}</p>
          {children}
        </div>
      )}
    </div>
  );
}

function ScopeRow({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-6 py-2.5">
      <div className="space-y-0.5 pt-0.5">
        <span className="text-[13px] text-neutral-700 dark:text-neutral-300">{label}</span>
        {hint && <p className="text-[11px] text-neutral-500 dark:text-neutral-600">{hint}</p>}
      </div>
      <div className="flex items-center gap-2 shrink-0">{children}</div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function PolicyTab() {
  const [policy, setPolicy] = useState<PolicyState | null>(null);
  const [savedPolicy, setSavedPolicy] = useState<PolicyState | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [scopeKey, setScopeKey] = useState(0);

  useEffect(() => {
    api.get<PolicyState>('/policy')
      .then((p) => { setPolicy(p); setSavedPolicy(p); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const applyPreset = useCallback((key: PresetKey) => {
    setScopeKey((k) => k + 1);
    setPolicy((prev) => prev ? { ...prev, ...PRESET_CORE[key], policy_id: key } : null);
  }, []);

  const isDirty = policy !== null && savedPolicy !== null &&
    JSON.stringify(policy) !== JSON.stringify(savedPolicy);

  const handleSave = useCallback(async () => {
    if (!policy) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api.put('/policy', policy);
      setSavedPolicy(policy);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }, [policy]);

  const handleReset = useCallback(async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const reset = await api.del<PolicyState>('/policy');
      setScopeKey((k) => k + 1);
      setPolicy(reset);
      setSavedPolicy(reset);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setSaving(false);
    }
  }, []);

  function patch<K extends keyof PolicyState>(key: K, value: PolicyState[K]) {
    setPolicy((prev) => prev ? { ...prev, [key]: value } : null);
  }

  if (loading) {
    return (
      <div className="space-y-8 animate-pulse">
        <div className="h-16 rounded-lg bg-neutral-100 dark:bg-neutral-800 w-2/3" />
        <div className="grid grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => <div key={i} className="h-36 rounded-xl bg-neutral-100 dark:bg-neutral-800" />)}
        </div>
        <div className="h-64 rounded-xl bg-neutral-100 dark:bg-neutral-800" />
      </div>
    );
  }

  if (!policy) {
    return <p className="text-sm text-neutral-500">Failed to load policy.</p>;
  }

  const activePreset = detectPreset(policy);

  const fsSummary = policy.filesystem.mode === 'project_only' ? 'Project only' : 'Unrestricted';
  const netSummary = policy.network.enabled
    ? (policy.network.allowed_domains.length ? `${policy.network.allowed_domains.length} allowed domains` : 'All domains allowed')
    : 'Disabled';
  const shellSummary = policy.shell.enabled
    ? (policy.shell.blocked_commands.length ? `${policy.shell.blocked_commands.length} blocked commands` : 'Unrestricted')
    : 'Disabled';
  const riskySummary = [
    policy.dangerous_operations.block_publish && 'No publish',
    policy.dangerous_operations.block_cloud_cli && 'No cloud CLI',
    policy.persistence.block_cron && 'No cron',
  ].filter(Boolean).join(' · ') || 'All allowed';
  const unknownSummary = { block: 'Block', flag: 'Flag for review', allow: 'Allow' }[policy.unknown_arguments.behavior];
  const failSummary = policy.failure_behavior === 'fail_closed' ? 'Block on error' : 'Allow on error';

  return (
    <div className="space-y-12">

      {/* ── Page framing ────────────────────────────────────────────────── */}
      <SectionHeader
        title="Policy"
        description="Your policy defines what AI agents are allowed to do when working on your behalf. Consentry evaluates every tool call against these rules before it's forwarded — blocking, flagging, or requiring your approval based on what you configure here."
        ruled={false}
      />

      {/* ── Protection level ─────────────────────────────────────────────── */}
      <section className="space-y-5">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-widest text-neutral-500 dark:text-neutral-600 mb-1">
            Protection level
          </p>
          <p className="text-[13px] text-neutral-500 dark:text-neutral-500">
            Start with a preset that fits your environment, then fine-tune the scope controls below.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {PRESET_CARDS.map(({ key, icon: Icon, label, description }) => {
            const active = activePreset === key;
            const isCustom = key === 'custom';
            // Custom card is only rendered when custom is active
            if (isCustom && activePreset !== 'custom') return null;

            return (
              <button
                key={key}
                onClick={() => !isCustom && applyPreset(key as PresetKey)}
                disabled={isCustom}
                className={`relative text-left rounded-xl border p-4 transition-all duration-200 bg-white dark:bg-neutral-900 ${
                  active
                    ? 'border-neutral-400 dark:border-neutral-500 shadow-sm'
                    : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 hover:shadow-sm'
                } ${isCustom ? 'cursor-default' : 'cursor-pointer'}`}
              >
                {active && !isCustom && (
                  <span className="absolute top-3 right-3 w-4 h-4 rounded-full bg-neutral-800 dark:bg-neutral-200 flex items-center justify-center">
                    <Check className="w-2.5 h-2.5 text-white dark:text-neutral-900" strokeWidth={3} />
                  </span>
                )}
                <Icon
                  className={`w-4 h-4 mb-3 ${active ? 'text-neutral-700 dark:text-neutral-300' : 'text-neutral-500 dark:text-neutral-600'}`}
                  strokeWidth={1.5}
                />
                <p className={`text-[13px] font-medium mb-1.5 ${active ? 'text-neutral-900 dark:text-neutral-100' : 'text-neutral-500 dark:text-neutral-500'}`}>
                  {label}
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-600 leading-relaxed">
                  {description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* ── Scope configuration ──────────────────────────────────────────── */}
      <section className="space-y-5">
        <div className="h-px bg-neutral-200 dark:bg-neutral-800" />
        <SectionHeader
          title="Scope"
          description="Each category below controls a specific class of tool calls. Changes here are reflected immediately in what Consentry allows, flags, or blocks — but only take effect after you save."
          ruled={false}
        />

        <div
          key={scopeKey}
          style={{ animation: 'policyFadeIn 180ms ease-out' }}
          className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 px-5 divide-y divide-neutral-100 dark:divide-neutral-800"
        >

          {/* Files & directories */}
          <ScopeSection
            title="Files & directories"
            summary={fsSummary}
            description="Controls which parts of your file system AI agents can read or modify. Restricting access to credential directories like ~/.ssh and ~/.aws helps prevent agents from accidentally leaking sensitive files."
          >
            <ScopeRow label="Access mode" hint="Project only limits agents to the current working directory tree.">
              <SegmentedControl
                options={['project_only', 'unrestricted'] as const}
                value={policy.filesystem.mode}
                onChange={(v) => patch('filesystem', { ...policy.filesystem, mode: v })}
                labels={{ project_only: 'Project only', unrestricted: 'Unrestricted' }}
              />
            </ScopeRow>
            <ScopeRow label="Block hidden files" hint="Prevents access to dotfiles and hidden directories.">
              <Toggle
                checked={policy.filesystem.block_hidden}
                onChange={(v) => patch('filesystem', { ...policy.filesystem, block_hidden: v })}
              />
            </ScopeRow>
            <div className="pt-2 pb-1 space-y-1.5">
              <p className="text-[13px] text-neutral-700 dark:text-neutral-300">Restricted paths</p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-600">Access to these paths is always blocked, regardless of mode. One path per line — ~ is expanded.</p>
              <ListEditor
                value={policy.filesystem.restricted_paths}
                onChange={(v) => patch('filesystem', { ...policy.filesystem, restricted_paths: v })}
                placeholder={'~/.ssh\n~/.aws\n~/.gnupg'}
              />
            </div>
          </ScopeSection>

          {/* Network access */}
          <ScopeSection
            title="Network access"
            summary={netSummary}
            description="Determines whether agents can make outbound network requests. Most local workflows don't require this — leave it off unless you specifically need agents to reach external APIs or services."
          >
            <ScopeRow label="Allow network requests" hint="When off, all outbound network calls from tool use are blocked.">
              <Toggle
                checked={policy.network.enabled}
                onChange={(v) => patch('network', { ...policy.network, enabled: v })}
              />
            </ScopeRow>
            {policy.network.enabled && (
              <div className="pt-2 pb-1 space-y-1.5">
                <p className="text-[13px] text-neutral-700 dark:text-neutral-300">Allowed domains</p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-600">Leave empty to allow all. One domain per line — wildcards like *.anthropic.com are supported.</p>
                <ListEditor
                  value={policy.network.allowed_domains}
                  onChange={(v) => patch('network', { ...policy.network, allowed_domains: v })}
                  placeholder={'api.github.com\n*.anthropic.com'}
                />
              </div>
            )}
          </ScopeSection>

          {/* Shell commands */}
          <ScopeSection
            title="Shell commands"
            summary={shellSummary}
            description="Shell access is one of the most powerful capabilities an agent can have. You can disable it entirely, or keep it on and block specific commands that could be destructive or irreversible."
          >
            <ScopeRow label="Allow shell commands" hint="Disabling this prevents agents from running any terminal commands.">
              <Toggle
                checked={policy.shell.enabled}
                onChange={(v) => patch('shell', { ...policy.shell, enabled: v })}
              />
            </ScopeRow>
            {policy.shell.enabled && (
              <div className="pt-2 pb-1 space-y-1.5">
                <p className="text-[13px] text-neutral-700 dark:text-neutral-300">Blocked commands</p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-600">Any command starting with these strings is blocked. One prefix per line.</p>
                <ListEditor
                  value={policy.shell.blocked_commands}
                  onChange={(v) => patch('shell', { ...policy.shell, blocked_commands: v })}
                  placeholder={'git push\nrm -rf /'}
                />
              </div>
            )}
          </ScopeSection>

          {/* High-risk operations */}
          <ScopeSection
            title="High-risk operations"
            summary={riskySummary}
            description="These are specific action types that carry outsized consequences — publishing content publicly, running cloud CLI commands that modify infrastructure, creating background jobs, or installing system launch agents."
          >
            <ScopeRow label="Block publish operations" hint="Prevents agents from publishing or deploying content to external services.">
              <Toggle
                checked={policy.dangerous_operations.block_publish}
                onChange={(v) => patch('dangerous_operations', { ...policy.dangerous_operations, block_publish: v })}
              />
            </ScopeRow>
            <ScopeRow label="Block cloud CLI commands" hint="Blocks AWS, GCP, Azure, and similar CLI tools that modify infrastructure.">
              <Toggle
                checked={policy.dangerous_operations.block_cloud_cli}
                onChange={(v) => patch('dangerous_operations', { ...policy.dangerous_operations, block_cloud_cli: v })}
              />
            </ScopeRow>
            <ScopeRow label="Block cron jobs" hint="Prevents agents from scheduling persistent background tasks.">
              <Toggle
                checked={policy.persistence.block_cron}
                onChange={(v) => patch('persistence', { ...policy.persistence, block_cron: v })}
              />
            </ScopeRow>
            <ScopeRow label="Block launch agents" hint="Prevents agents from installing macOS LaunchAgents that run at login.">
              <Toggle
                checked={policy.persistence.block_launch_agents}
                onChange={(v) => patch('persistence', { ...policy.persistence, block_launch_agents: v })}
              />
            </ScopeRow>
          </ScopeSection>

          {/* Unrecognized tools */}
          <ScopeSection
            title="Unrecognized tools"
            summary={unknownSummary}
            description="When Consentry encounters a tool argument it doesn't recognize — one that isn't in its built-in catalog or AI-classified cache — this setting decides what happens. Blocking is safest; flagging sends it to your approval queue; allowing passes it through."
          >
            <ScopeRow label="When an argument type is unrecognized">
              <SegmentedControl
                options={['block', 'flag', 'allow'] as const}
                value={policy.unknown_arguments.behavior}
                onChange={(v) => patch('unknown_arguments', { behavior: v })}
              />
            </ScopeRow>
          </ScopeSection>

          {/* Failure behavior */}
          <ScopeSection
            title="On error"
            summary={failSummary}
            description="If Consentry itself encounters an error while evaluating a tool call — a rule throws, the database is unavailable, etc. — this setting controls the fallback. Fail closed blocks the call to keep you safe. Fail open lets it through so agents aren't disrupted."
          >
            <ScopeRow label="If policy evaluation fails">
              <SegmentedControl
                options={['fail_closed', 'fail_open'] as const}
                value={policy.failure_behavior}
                onChange={(v) => patch('failure_behavior', v)}
                labels={{ fail_closed: 'Block', fail_open: 'Allow' }}
              />
            </ScopeRow>
          </ScopeSection>

        </div>
      </section>

      {/* ── Action bar ───────────────────────────────────────────────────── */}
      <div className={`flex items-center justify-between gap-4 transition-opacity duration-200 ${isDirty ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        <div className="flex items-center gap-3">
          <button
            onClick={handleReset}
            disabled={saving}
            className="flex items-center gap-1.5 text-[13px] text-neutral-500 hover:text-neutral-600 dark:hover:text-neutral-500 disabled:opacity-40 transition-colors"
          >
            <RotateCcw className="w-3 h-3" strokeWidth={1.5} />
            Reset to default
          </button>
          {saveError && <span className="text-[12px] text-red-500">{saveError}</span>}
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-neutral-900 dark:bg-neutral-100 text-[13px] text-white dark:text-neutral-900 hover:bg-neutral-700 dark:hover:bg-neutral-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {saving ? 'Saving…' : 'Save changes'}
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
