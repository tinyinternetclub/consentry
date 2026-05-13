import { useState, useEffect, useCallback } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { Typography } from '../../components/ui/Typography';
import Toggle from '../../components/ui/Toggle';
import Panel from '../../components/ui/Panel';
import Button from '../../components/ui/Button';
import { THEMES, usePalette } from '../../context/PaletteContext';
import { useTimeFormat } from '../../context/TimeFormatContext';
import InfoTooltip from '../../components/ui/InfoTooltip';
import { api } from '../../lib/api';
import { useApiHealth } from '../../hooks/useApiHealth';
import { useLaunchAgent } from '../../hooks/useLaunchAgent';

// ─── Local sub-components ─────────────────────────────────────────────────────

function Row({ label, tooltip, children }: { label: string; tooltip?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between py-3.5 gap-2 sm:gap-4">
      <span className="flex items-center gap-1.5 text-[14px] text-neutral-700 dark:text-neutral-300 shrink-0">
        {label}
        {tooltip && <InfoTooltip text={tooltip} />}
      </span>
      <div className="flex items-center gap-2 w-full sm:w-auto">{children}</div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1">
      <Typography variant="small" uppercase className="mb-1 text-neutral-400 dark:text-neutral-600">
        {title}
      </Typography>
      <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
        {children}
      </div>
    </section>
  );
}

function parseSqliteUtcTimestamp(timestamp: string): Date {
  return new Date(timestamp.replace(' ', 'T') + 'Z');
}

function formatHookObservationTime(timestamp: string, formatTime: (date: Date) => string): string {
  const parsed = parseSqliteUtcTimestamp(timestamp);
  return `${parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${formatTime(parsed)}`;
}



