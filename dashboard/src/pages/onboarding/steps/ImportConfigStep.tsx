import { useState } from "react";
import {
  Monitor,
  Terminal,
  Server,
  Puzzle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type { OnboardingState } from "../OnboardingWizard";
import StepContainer from "../../../components/ui/StepContainer";
import CopyButton from "../../../components/ui/CopyButton";
import SelectableCard from "../../../components/ui/SelectableCard";
import { Typography } from "../../../components/ui/Typography";
import { useServers } from "../../../hooks/useServers";
import { useConnectors } from "../../../hooks/useConnectors";
import { useExtensions } from "../../../hooks/useExtensions";
import { api } from "../../../lib/api";

interface Props {
  state: OnboardingState;
  setState: React.Dispatch<React.SetStateAction<OnboardingState>>;
}

const HOOK_SNIPPET = `{
  "hooks": {
    "PreToolUse": [{ "command": "consentry hook" }]
  }
}`;

type ClientId = "claude-desktop" | "claude-code";

export default function ImportConfigStep({ state, setState }: Props) {
  const { servers, loading: serversLoading } = useServers();
  const {
    connectors,
    loading: connectorsLoading,
    reload: reloadConnectors,
  } = useConnectors();
  const { extensions, loading: extensionsLoading } = useExtensions();
  const [installing, setInstalling] = useState(false);
  const [installError, setInstallError] = useState<string | null>(null);
  const [showManual, setShowManual] = useState(false);

  const hookActive = connectors[0]?.hookActive ?? false;

  const toggleClient = (id: ClientId) => {
    setState((prev) => ({
      ...prev,
      clients: prev.clients.includes(id)
        ? prev.clients.filter((c) => c !== id)
        : [...prev.clients, id],
    }));
  };

  const isSelected = (id: ClientId) => state.clients.includes(id);

  const handleInstall = async () => {
    setInstalling(true);
    setInstallError(null);
    try {
      await api.post("/hook/install");
      await reloadConnectors();
    } catch (err) {
      setInstallError(err instanceof Error ? err.message : "Install failed");
    } finally {
      setInstalling(false);
    }
  };

  return (
    <StepContainer>
      <div>
        <Typography variant="h2">Connect Your AI Client</Typography>
        <Typography variant="muted" size="default" className="mt-1">
          Select the clients you use. Consentry will set up each one
          automatically.
        </Typography>
      </div>

      <div className="space-y-3">
        <SelectableCard
          type="checkbox"
          selected={isSelected("claude-desktop")}
          onToggle={() => toggleClient("claude-desktop")}
          icon={Monitor}
          title="Claude Desktop"
          description={
            <>
              Consentry will read your{" "}
              <Typography variant="code">claude_desktop_config.json</Typography>{" "}
              and wrap each MCP server automatically. No manual edits needed.
            </>
          }
        >
          <div className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 divide-y divide-neutral-100 dark:divide-neutral-800 overflow-hidden">
            <div className="px-4 py-2.5">
              <Typography variant="small" uppercase className="tracking-wider">
                Detected Servers
              </Typography>
            </div>
            {serversLoading ? (
              <div className="px-4 py-3">
                <Typography variant="muted" size="sm">
                  Scanning…
                </Typography>
              </div>
            ) : servers.length === 0 ? (
              <div className="px-4 py-3">
                <Typography variant="muted" size="sm">
                  No servers detected. Open Claude Desktop at least once, then
                  return here.
                </Typography>
              </div>
            ) : (
              servers.map((s) => (
                <div key={s.id} className="px-4 py-3 flex items-center gap-3">
                  <Server
                    className="w-4 h-4 text-neutral-400 dark:text-neutral-500 flex-shrink-0"
                    strokeWidth={1.5}
                  />
                  <div className="flex-1 min-w-0">
                    <Typography
                      variant="body"
                      weight="medium"
                      as="p"
                      className="text-sm"
                    >
                      {s.name}
                    </Typography>
                    <Typography
                      variant="muted"
                      size="sm"
                      as="p"
                      className="font-mono truncate"
                    >
                      {s.command}
                      {s.args.length > 0 ? ` ${s.args.join(" ")}` : ""}
                    </Typography>
                  </div>
                </div>
              ))
            )}
          </div>
        </SelectableCard>

        <SelectableCard
          type="checkbox"
          selected={isSelected("claude-code")}
          onToggle={() => toggleClient("claude-code")}
          icon={Terminal}
          title="Claude Code"
          description="Intercepts remote connector calls before they execute."
        >
          <div className="space-y-3">
            {connectorsLoading ? null : hookActive ? (
              <div className="flex items-center gap-1.5">
                <CheckCircle2
                  className="w-4 h-4 text-status-green flex-shrink-0"
                  strokeWidth={1.5}
                />
                <Typography variant="muted" size="sm">
                  Hook detected in{" "}
                  <Typography variant="code">
                    ~/.claude/settings.json
                  </Typography>
                </Typography>
              </div>
            ) : (
              <>
                <button
                  onClick={handleInstall}
                  disabled={installing}
                  className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-4 py-2.5 text-sm font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {installing ? "Setting up…" : "Set up automatically"}
                </button>
                {installError && (
                  <Typography
                    variant="muted"
                    size="sm"
                    className="text-status-red"
                  >
                    {installError}
                  </Typography>
                )}
                <button
                  onClick={() => setShowManual((v) => !v)}
                  className="flex items-center gap-1 text-xs text-neutral-400 dark:text-neutral-500 hover:text-neutral-600 dark:hover:text-neutral-300 transition-colors"
                >
                  {showManual ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                  Set up manually
                </button>
                {showManual && (
                  <div className="space-y-2">
                    <div className="rounded-lg bg-neutral-900 dark:bg-neutral-950 border border-neutral-800 overflow-hidden">
                      <div className="flex items-center justify-between px-4 py-2 border-b border-neutral-800">
                        <Typography variant="small" className="font-mono">
                          settings.json
                        </Typography>
                        <CopyButton text={HOOK_SNIPPET} />
                      </div>
                      <pre className="px-4 py-3 text-xs text-neutral-300 font-mono leading-relaxed overflow-x-auto">
                        {HOOK_SNIPPET}
                      </pre>
                    </div>
                    <Typography variant="muted" size="sm" as="p">
                      Add to{" "}
                      <Typography variant="code">
                        ~/.claude/settings.json
                      </Typography>{" "}
                      — merge with any existing hooks entries.
                    </Typography>
                  </div>
                )}
              </>
            )}

            <div className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 divide-y divide-neutral-100 dark:divide-neutral-800 overflow-hidden">
              <div className="px-4 py-2.5">
                <Typography
                  variant="small"
                  uppercase
                  className="tracking-wider"
                >
                  Installed Connectors
                </Typography>
              </div>
              {extensionsLoading ? (
                <div className="px-4 py-3">
                  <Typography variant="muted" size="sm">
                    Scanning…
                  </Typography>
                </div>
              ) : extensions.length === 0 ? (
                <div className="px-4 py-3">
                  <Typography variant="muted" size="sm">
                    No connectors installed. Add them from Claude Code's
                    connector marketplace.
                  </Typography>
                </div>
              ) : (
                extensions.map((ext) => (
                  <div
                    key={ext.id}
                    className="px-4 py-3 flex items-center gap-3"
                  >
                    <Puzzle
                      className="w-4 h-4 text-neutral-400 dark:text-neutral-500 flex-shrink-0"
                      strokeWidth={1.5}
                    />
                    <div className="flex-1 min-w-0">
                      <Typography
                        variant="body"
                        weight="medium"
                        as="p"
                        className="text-sm"
                      >
                        {ext.displayName}
                      </Typography>
                      <Typography
                        variant="muted"
                        size="sm"
                        as="p"
                        className="truncate"
                      >
                        {ext.tools.length}{" "}
                        {ext.tools.length === 1 ? "tool" : "tools"}
                      </Typography>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </SelectableCard>
      </div>
    </StepContainer>
  );
}
