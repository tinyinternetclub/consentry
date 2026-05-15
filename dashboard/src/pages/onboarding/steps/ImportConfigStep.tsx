import {
  Monitor,
  Terminal,
  Server,
  Puzzle,
  Globe,
} from "lucide-react";
import type { OnboardingState } from "../OnboardingWizard";
import StepContainer from "../../../components/ui/StepContainer";
import SelectableCard from "../../../components/ui/SelectableCard";
import { Typography } from "../../../components/ui/Typography";
import { useServers } from "../../../hooks/useServers";
import { useConnectors } from "../../../hooks/useConnectors";
import { useExtensions } from "../../../hooks/useExtensions";

interface Props {
  state: OnboardingState;
}

export default function ImportConfigStep({ state }: Props) {
  const { servers, loading: serversLoading } = useServers();
  const {
    connectors,
    loading: connectorsLoading,
  } = useConnectors();
  const { extensions, loading: extensionsLoading } = useExtensions();

  return (
    <StepContainer>
      <div>
        <Typography variant="h2">Connect Your AI Client</Typography>
        <Typography variant="muted" size="default" className="mt-1">
          Consentry detects and configures the integration surfaces it can see
          in Claude Desktop and Claude Code. This step shows what Consentry can
          actively review and what it can only surface for reference.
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
          badge=""
          description={
            <>
              Consentry will read your{" "}
              <Typography variant="code" className="bg-white">
                claude_desktop_config.json
              </Typography>{" "}
              and wrap detected local MCP servers automatically. No manual edits
              needed.
            </>
          }
        >
          <div className="pt-4">
            <Typography
              variant="small"
              uppercase
              className="mb-3 tracking-wider"
            >
              Detected Servers
            </Typography>
            <div className="pt-0 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 divide-y divide-neutral-100 dark:divide-neutral-800 overflow-hidden">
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
          </div>
        </SelectableCard>

        <SelectableCard
          type="checkbox"
          selected={state.clients.includes("claude-code")}
          onToggle={() => {}}
          readOnly
          icon={Terminal}
          title="Claude Code"
          badge=""
          description={
            <>
              Consentry uses the hook in{" "}
              <Typography variant="code" className="bg-white">
                ~/.claude/settings.json
              </Typography>{" "}
              to review supported remote connector calls before they execute.
            </>
          }
        >
          <div className="pt-4">
            <Typography
              variant="small"
              uppercase
              className="mb-3 tracking-wider"
            >
              Remote connectors
            </Typography>
            <Typography variant="muted" size="sm">
              When the Claude Code hook is active, Consentry can evaluate
              supported remote connector calls against your policy before they
              run.
            </Typography>
          </div>

          <div className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 divide-y divide-neutral-100 dark:divide-neutral-800 overflow-hidden">
            {connectorsLoading ? (
              <div className="px-4 py-3">
                <Typography variant="muted" size="sm">
                  Scanning…
                </Typography>
              </div>
            ) : connectors.length === 0 ? (
              <div className="px-4 py-3">
                <Typography variant="muted" size="sm">
                  No remote connectors surfaced yet. Once the Claude Code hook
                  is active, Consentry can review supported connector calls here
                  and in the dashboard.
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
                      {connector.tools.length}{" "}
                      {connector.tools.length === 1
                        ? "supported tool"
                        : "supported tools"}
                    </Typography>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3">
            <div className="pt-6">
              <Typography
                variant="small"
                uppercase
                className="mb-3 tracking-wider"
              >
                Installed extensions
              </Typography>
              <Typography variant="muted" size="sm">
                Consentry can surface Claude extensions it detects here for
                reference, but it does <span className="font-bold">not</span>{" "}
                currently intercept their tool calls.
              </Typography>
            </div>
            <div className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 divide-y divide-neutral-100 dark:divide-neutral-800 overflow-hidden">
              {extensionsLoading ? (
                <div className="px-4 py-3">
                  <Typography variant="muted" size="sm">
                    Scanning…
                  </Typography>
                </div>
              ) : extensions.length === 0 ? (
                <div className="px-4 py-3">
                  <Typography variant="muted" size="sm">
                    No extensions installed. Add them from Claude&apos;s
                    extension marketplace.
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
          </div>
        </SelectableCard>
      </div>
    </StepContainer>
  );
}