function SettingsInput({ value, onChange, placeholder, type = 'text', error }: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  error?: string;
}) {
  return (
    <div className="flex flex-col items-stretch sm:items-end gap-1 w-full sm:w-auto">
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full sm:w-44 px-2.5 py-1.5 rounded-md border bg-white dark:bg-neutral-900 text-[13px] text-left sm:text-right text-neutral-800 dark:text-neutral-200 placeholder:text-neutral-400 dark:placeholder:text-neutral-600 focus:outline-none focus:ring-1 transition-colors ${
          error
            ? 'border-red-400 dark:border-red-600 focus:ring-red-400'
            : 'border-neutral-200 dark:border-neutral-700 focus:ring-neutral-400 dark:focus:ring-neutral-500'
        }`}
      />
      {error && <span className="text-[11px] text-red-500 dark:text-red-400">{error}</span>}
    </div>
  );
}

function DisplaySection() {
  const { use24Hour, setUse24Hour, formatTime } = useTimeFormat();
  const preview = formatTime(new Date());
  return (
    <Section title="Display">
      <Row label="24-hour clock" tooltip={`Time will appear as ${preview}`}>
        <Toggle enabled={use24Hour} onChange={setUse24Hour} />
      </Row>
    </Section>
  );
}

function ThemePicker() {
  const { theme, setThemeId } = usePalette();

  return (
    <div className="grid grid-cols-5 gap-3 pt-1">
      {THEMES.map((t) => {
        const active = t.id === theme.id;
        return (
          <button
            key={t.id}
            disabled={!t.available}
            onClick={() => t.available && setThemeId(t.id)}
            className={`group relative flex flex-col items-center gap-2 rounded-xl p-3 border transition-all
              ${active
                ? 'border-neutral-400 dark:border-neutral-500 bg-neutral-50 dark:bg-neutral-800/60'
                : t.available
                  ? 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800/40 cursor-pointer'
                  : 'border-neutral-100 dark:border-neutral-800/50 opacity-40 cursor-not-allowed'
              }`}
          >
            <div className="flex gap-1">
              {t.swatches.map((hex, i) => (
                <span key={i} className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: hex }} />
              ))}
            </div>
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-none">
              {t.label}
            </span>
            {active && (
              <span className="absolute top-1.5 right-1.5 w-3.5 h-3.5 rounded-full bg-neutral-700 dark:bg-neutral-300 flex items-center justify-center">
                <Check className="w-2 h-2 text-white dark:text-neutral-900" strokeWidth={3} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ─── Intent Analysis provider defaults ───────────────────────────────────────

type ProviderOption = 'anthropic' | 'openai-compatible' | 'ollama';

type IntentSettingsSnapshot = {
  provider: ProviderOption;
  baseUrl: string;
  apiKey: string;
  model: string;
};

type HookObservation = {
  id: string;
  raw_tool_name: string | null;
  parsed_tool_name: string | null;
  server_key: string | null;
  server_id: string | null;
  origin_kind: string;
  client_context: string | null;
  session_id: string | null;
  observed_at: string;
};

const PROVIDER_DEFAULTS: Record<ProviderOption, { baseUrl: string; model: string; needsKey: boolean }> = {
  anthropic:          { baseUrl: 'https://api.anthropic.com',      model: 'claude-haiku-4-5-20251001', needsKey: true },
  'openai-compatible': { baseUrl: 'https://api.openai.com/v1',     model: 'gpt-4o-mini',               needsKey: true },
  ollama:              { baseUrl: 'http://localhost:11434/v1',      model: 'qwen2.5:7b',                needsKey: false },
};

// ─── Main component ───────────────────────────────────────────────────────────

export default function SettingsScreen() {
  // ── API health polling ────────────────────────────────────────────────────
  const apiHealth = useApiHealth(true);

  // ── Platform detection ────────────────────────────────────────────────────
  const [platform, setPlatform] = useState<string | null>(null);
  const isMacOS = platform === 'darwin';

  // ── LaunchAgent state ─────────────────────────────────────────────────────
  const {
    installed: launchAgentInstalled,
    loading: launchAgentLoading,
    enable: enableLaunchAgent,
    disable: disableLaunchAgent,
  } = useLaunchAgent(true);

  // ── Daemon state ──────────────────────────────────────────────────────────
  const [daemonActive, setDaemonActive] = useState<boolean | null>(null);
  const [autoWrap, setAutoWrap] = useState(true);

  // ── Intent Analysis state ─────────────────────────────────────────────────
  const [aiEnabled, setAiEnabled] = useState(false);
  const [provider, setProvider] = useState<ProviderOption>('ollama');
  const [baseUrl, setBaseUrl] = useState(PROVIDER_DEFAULTS.ollama.baseUrl);
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(PROVIDER_DEFAULTS.ollama.model);
  const [intentSnapshot, setIntentSnapshot] = useState<IntentSettingsSnapshot | null>(null);
  const { formatTime } = useTimeFormat();

  // ── Intent save / test state ──────────────────────────────────────────────
  type SaveState = 'idle' | 'saving' | 'saved' | 'error';
  type TestState = 'idle' | 'testing' | 'ok' | 'error';
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [testState, setTestState] = useState<TestState>('idle');
  const [testError, setTestError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [hookObservations, setHookObservations] = useState<HookObservation[]>([]);

  // ── Load config on mount ──────────────────────────────────────────────────
  useEffect(() => {
    api.get<{ daemonActive: boolean; platform?: string }>('/status')
      .then((s) => {
        setDaemonActive(s.daemonActive);
        if (s.platform) setPlatform(s.platform);
      })
      .catch(() => setDaemonActive(false));

    api.get<Record<string, unknown>>('/config').then((cfg) => {
      if (typeof cfg.autoWrap === 'boolean') setAutoWrap(cfg.autoWrap);
      const ia = cfg.intentAnalysis as Record<string, unknown> | undefined;
      if (ia) {
        setAiEnabled(true);
        const p = ia.provider as string;
        const mapped: ProviderOption = p === 'anthropic' ? 'anthropic'
          : (ia.baseUrl as string)?.includes('11434') ? 'ollama'
          : 'openai-compatible';
        const nextBaseUrl = (ia.baseUrl as string) ?? PROVIDER_DEFAULTS[mapped].baseUrl;
        const nextApiKey = (ia.apiKey as string) ?? '';
        const nextModel = (ia.model as string) ?? PROVIDER_DEFAULTS[mapped].model;
        setProvider(mapped);
        setBaseUrl(nextBaseUrl);
        setApiKey(nextApiKey);
        setModel(nextModel);
        setIntentSnapshot({
          provider: mapped,
          baseUrl: nextBaseUrl,
          apiKey: nextApiKey,
          model: nextModel,
        });
      } else {
        setAiEnabled(false);
        setProvider('ollama');
        setBaseUrl(PROVIDER_DEFAULTS.ollama.baseUrl);
        setApiKey('');
        setModel(PROVIDER_DEFAULTS.ollama.model);
        setIntentSnapshot({
          provider: 'ollama',
          baseUrl: PROVIDER_DEFAULTS.ollama.baseUrl,
          apiKey: '',
          model: PROVIDER_DEFAULTS.ollama.model,
        });
      }
    }).catch(() => {});

    api.get<HookObservation[]>('/hook/observations')
      .then((rows) => setHookObservations(rows))
      .catch(() => setHookObservations([]));

  }, []);

  // ── Persist helpers ───────────────────────────────────────────────────────
  const saveAutoWrap = useCallback(async (val: boolean) => {
    setAutoWrap(val);
    await api.put('/config', { autoWrap: val }).catch(() => {});
  }, []);

  function validateIntentFields(): Record<string, string> {
    const errs: Record<string, string> = {};
    if (!baseUrl.trim()) errs.baseUrl = 'Base URL is required';
    if (!model.trim()) errs.model = 'Model is required';
    if (PROVIDER_DEFAULTS[provider].needsKey && !apiKey.trim()) errs.apiKey = 'API key is required';
    return errs;
  }

  const handleSaveIntent = useCallback(async () => {
    const errs = validateIntentFields();
    if (Object.keys(errs).length > 0) {
      setValidationErrors(errs);
      return;
    }
    setValidationErrors({});
    setSaveState('saving');
    try {
      const intentAnalysis = {
        provider: provider === 'ollama' ? 'openai-compatible' : provider,
        baseUrl: baseUrl.trim(),
        apiKey: provider === 'ollama' ? null : (apiKey.trim() || null),
        model: model.trim(),
      };
      await api.put('/config', { intentAnalysis });
      setIntentSnapshot({
        provider,
        baseUrl: baseUrl.trim(),
        apiKey: provider === 'ollama' ? '' : apiKey.trim(),
        model: model.trim(),
      });
      setSaveState('saved');
      setTimeout(() => setSaveState('idle'), 2000);
    } catch {
      setSaveState('error');
      setTimeout(() => setSaveState('idle'), 3000);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, baseUrl, apiKey, model]);

  const handleTestConnection = useCallback(async () => {
    const errs = validateIntentFields();
    if (Object.keys(errs).length > 0) {
      setValidationErrors(errs);
      return;
    }
    setValidationErrors({});
    setTestState('testing');
    setTestError(null);
    try {
      const result = await api.post<{ ok: boolean; error?: string }>('/intent/test', {
        provider: provider === 'ollama' ? 'openai-compatible' : provider,
        baseUrl: baseUrl.trim(),
        apiKey: provider === 'ollama' ? null : (apiKey.trim() || null),
        model: model.trim(),
      });
      if (result.ok) {
        setTestState('ok');
        setTimeout(() => setTestState('idle'), 4000);
      } else {
        setTestState('error');
        setTestError(result.error ?? 'Unknown error');
      }
    } catch (err) {
      setTestState('error');
      setTestError(err instanceof Error ? err.message : 'Request failed');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, baseUrl, apiKey, model]);

  const handleProviderChange = useCallback((p: ProviderOption) => {
    setProvider(p);
    setBaseUrl(PROVIDER_DEFAULTS[p].baseUrl);
    setModel(PROVIDER_DEFAULTS[p].model);
    if (p === 'ollama') setApiKey('');
    setValidationErrors({});
    setTestState('idle');
    setTestError(null);
  }, []);

  const hasIntentChanges = aiEnabled && intentSnapshot !== null && (
    provider !== intentSnapshot.provider ||
    baseUrl.trim() !== intentSnapshot.baseUrl ||
    (provider === 'ollama' ? '' : apiKey.trim()) !== intentSnapshot.apiKey ||
    model.trim() !== intentSnapshot.model
  );

  return (
    <div className="space-y-10">

            {/* ── System ─────────────────────────────────────────────────── */}
            <Section title="System">
              <Row label="API status" tooltip="Whether the Consentry API backend is reachable from this dashboard.">
                {apiHealth === 'checking' ? (
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-neutral-400 dark:text-neutral-600">
                    <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 dark:bg-neutral-600 animate-pulse" />
                    Checking…
                  </span>
                ) : apiHealth === 'online' ? (
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-neutral-500 dark:text-neutral-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                    Connected
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-red-500 dark:text-red-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                    Unavailable
                  </span>
                )}
              </Row>
              {apiHealth === 'offline' && (
                <div className="pt-2 pb-1">
                  <Typography variant="muted" className="text-red-600 dark:text-red-400 leading-relaxed">
                    The Consentry API is offline. Auto-start is not enabled.
                    Go to Settings → Auto-start to fix this permanently.
                  </Typography>
                </div>
              )}
            </Section>

            {/* ── Auto-start (macOS only) ────────────────────────────────── */}
            {isMacOS && (
              <Section title="Auto-start">
                <div className="py-3">
                  <Typography variant="muted" className="leading-relaxed">
                    When enabled, Consentry starts automatically each time you log in.
                  </Typography>
                </div>
                <Row
                  label="Status"
                  tooltip="Whether the Consentry LaunchAgent is installed to auto-start at login."

                >
                  {launchAgentInstalled ? (
                    <span className="inline-flex items-center gap-1.5 text-[13px] text-emerald-600 dark:text-emerald-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Enabled
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[13px] text-neutral-400 dark:text-neutral-600">
                      <span className="w-1.5 h-1.5 rounded-full bg-neutral-300 dark:bg-neutral-600" />
                      Disabled
                    </span>
                  )}
                </Row>
                <div className="py-3">
                  <Button
                    variant={launchAgentInstalled ? 'outline' : 'primary'}
                    size="sm"
                    onClick={() => {
                      if (launchAgentInstalled) {
                        disableLaunchAgent();
                      } else {
                        enableLaunchAgent();
                      }
                    }}
                    disabled={launchAgentLoading}
                  >
                    {launchAgentLoading
                      ? 'Saving…'
                      : launchAgentInstalled
                        ? 'Disable auto-start'
                        : 'Enable auto-start'}
                  </Button>
                </div>
              </Section>
            )}

            {/* ── Daemon ─────────────────────────────────────────────────── */}
            <Section title="Daemon">
              <Row
                label="Auto-wrap new servers"
                tooltip="Automatically wraps any new MCP servers added to your Claude Desktop config with the Consentry proxy."
              >
                <Toggle enabled={autoWrap} onChange={saveAutoWrap} />
              </Row>
              <Row
                label="Daemon status"
                tooltip="The daemon watches your Claude Desktop config for new servers and keeps them wrapped."
              >
                {daemonActive === null ? (
                  <span className="text-[13px] text-neutral-400 dark:text-neutral-600">Checking…</span>
                ) : daemonActive ? (
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-neutral-500 dark:text-neutral-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                    Running
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-neutral-400 dark:text-neutral-600">
                    <span className="w-1.5 h-1.5 rounded-full bg-neutral-300 dark:bg-neutral-600" />
                    Not running
                  </span>
                )}
              </Row>
            </Section>

            {/* ── Auto-start (macOS only) ────────────────────────────────── */}
            {isMacOS && (
              <Section title="Auto-start">
                <div className="py-3">
                  <Typography variant="muted" className="leading-relaxed">
                    When enabled, Consentry starts automatically each time you log in.
                  </Typography>
                </div>
                <Row
                  label="Status"
                  tooltip="Whether the Consentry LaunchAgent is installed to auto-start at login."

                >
                  {launchAgentInstalled ? (
                    <span className="inline-flex items-center gap-1.5 text-[13px] text-emerald-600 dark:text-emerald-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                      Enabled
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[13px] text-neutral-400 dark:text-neutral-600">
                      <span className="w-1.5 h-1.5 rounded-full bg-neutral-300 dark:bg-neutral-600" />
                      Disabled
                    </span>
                  )}
                </Row>
                <div className="py-3">
                  <Button
                    variant={launchAgentInstalled ? 'outline' : 'primary'}
                    size="sm"
                    onClick={() => {
                      if (launchAgentInstalled) {
                        disableLaunchAgent();
                      } else {
                        enableLaunchAgent();
                      }
                    }}
                    disabled={launchAgentLoading}
                  >
                    {launchAgentLoading
                      ? 'Saving…'
                      : launchAgentInstalled
                        ? 'Disable auto-start'
                        : 'Enable auto-start'}
                  </Button>
                </div>
              </Section>
            )}

            {/* ── Daemon ─────────────────────────────────────────────────── */}
            <Section title="Daemon">
              <Row
                label="Auto-wrap new servers"
                tooltip="Automatically wraps any new MCP servers added to your Claude Desktop config with the Consentry proxy."
              >
                <Toggle enabled={autoWrap} onChange={saveAutoWrap} />
              </Row>
              <Row
                label="Daemon status"
                tooltip="The daemon watches your Claude Desktop config for new servers and keeps them wrapped."
              >
                {daemonActive === null ? (
                  <span className="text-[13px] text-neutral-400 dark:text-neutral-600">Checking…</span>
                ) : daemonActive ? (
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-neutral-500 dark:text-neutral-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                    Running
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-neutral-400 dark:text-neutral-600">
                    <span className="w-1.5 h-1.5 rounded-full bg-neutral-300 dark:bg-neutral-600" />
                    Not running
                  </span>
                )}
              </Row>
            </Section>

            {/* ── Intent Analysis ────────────────────────────────────────── */}
            <Section title="Intent Analysis">
              <div className="py-3">
                <Typography variant="muted" className="leading-relaxed">
                  Use AI to classify tool calls that Consentry cannot confidently categorize on its own.
                </Typography>
              </div>
              <Row
                label="AI risk classification"
                tooltip="Uses an AI model to classify tool calls that Consentry doesn't recognize. Requires a compatible provider."
              >
                <Toggle
                  enabled={aiEnabled}
                  onChange={async (v) => {
                    setAiEnabled(v);
                    setTestState('idle');
                    setTestError(null);
                    setSaveState('idle');
                    if (!v) {
                      await api.put('/config', { intentAnalysis: null }).catch(() => {});
                    }
                  }}
                />
              </Row>
              {aiEnabled && (
                <>
                  <div className="pt-3 space-y-3">
                    <Panel
                      title="What the model sees"
                      hint="The model sees the tool name, description, and parameters needed for classification. It does not see your broader chat history."
                    />

                    <Panel
                      title="Provider setup"
                      hint="Choose the model provider and connection details Consentry should use for risk classification."
                    >
                      <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                        <Row
                          label="Provider"
                          tooltip="The AI provider to use for risk classification."
                        >
                          <div className="relative w-full sm:w-auto">
                            <select
                              value={provider}
                              onChange={(e) => handleProviderChange(e.target.value as ProviderOption)}
                              className="appearance-none w-full sm:w-auto pl-2.5 pr-7 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-[13px] text-left sm:text-right text-neutral-700 dark:text-neutral-300 focus:outline-none focus:ring-1 focus:ring-neutral-400 cursor-pointer"
                            >
                              <option value="anthropic">Anthropic</option>
                              <option value="openai-compatible">OpenAI-compatible</option>
                              <option value="ollama">Ollama (local)</option>
                            </select>
                            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-neutral-400" strokeWidth={1.5} />
                          </div>
                        </Row>
                        <Row
                          label="Base URL"
                          tooltip="The API endpoint for your provider."
                        >
                          <SettingsInput
                            value={baseUrl}
                            onChange={(v) => { setBaseUrl(v); setValidationErrors((e) => ({ ...e, baseUrl: '' })); }}
                            error={validationErrors.baseUrl}
                          />
                        </Row>
                        {PROVIDER_DEFAULTS[provider].needsKey && (
                          <Row
                            label="API key"
                            tooltip="Your API key for the selected provider. Stored locally in ~/.consentry/config.json."
                          >
                            <SettingsInput
                              type="password"
                              value={apiKey}
                              onChange={(v) => { setApiKey(v); setValidationErrors((e) => ({ ...e, apiKey: '' })); }}
                              placeholder="sk-..."
                              error={validationErrors.apiKey}
                            />
                          </Row>
                        )}
                        <Row
                          label="Model"
                          tooltip="The model to use for classification. Enter the model ID exactly as your provider expects it."
                        >
                          <SettingsInput
                            value={model}
                            onChange={(v) => { setModel(v); setValidationErrors((e) => ({ ...e, model: '' })); }}
                            placeholder={PROVIDER_DEFAULTS[provider].model}
                            error={validationErrors.model}
                          />
                        </Row>
                      </div>
                    </Panel>

                    {(hasIntentChanges || testState === 'ok' || testState === 'error' || saveState !== 'idle') && (
                      <Panel title="Connection status" hint="Test the provider before saving if you want to confirm the configuration works.">
                        <div className="flex items-center justify-between gap-3">
                          <div className="text-[12px] min-h-[18px]">
                            {testState === 'ok' && (
                              <span className="text-emerald-600 dark:text-emerald-400">Connected successfully</span>
                            )}
                            {testState === 'error' && (
                              <span className="text-red-500 dark:text-red-400 leading-relaxed">{testError}</span>
                            )}
                          </div>
                          {hasIntentChanges && (
                            <div className="flex items-center gap-2 shrink-0">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={handleTestConnection}
                                disabled={testState === 'testing' || saveState === 'saving'}
                              >
                                {testState === 'testing' ? 'Testing…' : 'Test connection'}
                              </Button>
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={handleSaveIntent}
                                disabled={saveState === 'saving'}
                              >
                                {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved' : saveState === 'error' ? 'Error' : 'Save'}
                              </Button>
                            </div>
                          )}
                        </div>
                      </Panel>
                    )}
                  </div>
                </>
              )}
            </Section>

            {/* ── About ─────────────────────────────────────────────────── */}
            <Section title="About">
              <Row label="Version">
                <span className="text-[13px] text-neutral-400 dark:text-neutral-600 font-mono">0.1.0</span>
              </Row>
              <Row label="API endpoint">
                <a
                  href="http://localhost:9100"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[13px] text-neutral-400 dark:text-neutral-600 font-mono hover:underline hover:text-neutral-600 dark:hover:text-neutral-400 transition-colors"
                >
                  localhost:9100
                </a>
              </Row>
            </Section>

            <Section title="Hook diagnostics">
              <div className="py-3">
                <Typography variant="muted" className="leading-relaxed">
                  Recent hook observations help verify whether Claude is routing extension-style tool calls through Consentry. Hooked calls may look like <Typography variant="code">Figma:use_figma</Typography>, <Typography variant="code">Filesystem:list_allowed_directories</Typography>, or plain names like <Typography variant="code">Use Figma</Typography>.
                </Typography>
                <Typography variant="muted" className="leading-relaxed mt-2">
                  For deeper diagnostics, compare this list with the raw hook log at <Typography variant="code">~/.consentry/hook-debug.log</Typography>. If Claude shows a tool call in the transcript but nothing lands there, that surface is bypassing the current hook path.
                </Typography>
              </div>
              {hookObservations.length === 0 ? (
                <div className="py-3">
                  <Typography variant="muted" className="leading-relaxed">
                    No hook observations yet. Trigger a connector or extension tool call after installing the broader hook matcher to see whether Consentry can observe it.
                  </Typography>
                </div>
              ) : (
                hookObservations.slice(0, 8).map((row) => (
                  <div key={row.id} className="py-3 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-4">
                      <Typography variant="body" weight="medium" className="text-sm text-neutral-800 dark:text-neutral-200">
                        {row.raw_tool_name ?? 'Unknown tool'}
                      </Typography>
                      <Typography variant="muted" className="text-[12px] text-neutral-500 dark:text-neutral-500 whitespace-nowrap">
                        {formatHookObservationTime(row.observed_at, formatTime)}
                      </Typography>
                    </div>
                    <Typography variant="muted" className="text-[12px] text-neutral-500 dark:text-neutral-500">
                      {row.origin_kind.replace(/_/g, ' ')}
                      {row.client_context ? ` • ${row.client_context.replace(/_/g, ' ')}` : ''}
                      {row.server_key ? ` • ${row.server_key}` : ''}
                      {row.parsed_tool_name ? ` • ${row.parsed_tool_name}` : ''}
                    </Typography>
                  </div>
                ))
              )}
            </Section>

            {/* ── Display ────────────────────────────────────────────────── */}
            <DisplaySection />

            {/* ── Theme ─────────────────────────────────────────────────── */}
            <section className="space-y-3">
              <Typography variant="small" uppercase className="text-neutral-400 dark:text-neutral-600">
                Theme
              </Typography>
              <ThemePicker />
            </section>

          </div>
  );
}
