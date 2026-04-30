import { Monitor, Terminal, Server } from "lucide-react";
import type { OnboardingState } from "../OnboardingWizard";
import StepContainer from "../../../components/ui/StepContainer";
import CopyButton from "../../../components/ui/CopyButton";
import SelectableCard from "../../../components/ui/SelectableCard";

interface Props {
  state: OnboardingState;
  setState: React.Dispatch<React.SetStateAction<OnboardingState>>;
}

const HOOK_SNIPPET = `{
  "hooks": {
    "PreToolUse": [{ "command": "consentry hook" }]
  }
}`;

const DETECTED_SERVERS: { name: string; url: string }[] = [];

type ClientId = "claude-desktop" | "claude-code";

export default function ImportConfigStep({ state, setState }: Props) {
  const toggleClient = (id: ClientId) => {
    setState((prev) => ({
      ...prev,
      clients: prev.clients.includes(id)
        ? prev.clients.filter((c) => c !== id)
        : [...prev.clients, id],
    }));
  };

  const isSelected = (id: ClientId) => state.clients.includes(id);

  return (
    <StepContainer>
      <div>
        <h2 className="text-[15px] sm:text-lg font-normal text-neutral-900 dark:text-neutral-100 break-all ">
          Connect Your AI Client
        </h2>
        <p className="text-[13px] min-[400px]:text-sm text-neutral-500 dark:text-neutral-400 font-normal  mt-1">
          Select the clients you use. You can connect both.
        </p>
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
              Consentry will auto-detect your{" "}
              <code className="text-[11px] bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-normal px-1 py-0.5 rounded font-mono">
                claude_desktop_config.json
              </code>{" "}
              and wrap your MCP servers automatically.
            </>
          }
        >
          <div className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 divide-y divide-neutral-100 dark:divide-neutral-800 overflow-hidden">
            <div className="px-4 py-2.5">
              <p className="text-xs font-mono font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
                Detected Servers
              </p>
            </div>
            {DETECTED_SERVERS.length === 0 ? (
              <div className="px-4 py-3">
                <p className="text-xs text-neutral-400 dark:text-neutral-500  font-normal ">
                  No servers found. Open Claude Desktop first, then come back.
                </p>
              </div>
            ) : (
              DETECTED_SERVERS.map((s) => (
                <div
                  key={s.name}
                  className="px-4 py-3 flex items-center gap-3"
                >
                  <Server
                    className="w-4 h-4 text-neutral-400 dark:text-neutral-500 flex-shrink-0"
                    strokeWidth={1.5}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                      {s.name}
                    </p>
                    <p className="text-xs text-neutral-400 dark:text-neutral-500 font-mono truncate">
                      {s.url}
                    </p>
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
          description="Add the Consentry hook to your Claude Code settings to monitor remote connectors."
        >
          <div className="space-y-2">
            <div className="rounded-lg bg-neutral-900 dark:bg-neutral-950 border border-neutral-800 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2 border-b border-neutral-800">
                <span className="text-[11px] text-neutral-500 font-mono">
                  settings.json
                </span>
                <CopyButton text={HOOK_SNIPPET} />
              </div>
              <pre className="px-4 py-3 text-xs text-neutral-300 font-mono leading-relaxed overflow-x-auto">
                {HOOK_SNIPPET}
              </pre>
            </div>
            <p className="text-xs text-neutral-400 dark:text-neutral-500">
              Paste this into{" "}
              <code className="text-[11px] bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 px-1 py-0.5 rounded font-mono">
                ~/.claude/settings.json
              </code>
            </p>
          </div>
        </SelectableCard>
      </div>
    </StepContainer>
  );
}
