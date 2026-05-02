import { Monitor, Terminal, Server } from "lucide-react";
import type { OnboardingState } from "../OnboardingWizard";
import StepContainer from "../../../components/ui/StepContainer";
import CopyButton from "../../../components/ui/CopyButton";
import SelectableCard from "../../../components/ui/SelectableCard";
import { Typography } from "../../../components/ui/Typography";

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
        <Typography variant="h2">Connect Your AI Client</Typography>
        <Typography variant="muted" size="default" className="mt-1">
          Select the clients you use. Consentry will set up each one automatically.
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
              <Typography variant="small" uppercase>Detected Servers</Typography>
            </div>
            {DETECTED_SERVERS.length === 0 ? (
              <div className="px-4 py-3">
                <Typography variant="muted" size="sm">No servers detected. Open Claude Desktop at least once, then return here.</Typography>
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
                    <Typography variant="body" weight="medium" as="p" className="text-sm">
                      {s.name}
                    </Typography>
                    <Typography variant="muted" size="sm" as="p" className="font-mono truncate">
                      {s.url}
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
          description="Paste this snippet into your Claude Code settings to intercept remote connector calls."
        >
          <div className="space-y-2">
            <div className="rounded-lg bg-neutral-900 dark:bg-neutral-950 border border-neutral-800 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2 border-b border-neutral-800">
                <Typography variant="small" className="font-mono">settings.json</Typography>
                <CopyButton text={HOOK_SNIPPET} />
              </div>
              <pre className="px-4 py-3 text-xs text-neutral-300 font-mono leading-relaxed overflow-x-auto">
                {HOOK_SNIPPET}
              </pre>
            </div>
            <Typography variant="muted" size="sm" as="p">
              Add to{" "}
              <Typography variant="code">~/.claude/settings.json</Typography>
              {" "}— merge with any existing hooks entries.
            </Typography>
          </div>
        </SelectableCard>
      </div>
    </StepContainer>
  );
}
