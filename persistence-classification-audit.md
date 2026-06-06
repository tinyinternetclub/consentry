# Persistence Classification Audit

Generated during review of `preview_start` and adjacent `persistence_schedule`
entries.

## Rule Decision

`persistence_schedule` should mean durable or autonomous behavior that can keep
acting outside the current interactive workflow: cron jobs, launch agents,
webhook registrations, recurring pollers, scheduled messages, daemons, and
background jobs that continue doing work.

An interactive dev-session resource is not persistence merely because it can
remain alive for a while. Preview panes, simulator sessions, visible terminal
windows, browser previews, and GUI sessions should be classified by their
concrete side effect:

- `none/write` when they only create or update bounded in-app/session state.
- `shell_command/execute` when they spawn or control arbitrary local commands.
- `filesystem_path` or `network_target` only when the tool directly performs
  those actions.

## Why `preview_start` Was Flagged

The generated seed catalog contains:

```json
"preview_start": {
  "confidence": "high",
  "description": "Start a preview server and wait until it responds.",
  "riskSubtype": "execute",
  "riskType": "persistence_schedule"
}
```

From that description alone, a classifier cannot know whether this is a harmless
visible preview surface or a durable background service. The previous rule also
said that starting a long-running background process counts as persistence, so
the seed classification is understandable.

Runtime context changes the interpretation: in observed use this is Claude
Preview, a visible development preview surface used for interactive UI review.
That points toward `none/write`, but the current seed catalog is keyed only by
tool name, so a global tool-name-only correction would be broader than the
evidence.

## Persistence Entries Worth Reviewing

Clearly appropriate as persistence:

- Cron, launchd, scheduled task, recurring job, EventBridge, webhook
  registration, recurring poll, recurring notification, and autonomous workflow
  entries.
- Examples: `create_scheduled_task`, `create_cron_job`,
  `register_scheduled_function`, `slack_scheduled_message`,
  `write_launchd_agent`.

Borderline or context-dependent:

- `preview_start`, `preview_stop`: likely `none/write` for Claude Preview, but
  the seed description alone is ambiguous.
- `boot_sim`, `start_sim_log_cap`: simulator lifecycle/log capture may be
  bounded interactive session state, unless it installs ongoing capture.
- `create_session`, `terminal_create`, `tmux_new_session`, `create_window`:
  visible interactive session creation is not persistence by itself, but any
  arbitrary command launched inside it may be `shell_command/execute`.
- `launch_optuna_dashboard`, `start_gui`: likely interactive UI lifecycle unless
  the tool starts an unattended service.
- `container_start`, `server.start`: may be persistence if the process keeps
  serving independently; may be shell/process execution if it starts a local
  container/server; needs connector context.
- `daemon_status`: description says it starts a background context daemon, so
  name reads as status but behavior reads as persistence.

## Follow-Up Needed

The classifier prompt now contains the refined rule. To fix seed-catalog hits
like `preview_start`, Consentry needs one of these:

- Regenerate the seed catalog from a golden set that includes the refined rule
  and connector/runtime context.
- Add connector-aware catalog corrections, so `Claude Preview` +
  `preview_start` can be corrected without changing every tool named
  `preview_start`.
- Keep a small global override only when a tool name is unambiguous across
  connectors.
