# Consentry

You've given Claude access to your files, your calendar, your inbox. It's powerful. But do you know exactly what it's doing — and when?

Consentry sits between Claude and the tools it uses, making every action visible, reviewable, and controllable. Nothing runs without your policy allowing it. Everything is logged locally. You stay in control.

---

## What It Does

When Claude uses tools through MCP servers (file access, network requests, shell commands, calendar reads, email sends, and more), Consentry:

- **Intercepts** every tool call before it reaches the server
- **Classifies** the risk level based on the tool, its arguments, and context
- **Enforces** your configured policy (block outright, require your approval, or allow)
- **Logs** all activity so you can review exactly what happened and when

**Your data never leaves your device.** Consentry is entirely local — no accounts, no cloud sync, no telemetry.

It works with both **Claude Desktop** (as a proxy that wraps your MCP servers) and **Claude Code** (as a hook that fires before remote connector tool calls).

---

## How It Works

### Consent Flow

Claude is in the middle of a task. It wants to delete a file. Consentry pauses the action and tells Claude to wait. Claude lets you know approval is needed. You check the dashboard or run `consentry pending` in your terminal, review what Claude is trying to do, and approve or deny. Claude picks up right where it left off.

Here's what that flow looks like step by step:

1. Consentry intercepts the tool call and creates a pending consent record
2. Claude tells you that approval is needed before it can continue
3. You review the request via the dashboard or CLI:

```bash
# List pending approvals
consentry pending

# Approve once, or for the rest of the session
consentry approve <id>
consentry approve <id> --scope session

# Deny
consentry deny <id>
```

4. Claude resumes as soon as you decide

### Policy Engine

Consentry evaluates each tool call against your configured policy. The default policy:

- Blocks access to hidden files and dotfile directories
- Requires your approval for file writes and deletes
- Requires your approval for shell command execution
- Blocks dangerous operations (publishing packages, destructive cloud CLI commands)
- Allows read-only operations without interruption

Customize via the dashboard (Policy tab) or CLI:

```bash
# View active policy
consentry policy

# Set a field
consentry policy set filesystem.mode project_only
consentry policy set shell.enabled false

# Manage array fields
consentry policy add network.allowed_domains api.example.com
consentry policy remove filesystem.restricted_paths /tmp

# Reset to defaults
consentry policy reset
```

**Configurable policy keys:**

| Key | Type | Values |
|-----|------|--------|
| `filesystem.mode` | string | `project_only`, `unrestricted` |
| `filesystem.block_hidden` | boolean | `true`, `false` |
| `network.enabled` | boolean | `true`, `false` |
| `shell.enabled` | boolean | `true`, `false` |
| `dangerous_operations.block_publish` | boolean | `true`, `false` |
| `dangerous_operations.block_cloud_cli` | boolean | `true`, `false` |
| `persistence.block_cron` | boolean | `true`, `false` |
| `persistence.block_launch_agents` | boolean | `true`, `false` |
| `unknown_args.behavior` | string | `block`, `flag`, `allow` |
| `failure_behavior` | string | `fail_closed`, `fail_open` |
| `network.allowed_domains` | array | domain strings |
| `filesystem.restricted_paths` | array | path strings |
| `shell.blocked_commands` | array | command strings |

### Risk Classification

Consentry uses a layered approach to understand what a tool call is actually doing:

- **Catalog (checked first):** Consentry has pre-verified classifications for 100+ tools across popular connectors (Gmail, Slack, Notion, Figma, Canva, GitHub, and more). If the tool is known, classification is instant and accurate.
- **AI classification:** For tools Consentry hasn't seen before, it can consult a local LLM. Ollama is recommended — it runs entirely on your machine, so nothing about your tool calls is sent anywhere. Any OpenAI-compatible API also works if you prefer. Classification only happens once per tool; results are cached permanently.
- **Heuristic fallback:** If AI isn't configured, Consentry falls back to keyword matching. A tool named `delete_file` gets flagged higher than `read_file`. Not as nuanced as AI, but zero configuration required and always available.

---

## Requirements

- Node.js 20+
- Claude Desktop and/or Claude Code
- macOS or Linux (Windows support is partial)

---

## Install

```bash
# Clone and build
git clone https://github.com/ucheoh/consentry.git
cd consentry
npm install
npm run build

# Link globally so the `consentry` command is available
npm link
```

Verify the install:
```bash
consentry --help
```

---

## Quick Start

### Claude Desktop

1. **Wrap your existing MCP servers:**

```bash
consentry init
```

This modifies your Claude Desktop config to route all MCP server traffic through Consentry's proxy. You'll be prompted to restart Claude Desktop.

2. **Start the dashboard and daemon:**

```bash
consentry serve
```

This starts the API on `http://localhost:9100` and watches for any new MCP servers added to your config, auto-wrapping them as you add them.

3. **Open the dashboard** at [http://localhost:5173](http://localhost:5173) (after starting the dashboard dev server — see [Dashboard](#dashboard) below).

### Claude Code

Claude Code has two types of integrations: local MCP servers (which you've configured yourself and run on your machine) and remote connectors (cloud services like Gmail or Slack). Consentry's hook focuses on remote connectors. If you're also running local MCP servers through Claude Code, set those up via the stdio proxy path described in the Claude Desktop section above.

1. Start the API server:
```bash
consentry serve
```

2. Install the hook. The easiest way is through the dashboard: open it, go to the **Settings** tab, and click **Install Hook**. Consentry writes the configuration to `~/.claude/settings.json` automatically. Or add it manually:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "^(mcp__.+__.+|[A-Za-z][A-Za-z0-9_ -]*:[A-Za-z0-9_.-]+|[A-Za-z][A-Za-z0-9_ -]*)$",
        "hooks": [{ "type": "command", "command": "consentry hook", "timeout": 10 }]
      }
    ]
  }
}
```

---

## Dashboard

The dashboard is a fast, local, no-account-required interface for everything Consentry tracks. The first time you open it, a short onboarding flow walks you through what Consentry detected and helps you get set up in under a minute. After that, you have four tabs: Overview, Activity, Servers, and Policy.

### Running the Dashboard

```bash
# Terminal 1: Start the API
consentry serve

