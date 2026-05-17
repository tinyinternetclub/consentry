# Consentry

A local policy enforcement layer for Claude's MCP tool calls. Consentry sits between Claude and your MCP servers, intercepting tool calls and enforcing configurable safety policies before they reach their destination.

## What It Does

When Claude uses tools through MCP servers (file access, network requests, shell commands, etc.), Consentry:

- **Intercepts** every tool call before it reaches the server
- **Classifies** the risk level based on the tool, arguments, and context
- **Enforces** your configured policy (block, require approval, or allow)
- **Logs** all activity so you can review what happened

It works with both **Claude Desktop** (as a stdio proxy that wraps your MCP servers) and **Claude Code** (as a PreToolUse hook for remote connectors).

## Requirements

- Node.js 20+
- Claude Desktop and/or Claude Code
- macOS or Linux (Windows support is partial)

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

Verify:
```bash
consentry --help
```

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

This starts the API on `http://localhost:9100` and watches for any new MCP servers added to your config (auto-wrapping them).

3. **Open the dashboard** at [http://localhost:9100](http://localhost:9100) (requires the dashboard dev server — see [Dashboard](#dashboard) below).

### Claude Code

For remote connectors in Claude Code, Consentry uses a PreToolUse hook:

1. Start the API server:
```bash
consentry serve
```

2. Install the hook (from the dashboard settings, or manually add to `~/.claude/settings.json`):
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

The hook only processes UUID-based remote connectors. Local MCP servers in Claude Code (e.g., `mcp__filesystem__read_file`) are ignored since they should be handled via the stdio proxy path instead.

## How It Works

### Policy Engine

Consentry evaluates each tool call against your configured policy. The default policy:

- Blocks hidden/dotfile filesystem access
- Requires consent for file writes and deletes
- Requires consent for shell command execution
- Blocks dangerous operations (npm publish, cloud CLI destructive commands)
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

### Consent Flow

When a tool call requires approval:

1. Consentry pauses the tool call and creates a pending consent record
2. Claude tells the user that approval is needed
3. The user reviews and approves/denies via the dashboard or CLI:

```bash
# List pending approvals
consentry pending

# Approve (once or for the session)
consentry approve <id>
consentry approve <id> --scope session

# Deny
consentry deny <id>
```

### Risk Classification

Each tool call is classified using a layered system:

1. **Catalog** — hardcoded classifications for 100+ known tools across popular connectors (Gmail, Slack, Notion, Figma, Canva, etc.)
2. **AI classification** — for unknown tools, an optional local LLM (Ollama) or OpenAI-compatible API classifies the risk from the tool name, description, and parameters
3. **Heuristic fallback** — keyword-based classification when AI is unavailable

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

## Dashboard

The dashboard is a Vite + React app in the `dashboard/` directory. It provides a visual interface for reviewing activity, managing policy, and approving/denying tool calls.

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
- **Servers** — local servers, remote connectors, installed extensions with protection status
- **Policy** — visual policy editor with presets (strict, balanced, permissive)

## Auto-Start (macOS)

To run Consentry automatically at login:

```bash
consentry install
```

This creates a LaunchAgent that starts `consentry serve` at login. To remove:

```bash
consentry uninstall
```

## Configuration

Consentry stores its configuration at `~/.consentry/config.json`. Key settings:

- **Intent analysis** — configure an AI provider for risk classification of unknown tools:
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

## Data Storage

All data is stored locally in a SQLite database at `~/.consentry/consentry.db`. Nothing is sent to external servers. The database contains:

- Decision events (tool call history)
- Consent records (approval/denial decisions)
- Session metadata
- Tool annotations and risk classifications
- Cached AI classifications for unknown tools

## Architecture

```
Claude Desktop / Claude Code
        │
        ▼
┌─────────────────┐
│  Consentry      │
│  ┌───────────┐  │      ┌──────────────┐
│  │ Proxy     │──┼─────▶│ MCP Server   │
│  └───────────┘  │      └──────────────┘
│  ┌───────────┐  │
│  │ Policy    │  │
│  │ Engine    │  │
│  └───────────┘  │
│  ┌───────────┐  │
│  │ SQLite DB │  │
│  └───────────┘  │
│  ┌───────────┐  │
│  │ REST API  │──┼─────▶ Dashboard (localhost:9100)
│  └───────────┘  │
└─────────────────┘
```

**Two integration paths:**

- **Stdio proxy** (Claude Desktop): `consentry wrap -- <cmd>` intercepts MCP JSON-RPC messages on stdin/stdout
- **PreToolUse hook** (Claude Code): `consentry hook` evaluates remote connector tool calls before execution

## Development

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

## License

MIT
