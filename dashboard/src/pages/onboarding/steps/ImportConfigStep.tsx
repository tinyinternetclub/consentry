import { useState } from "react";
import {
  Monitor,
  Terminal,
  Server,
  Puzzle,
  Globe,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type { OnboardingState } from "../OnboardingWizard";
import StepContainer from "../../../components/ui/StepContainer";
import Button from "../../../components/ui/Button";
import CopyButton from "../../../components/ui/CopyButton";
import SelectableCard from "../../../components/ui/SelectableCard";
import { Typography } from "../../../components/ui/Typography";
import { useServers } from "../../../hooks/useServers";
import { useConnectors } from "../../../hooks/useConnectors";
import { useExtensions } from "../../../hooks/useExtensions";
import { api } from "../../../lib/api";

interface Props {
  state: OnboardingState;
}

const HOOK_SNIPPET = `{
  "hooks": {
    "PreToolUse": [{
      "matcher": "^(mcp__.+__.+|[A-Za-z][A-Za-z0-9_ -]*:[A-Za-z0-9_.-]+|[A-Za-z][A-Za-z0-9_ -]*)$",
      "hooks": [{ "type": "command", "command": "consentry hook", "timeout": 10 }]
    }]
  }
}`;

export default function ImportConfigStep({ state }: Props) {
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
          Consentry detects and configures the integration surfaces it can see
          in Claude Desktop and Claude Code. This step shows what will be
          monitored and where each surface comes from.
        </Typography>
      </div>

      <div className="space-y-3">
        <SelectableCard
          type="checkbox"
          selected={state.clients.includes("claude-desktop")}
          onToggle={() => {}}
          readOnly
          icon={Monitor}
          title="Claude Desktop"
          badge="Configured"
          description={
            <>
              Consentry will read your{" "}
              <Typography variant="code" className="bg-white">claude_desktop_config.json</Typography>{" "}
              and wrap detected local MCP servers automatically. No manual
              edits needed.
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
          selected={state.clients.includes("claude-code")}
          onToggle={() => {}}
          readOnly
          icon={Terminal}
          title="Claude Code"
          badge="Hooked"
          description={
            <>
              Consentry uses the hook in{" "}
              <Typography variant="code" className="bg-white">
                ~/.claude/settings.json
              </Typography>{" "}
              to review connector calls before they execute.
            </>
          }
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
                  <Typography variant="code" className="bg-white">
                    ~/.claude/settings.json
                  </Typography>
                </Typography>
              </div>
            ) : (
              <>
                <Button
                  variant="secondary"
                  fullWidth
                  onClick={handleInstall}
                  disabled={installing}
                >
                  {installing ? "Setting up…" : "Set up automatically"}
                </Button>
                {installError && (
                  <Typography
                    variant="muted"
                    size="sm"
                    className="text-status-red"
                  >
                    {installError}
                  </Typography>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  icon={showManual ? ChevronUp : ChevronDown}
                  iconPosition="left"
                  onClick={() => setShowManual((v) => !v)}
                  className="text-xs text-neutral-400 dark:text-neutral-500"
                >
                  Set up manually
                </Button>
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
                      <Typography variant="code" className="bg-white">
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
                <div className="flex items-center justify-between gap-3">
                  <Typography
                    variant="small"
                    uppercase
                    className="tracking-wider"
                  >
                    Installed Extensions
                  </Typography>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-sage-600 dark:text-sage-400 bg-sage-100 dark:bg-sage-950/50 px-1.5 py-0.5 rounded">
                    Installed
                  </span>
                </div>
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
                    No extensions installed. Add them from Claude's extension
                    marketplace.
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
                        Claude extension • {ext.tools.length}{" "}
                        {ext.tools.length === 1 ? "tool" : "tools"}
                      </Typography>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 divide-y divide-neutral-100 dark:divide-neutral-800 overflow-hidden">
              <div className="px-4 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <Typography
                    variant="small"
                    uppercase
                    className="tracking-wider"
                  >
                    Remote Connectors
                  </Typography>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-sage-600 dark:text-sage-400 bg-sage-100 dark:bg-sage-950/50 px-1.5 py-0.5 rounded">
                    Cataloged
                  </span>
                </div>
              </div>
              {connectorsLoading ? (
                <div className="px-4 py-3">
                  <Typography variant="muted" size="sm">
                    Scanning…
                  </Typography>
                </div>
              ) : connectors.length === 0 ? (
                <div className="px-4 py-3">
                  <Typography variant="muted" size="sm">
                    No remote connectors surfaced yet. Once the Claude Code
                    hook is active, Consentry can review supported connector
                    calls here and in the dashboard.
                  </Typography>
                </div>
              ) : (
                connectors.map((connector) => (
                  <div
                    key={connector.id}
                    className="px-4 py-3 flex items-center gap-3"
                  >
                    <Globe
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
                        {connector.displayName}
                      </Typography>
                      <Typography
                        variant="muted"
                        size="sm"
                        as="p"
                        className="truncate"
                      >
                        Hook-monitored connector surface
                      </Typography>
                    </div>
                  </div>
                ))
              )}
            </div>
            <Typography variant="muted" size="sm" as="p">
              This list reflects installed Claude extensions. Remote connectors
              are monitored through the Claude Code hook and are surfaced
              separately because they are not installed from the same registry.
            </Typography>
          </div>
        </SelectableCard>
      </div>
    </StepContainer>
  );
}