# Terminal 2: Start the dashboard dev server
cd dashboard
npm install
npm run dev
```

The dashboard runs on `http://localhost:5173` and proxies API requests to the Consentry API on port 9100.

### Dashboard Tabs

- **Overview** — pending approvals, today's stats, recent activity
- **Activity** — full event history with filtering, sorting, and daily charts
- **Servers** — local servers, remote connectors, and installed extensions with protection status
- **Policy** — visual policy editor with presets (strict, balanced, permissive)

---

## CLI Reference

| Command | Description |
|---------|-------------|
| `consentry init` | Wrap all existing MCP servers in Claude Desktop |
| `consentry list [-v] [--tools <name>]` | List configured servers (verbose: tools + risk) |
| `consentry serve` | Start dashboard API + config watcher daemon |
| `consentry daemon` | Watch config and auto-wrap new servers |
| `consentry pending` | List pending consent requests |
| `consentry activity [--since 24h]` | Show recent tool call activity |
| `consentry approve <id> [--scope once\|session]` | Approve a pending request |
| `consentry deny <id>` | Deny a pending request |
| `consentry policy` | Show/manage the active policy |
| `consentry budget` | View/extend session budget |
| `consentry install` | Enable auto-start at login (macOS) |
| `consentry uninstall` | Disable auto-start at login |
| `consentry wrap -- <cmd> [args]` | Start proxy for a single server |
| `consentry hook` | PreToolUse hook handler (called by Claude Code) |
| `consentry repair` | Reconcile server IDs in the database |

### Activity

View recent tool call decisions:

```bash
consentry activity                           # Last 24 hours
consentry activity --since 48h              # Custom time window
consentry activity --agent main             # Filter by agent
consentry activity --resolution block       # Filter by outcome
consentry activity --json                   # Machine-readable output
```

- `--since` accepts `Nh` (hours) or `Nd` (days) — for example, `1h`, `24h`, `7d`
- `--resolution` accepts: `allow`, `block`, or `pending`

**Resolution glossary:**
- `allow` — the action was permitted (once or for the session)
- `block` — the policy blocked it outright, with no approval path
- `pending` — it's waiting for your decision

---

## Configuration

Consentry stores its configuration at `~/.consentry/config.json`. Key settings:

- **Intent analysis** — configure an AI provider for risk classification of unknown tools. Using Ollama keeps all classification on your machine:
  ```json
  {
    "intentAnalysis": {
      "provider": "ollama",
      "baseUrl": "http://localhost:11434/v1",
      "model": "qwen2.5:7b"
    }
  }
  ```

- **Session budget** — limit total tool calls per proxy session:
  ```json
  {
    "hooks": {
      "sessionBudget": { "maxCalls": 100 }
    }
  }
  ```

---

## Auto-Start (macOS)

Consentry needs to be running to enforce your policy. Rather than starting it manually each session, you can configure it to launch automatically at login:

```bash
consentry install
```

This creates a LaunchAgent that starts `consentry serve` at login. To remove auto-start:

```bash
consentry uninstall
```

---

## Data Storage

Consentry does **not** store the content of your conversations with Claude. It records metadata about tool calls — specifically:

- Decision events (tool call history)
- Consent records (approval/denial decisions)
- Session metadata
- Tool annotations and risk classifications
- Cached AI classifications for unknown tools

Your chat history, message content, and any data Claude read or wrote stays entirely outside Consentry's database.

All of this is stored locally in a SQLite database at `~/.consentry/consentry.db`. Nothing is sent to external servers.

---

## Architecture

```
Claude Desktop / Claude Code
        │
        │  tool call
        ▼
  ┌─────────────────────┐
  │      Consentry       │──── policy check ────▶  allow / require approval / block
  │  (proxy or hook)    │
  └─────────────────────┘
        │
        │  if allowed
        ▼
  ┌─────────────────────┐
  │     MCP Server       │  (filesystem, Slack, Gmail, Notion, etc.)
  └─────────────────────┘
```

**Two integration paths:**

- **Claude Desktop:** Consentry wraps each MCP server process. Every tool call passes through Consentry's proxy before reaching the server.
- **Claude Code:** Consentry registers as a hook that fires before any remote connector tool call. If the tool passes policy, Claude proceeds. If not, it's blocked or held for approval.

---

## Development

Consentry is open source. Contributions are welcome — whether that's adding support for a new connector catalog, improving the risk classification logic, fixing a dashboard bug, or expanding test coverage. See the source layout below to orient yourself.

```bash
# Build
npm run build

# Type check
npm run typecheck

# Run tests
npm test

# Dev mode (API + dashboard hot reload)
npm run dev              # API with tsx
cd dashboard && npm run dev   # Dashboard with Vite
```

**Source layout:**

- `src/proxy/` — the MCP stdio proxy
- `src/policy/` — policy evaluation engine
- `src/catalog/` — hardcoded tool risk catalog
- `src/intent/` — AI and heuristic risk classification
- `src/cli/` — all CLI commands
- `src/api/` — REST API powering the dashboard
- `dashboard/` — React frontend

---

## License

MIT
