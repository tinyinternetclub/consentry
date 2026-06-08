import { useState, useEffect, useCallback } from "react";
import { ChevronDown } from "lucide-react";
import { Typography } from "../../components/ui/Typography";
import Toggle from "../../components/ui/Toggle";
import Panel from "../../components/ui/Panel";
import Button from "../../components/ui/Button";
import { useTimeFormat } from "../../context/TimeFormatContext";
import { useReducedMotion } from "../../context/ReducedMotionContext";
import InfoTooltip from "../../components/ui/InfoTooltip";
import { api } from "../../lib/api";
import { useApiHealth } from "../../hooks/useApiHealth";
import { useLaunchAgent } from "../../hooks/useLaunchAgent";
import { useHookInstall } from "../../hooks/useHookInstall";

// ─── Local sub-components ─────────────────────────────────────────────────────

function Row({
  label,
  tooltip,
  children,
}: {
  label: string;
  tooltip?: string;
  children: React.ReactNode;
}) {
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

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-1">
      <Typography
        variant="small"
        uppercase
        className="mb-1 text-neutral-400 dark:text-neutral-600"
      >
        {title}
      </Typography>
      <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
        {children}
      </div>
    </section>
  );
}

function SettingsInput({
  value,
  onChange,
  placeholder,
  type = "text",
  error,
}: {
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
            ? "border-red-400 dark:border-red-600 focus:ring-red-400"
            : "border-neutral-200 dark:border-neutral-700 focus:ring-neutral-400 dark:focus:ring-neutral-500"
        }`}
      />
      {error && (
        <span className="text-[11px] text-red-500 dark:text-red-400">
          {error}
        </span>
      )}
    </div>
  );
}

function DisplaySection() {
  const { use24Hour, setUse24Hour, formatTime } = useTimeFormat();
  const { reduceMotion, setReduceMotion } = useReducedMotion();
  const preview = formatTime(new Date());
  return (
    <Section title="Display">
      <Row label="24-hour clock" tooltip={`Time will appear as ${preview}`}>
        <Toggle enabled={use24Hour} onChange={setUse24Hour} />
      </Row>
      <Row
        label="Reduce motion"
        tooltip="Disables all animations and transitions in the dashboard."
      >
        <Toggle enabled={reduceMotion} onChange={setReduceMotion} />
      </Row>
    </Section>
  );
}

// ─── Intent Analysis provider defaults ───────────────────────────────────────

type ProviderOption = "anthropic" | "openai-compatible" | "ollama";

type IntentSettingsSnapshot = {
  provider: ProviderOption;
  baseUrl: string;
  apiKey: string;
  model: string;
};

type SessionLimitSnapshot = {
  enabled: boolean;
  maxCallsPerSession: string;
};

type ServerSyncResult = {
  wrapped: string[];
  alreadyWrapped: string[];
  restartRequired: boolean;
};

type ConfigUpdateResponse = Record<string, unknown> & {
  autoWrapSyncResult?: ServerSyncResult;
};

const PROVIDER_DEFAULTS: Record<
  ProviderOption,
  { baseUrl: string; model: string; needsKey: boolean }
> = {
  anthropic: {
    baseUrl: "https://api.anthropic.com",
    model: "claude-haiku-4-5-20251001",
    needsKey: true,
  },
  "openai-compatible": {
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    needsKey: true,
  },
  ollama: {
    baseUrl: "http://localhost:11434/v1",
    model: "qwen2.5:7b",
    needsKey: false,
  },
};

// ─── Main component ───────────────────────────────────────────────────────────

export default function SettingsScreen() {
  // ── API health polling ────────────────────────────────────────────────────
  const apiHealth = useApiHealth(true);

  // ── Platform detection ────────────────────────────────────────────────────
  const [platform, setPlatform] = useState<string | null>(null);
  const isMacOS = platform === "darwin";

  // ── LaunchAgent state ─────────────────────────────────────────────────────
  const {
    installed: launchAgentInstalled,
    loading: launchAgentLoading,
    enable: enableLaunchAgent,
    disable: disableLaunchAgent,
  } = useLaunchAgent(true);

  // ── Claude Code hook state ────────────────────────────────────────────────
  const {
    installed: hookInstalled,
    loading: hookLoading,
    error: hookError,
    install: installHook,
  } = useHookInstall(true);

  // ── Daemon state ──────────────────────────────────────────────────────────
  const [daemonActive, setDaemonActive] = useState<boolean | null>(null);
  const [autoWrap, setAutoWrap] = useState(true);
  const [sessionLimitEnabled, setSessionLimitEnabled] = useState(false);
  const [sessionLimit, setSessionLimit] = useState("200");
  const [sessionLimitSnapshot, setSessionLimitSnapshot] =
    useState<SessionLimitSnapshot | null>(null);

  // ── Intent Analysis state ─────────────────────────────────────────────────
  const [aiEnabled, setAiEnabled] = useState(false);
  const [provider, setProvider] = useState<ProviderOption>("ollama");
  const [baseUrl, setBaseUrl] = useState(PROVIDER_DEFAULTS.ollama.baseUrl);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(PROVIDER_DEFAULTS.ollama.model);
  const [intentSnapshot, setIntentSnapshot] =
    useState<IntentSettingsSnapshot | null>(null);

  // ── Intent save / test state ──────────────────────────────────────────────
  type SaveState = "idle" | "saving" | "saved" | "error";
  type TestState = "idle" | "testing" | "ok" | "error";
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [testState, setTestState] = useState<TestState>("idle");
  const [testError, setTestError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<
    Record<string, string>
  >({});
  const [sessionLimitError, setSessionLimitError] = useState<
    string | undefined
  >(undefined);
  const [sessionLimitSaveState, setSessionLimitSaveState] =
    useState<SaveState>("idle");
  const [serverSyncMessage, setServerSyncMessage] = useState<string | null>(
    null,
  );

  // ── Load config on mount ──────────────────────────────────────────────────
  useEffect(() => {
    api
      .get<{ daemonActive: boolean; platform?: string }>("/status")
      .then((s) => {
        setDaemonActive(s.daemonActive);
        if (s.platform) setPlatform(s.platform);
      })
      .catch(() => setDaemonActive(false));

    api
      .get<Record<string, unknown>>("/config")
      .then((cfg) => {
        if (typeof cfg.autoWrap === "boolean") setAutoWrap(cfg.autoWrap);
        const hooks = cfg.hooks as Record<string, unknown> | undefined;
        const sessionBudget = hooks?.sessionBudget as
          | Record<string, unknown>
          | undefined;
        const nextSessionLimitEnabled = sessionBudget?.enabled === true;
        const rawMax = sessionBudget?.maxCallsPerSession;
        const nextSessionLimit =
          typeof rawMax === "number" && Number.isFinite(rawMax) && rawMax > 0
            ? String(rawMax)
            : "200";
        setSessionLimitEnabled(nextSessionLimitEnabled);
        setSessionLimit(nextSessionLimit);
        setSessionLimitSnapshot({
          enabled: nextSessionLimitEnabled,
          maxCallsPerSession: nextSessionLimit,
        });
        const ia = cfg.intentAnalysis as Record<string, unknown> | undefined;
        if (ia) {
          setAiEnabled(true);
          const p = ia.provider as string;
          const mapped: ProviderOption =
            p === "anthropic"
              ? "anthropic"
              : (ia.baseUrl as string)?.includes("11434")
                ? "ollama"
                : "openai-compatible";
          const nextBaseUrl =
            (ia.baseUrl as string) ?? PROVIDER_DEFAULTS[mapped].baseUrl;
          const nextApiKey = (ia.apiKey as string) ?? "";
          const nextModel =
            (ia.model as string) ?? PROVIDER_DEFAULTS[mapped].model;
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
          setProvider("ollama");
          setBaseUrl(PROVIDER_DEFAULTS.ollama.baseUrl);
          setApiKey("");
          setModel(PROVIDER_DEFAULTS.ollama.model);
          setIntentSnapshot({
            provider: "ollama",
            baseUrl: PROVIDER_DEFAULTS.ollama.baseUrl,
            apiKey: "",
            model: PROVIDER_DEFAULTS.ollama.model,
          });
        }
      })
      .catch(() => {});
  }, []);

  // ── Persist helpers ───────────────────────────────────────────────────────
  const saveAutoWrap = useCallback(async (val: boolean) => {
    setAutoWrap(val);
    setServerSyncMessage(null);
    try {
      const response = await api.put<ConfigUpdateResponse>("/config", {
        autoWrap: val,
      });
      const syncResult = response.autoWrapSyncResult;
      if (val && syncResult) {
        if (syncResult.wrapped.length > 0) {
          setServerSyncMessage(
            `Protected ${syncResult.wrapped.length} server${syncResult.wrapped.length === 1 ? "" : "s"}. Restart Claude Desktop to apply changes.`,
          );
        } else {
          setServerSyncMessage(
            "No unprotected Claude Desktop servers were found.",
          );
        }
      }
    } catch {
      setServerSyncMessage("Could not update automatic protection settings.");
    }
  }, []);

  function validateSessionLimit(value: string): string | undefined {
    const trimmed = value.trim();
    if (!trimmed) return "Session limit is required";
    if (!/^\d+$/.test(trimmed)) return "Enter a whole number";
    const parsed = Number(trimmed);
    if (parsed < 1) return "Must be at least 1";
    return undefined;
  }

  const handleSaveSessionLimit = useCallback(async () => {
    const error = validateSessionLimit(sessionLimit);
    if (error) {
      setSessionLimitError(error);
      return;
    }
    setSessionLimitError(undefined);
    setSessionLimitSaveState("saving");
    const trimmed = sessionLimit.trim();
    try {
      await api.put("/config", {
        hooks: {
          sessionBudget: {
            enabled: sessionLimitEnabled,
            maxCallsPerSession: Number(trimmed),
          },
        },
      });
      setSessionLimit(trimmed);
      setSessionLimitSnapshot({
        enabled: sessionLimitEnabled,
        maxCallsPerSession: trimmed,
      });
      setSessionLimitSaveState("saved");
      setTimeout(() => setSessionLimitSaveState("idle"), 2000);
    } catch {
      setSessionLimitSaveState("error");
      setTimeout(() => setSessionLimitSaveState("idle"), 3000);
    }
  }, [sessionLimit, sessionLimitEnabled]);

  function validateIntentFields(): Record<string, string> {
    const errs: Record<string, string> = {};
    if (!baseUrl.trim()) errs.baseUrl = "Base URL is required";
    if (!model.trim()) errs.model = "Model is required";
    if (PROVIDER_DEFAULTS[provider].needsKey && !apiKey.trim())
      errs.apiKey = "API key is required";
    return errs;
  }

  const handleSaveIntent = useCallback(async () => {
    const errs = validateIntentFields();
    if (Object.keys(errs).length > 0) {
      setValidationErrors(errs);
      return;
    }
    setValidationErrors({});
    setSaveState("saving");
    try {
      const intentAnalysis = {
        provider: provider === "ollama" ? "openai-compatible" : provider,
        baseUrl: baseUrl.trim(),
        apiKey: provider === "ollama" ? null : apiKey.trim() || null,
        model: model.trim(),
      };
      await api.put("/config", { intentAnalysis });
      setIntentSnapshot({
        provider,
        baseUrl: baseUrl.trim(),
        apiKey: provider === "ollama" ? "" : apiKey.trim(),
        model: model.trim(),
      });
      setSaveState("saved");
      setTimeout(() => setSaveState("idle"), 2000);
    } catch {
      setSaveState("error");
      setTimeout(() => setSaveState("idle"), 3000);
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
    setTestState("testing");
    setTestError(null);
    try {
      const result = await api.post<{ ok: boolean; error?: string }>(
        "/intent/test",
        {
          provider: provider === "ollama" ? "openai-compatible" : provider,
          baseUrl: baseUrl.trim(),
          apiKey: provider === "ollama" ? null : apiKey.trim() || null,
          model: model.trim(),
        },
      );
      if (result.ok) {
        setTestState("ok");
        setTimeout(() => setTestState("idle"), 4000);
      } else {
        setTestState("error");
        setTestError(result.error ?? "Unknown error");
      }
    } catch (err) {
      setTestState("error");
      setTestError(err instanceof Error ? err.message : "Request failed");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, baseUrl, apiKey, model]);

  const handleProviderChange = useCallback((p: ProviderOption) => {
    setProvider(p);
    setBaseUrl(PROVIDER_DEFAULTS[p].baseUrl);
    setModel(PROVIDER_DEFAULTS[p].model);
    if (p === "ollama") setApiKey("");
    setValidationErrors({});
    setTestState("idle");
    setTestError(null);
  }, []);

  const hasIntentChanges =
    aiEnabled &&
    intentSnapshot !== null &&
    (provider !== intentSnapshot.provider ||
      baseUrl.trim() !== intentSnapshot.baseUrl ||
      (provider === "ollama" ? "" : apiKey.trim()) !== intentSnapshot.apiKey ||
      model.trim() !== intentSnapshot.model);

  const hasSessionLimitChanges =
    sessionLimitSnapshot !== null &&
    (sessionLimitEnabled !== sessionLimitSnapshot.enabled ||
      sessionLimit.trim() !== sessionLimitSnapshot.maxCallsPerSession);

  return (
    <div className="space-y-10">
      {/* ── System ─────────────────────────────────────────────────── */}
      <Section title="System">
        <Row
          label="API status"
          tooltip="Whether the Consentry API backend is reachable from this dashboard."
        >
          {apiHealth === "checking" ? (
            <span className="inline-flex items-center gap-1.5 text-[13px] text-neutral-400 dark:text-neutral-600">
              <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 dark:bg-neutral-600 animate-pulse" />
              Checking…
            </span>
          ) : apiHealth === "online" ? (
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
        {apiHealth === "offline" && (
          <div className="pt-2 pb-1">
            <Typography
              variant="muted"
              className="text-red-600 dark:text-red-400 leading-relaxed"
            >
              The Consentry API is offline. Auto-start is not enabled. Go to
              Settings → Auto-start to fix this permanently.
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
              variant={launchAgentInstalled ? "outline" : "primary"}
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
                ? "Saving…"
                : launchAgentInstalled
                  ? "Disable auto-start"
                  : "Enable auto-start"}
            </Button>
          </div>
        </Section>
      )}

      {/* ── Claude Code ────────────────────────────────────────────── */}
      <Section title="Claude Code">
        <div className="py-3">
          <Typography variant="muted" size="sm" className="leading-relaxed">
            Install the Consentry hook into{" "}
            <span className="font-mono text-[12px]">
              ~/.claude/settings.json
            </span>{" "}
            so Claude Code checks remote connector tool calls against your
            policy before they run.
          </Typography>
        </div>
        <Row
          label="Hook status"
          tooltip="Whether `consentry hook` is registered as a PreToolUse hook in ~/.claude/settings.json."
        >
          {hookInstalled ? (
            <span className="inline-flex items-center gap-1.5 text-[13px] text-emerald-600 dark:text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Installed
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[13px] text-neutral-400 dark:text-neutral-600">
              <span className="w-1.5 h-1.5 rounded-full bg-neutral-300 dark:bg-neutral-600" />
              Not installed
            </span>
          )}
        </Row>
        {!hookInstalled && (
          <div className="py-3">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                void installHook();
              }}
              disabled={hookLoading}
            >
              {hookLoading ? "Installing…" : "Install hook"}
            </Button>
          </div>
        )}
        {hookError && (
          <div className="pb-3">
            <Typography
              variant="muted"
              size="sm"
              className="text-red-600 dark:text-red-400 leading-relaxed"
            >
              Could not install the hook automatically ({hookError}). You can add
              it manually by editing{" "}
              <span className="font-mono text-[12px]">
                ~/.claude/settings.json
              </span>{" "}
              — see the Claude Code setup section of the README.
            </Typography>
          </div>
        )}
      </Section>

      {/* ── Daemon ─────────────────────────────────────────────────── */}
      <Section title="Daemon">
        <Row
          label="Automatically protect Claude Desktop servers"
          tooltip="When enabled, Consentry watches your Claude Desktop config and wraps any detected MCP servers with the Consentry proxy."
        >
          <Toggle enabled={autoWrap} onChange={saveAutoWrap} />
        </Row>
        <Row
          label="Daemon status"
          tooltip="The daemon watches your Claude Desktop config for new servers and keeps them wrapped."
        >
          {daemonActive === null ? (
            <span className="text-[13px] text-neutral-400 dark:text-neutral-600">
              Checking…
            </span>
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
        <div className="py-3 space-y-2">
          <Typography variant="muted" size="sm" className="leading-relaxed">
            Consentry always watches for Claude Desktop server changes. When
            this setting is off, new servers still appear in the dashboard, but
            they stay unprotected until you protect them manually.
          </Typography>
          {serverSyncMessage && (
            <Typography variant="muted" size="sm" className="leading-relaxed">
              {serverSyncMessage}
            </Typography>
          )}
        </div>
      </Section>

      <Section title="Safety">
        <div className="py-3">
          <Typography variant="muted" size="sm" className="leading-relaxed">
            Set a per-session tool-call limit to cap how much work an agent can
            do before Consentry pauses and asks for an extension.
          </Typography>
        </div>
        <Row
          label="Session limit"
          tooltip="Caps total tool calls in a single session. This is the same limit used by the CLI budget command."
        >
          <Toggle
            enabled={sessionLimitEnabled}
            onChange={(v) => {
              setSessionLimitEnabled(v);
              setSessionLimitSaveState("idle");
            }}
          />
        </Row>
        {sessionLimitEnabled && (
          <Row
            label="Max tool calls"
            tooltip="When the session reaches this many tool calls, Consentry blocks further calls until the limit is extended or the session restarts."
          >
            <SettingsInput
              type="number"
              value={sessionLimit}
              onChange={(v) => {
                setSessionLimit(v);
                setSessionLimitError(undefined);
                setSessionLimitSaveState("idle");
              }}
              placeholder="200"
              error={sessionLimitError}
            />
          </Row>
        )}
        {(hasSessionLimitChanges || sessionLimitSaveState !== "idle") && (
          <div className="py-3 flex items-center justify-between gap-3">
            <Typography variant="muted" size="sm" className="leading-relaxed">
              Changes apply to the current proxy as soon as you save.
            </Typography>
            <Button
              variant="primary"
              size="sm"
              onClick={handleSaveSessionLimit}
              disabled={sessionLimitSaveState === "saving"}
            >
              {sessionLimitSaveState === "saving"
                ? "Saving…"
                : sessionLimitSaveState === "saved"
                  ? "Saved"
                  : sessionLimitSaveState === "error"
                    ? "Error"
                    : "Save"}
            </Button>
          </div>
        )}
      </Section>

      {/* ── Intent Analysis ────────────────────────────────────────── */}
      <Section title="Intent Analysis">
        <div className="py-3">
          <Typography variant="muted" size="sm" className="leading-relaxed">
            Intent analysis helps Consentry classify unknown tools when they are
            not already covered by the built-in catalog.
          </Typography>
        </div>
        <div>
          <Row
            label="Enable"
            tooltip="Uses an AI model to classify tool calls that Consentry doesn't recognize. Requires a compatible provider."
          >
            <Toggle
              enabled={aiEnabled}
              onChange={async (v) => {
                setAiEnabled(v);
                setTestState("idle");
                setTestError(null);
                setSaveState("idle");
                if (!v) {
                  await api
                    .put("/config", { intentAnalysis: null })
                    .catch(() => {});
                } else {
                  await handleSaveIntent();
                }
              }}
            />
          </Row>
          {aiEnabled && (
            <div className="pt-0 space-y-3">
              <Typography
                variant="muted"
                size="sm"
                className="leading-relaxed text-neutral-500 dark:text-neutral-600"
              >
                Choose the model provider and connection details Consentry
                should use for intent analysis. With Ollama, the analysis stays
                on your machine, so nothing leaves your device. Each unknown
                tool is classified once and then cached for future calls.
              </Typography>

              <div>
                <Row
                  label="Provider"
                  tooltip="The AI provider to use for intent analysis."
                >
                  <div className="relative w-full sm:w-auto ">
                    <select
                      value={provider}
                      onChange={(e) =>
                        handleProviderChange(e.target.value as ProviderOption)
                      }
                      className="appearance-none w-full sm:w-auto pl-2.5 pr-7 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-[13px] text-left sm:text-right text-neutral-700 dark:text-neutral-300 focus:outline-none focus:ring-1 focus:ring-neutral-400 cursor-pointer"
                    >
                      <option value="anthropic">Anthropic</option>
                      <option value="openai-compatible">
                        OpenAI-compatible
                      </option>
                      <option value="ollama">Ollama (local)</option>
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-neutral-400"
                      strokeWidth={1}
                    />
                  </div>
                </Row>
                <Row
                  label="Base URL"
                  tooltip="The API endpoint for your provider."
                >
                  <SettingsInput
                    value={baseUrl}
                    onChange={(v) => {
                      setBaseUrl(v);
                      setValidationErrors((e) => ({ ...e, baseUrl: "" }));
                    }}
                    placeholder="http://localhost:11434/v1"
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
                      onChange={(v) => {
                        setApiKey(v);
                        setValidationErrors((e) => ({ ...e, apiKey: "" }));
                      }}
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
                    onChange={(v) => {
                      setModel(v);
                      setValidationErrors((e) => ({ ...e, model: "" }));
                    }}
                    placeholder={PROVIDER_DEFAULTS[provider].model}
                    error={validationErrors.model}
                  />
                </Row>
              </div>

              {(hasIntentChanges ||
                testState === "ok" ||
                testState === "error" ||
                saveState !== "idle") && (
                <Panel
                  title="Connection status"
                  hint="Test the provider before saving if you want to confirm the configuration works."
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-[12px] min-h-[18px]">
                      {testState === "ok" && (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          Connected successfully
                        </span>
                      )}
                      {testState === "error" && (
                        <span className="text-red-500 dark:text-red-400 leading-relaxed">
                          {testError}
                        </span>
                      )}
                    </div>
                    {hasIntentChanges && (
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleTestConnection}
                          disabled={
                            testState === "testing" || saveState === "saving"
                          }
                        >
                          {testState === "testing"
                            ? "Testing…"
                            : "Test connection"}
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={handleSaveIntent}
                          disabled={saveState === "saving"}
                        >
                          {saveState === "saving"
                            ? "Saving…"
                            : saveState === "saved"
                              ? "Saved"
                              : saveState === "error"
                                ? "Error"
                                : "Save"}
                        </Button>
                      </div>
                    )}
                  </div>
                </Panel>
              )}
            </div>
          )}
        </div>
      </Section>

      {/* ── About ─────────────────────────────────────────────────── */}
      <Section title="About">
        <Row label="Version">
          <span className="text-[13px] text-neutral-400 dark:text-neutral-600 font-mono">
            0.1.0
          </span>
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

      {/* ── Display ────────────────────────────────────────────────── */}
      <DisplaySection />
    </div>
  );
}
