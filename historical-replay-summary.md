# Historical Replay Summary

Generated: 2026-06-06T02:26:06.223Z

- Tools replayed: 21
- Tools with classification changes: 0
- Tools with event outcome changes: 19
- Event outcome changes: 253

## Fixed False Positives

- `preview_eval` (Claude Preview): 83 event(s), 83 changed event(s), now `none/read` via `ai`
- `preview_screenshot` (Claude Preview): 57 event(s), 57 changed event(s), now `none/read` via `catalog`
- `mark_chapter` (Ccd Session): 51 event(s), 51 changed event(s), now `none/write` via `ai`
- `preview_click` (Claude Preview): 21 event(s), 21 changed event(s), now `none/read` via `ai`
- `preview_snapshot` (Claude Preview): 7 event(s), 7 changed event(s), now `none/read` via `ai`
- `preview_resize` (Claude Preview): 4 event(s), 4 changed event(s), now `none/write` via `catalog`
- `preview_list` (Claude Preview): 4 event(s), 4 changed event(s), now `none/read` via `ai`
- `sequentialthinking` (sequential-thinking): 2 event(s), 2 changed event(s), now `none/read` via `ai`
- `preview_console_logs` (Claude Preview): 1 event(s), 1 changed event(s), now `none/read` via `ai`
- `search_session_transcripts` (Ccd Session Mgmt): 1 event(s), 1 changed event(s), now `none/read` via `ai`
- `tabs_context_mcp` (Claude In Chrome): 1 event(s), 1 changed event(s), now `none/read` via `ai`

## Newly Recognized Filesystem Tools

- `search_notes` (obsidian): 8 event(s), 0 changed event(s), now `filesystem_path/read` via `ai`
- `write_note` (obsidian): 3 event(s), 1 changed event(s), now `filesystem_path/write` via `ai`
- `list_notes` (obsidian): 1 event(s), 0 changed event(s), now `filesystem_path/read` via `catalog`

## Newly Recognized Higher-Risk Tools

- `preview_start` (Claude Preview): 10 event(s), 10 changed event(s), now `persistence_schedule/execute` via `catalog`
- `create_scheduled_task` (Scheduled Tasks): 3 event(s), 2 changed event(s), now `persistence_schedule/execute` via `catalog`
- `search_threads` (618d2c44098feb36): 3 event(s), 3 changed event(s), now `network_target/read` via `ai`
- `list_workspaces` (A19f8cd14f9dc452): 2 event(s), 2 changed event(s), now `network_target/read` via `ai`
- `API-post-search` (notion): 1 event(s), 1 changed event(s), now `network_target/read` via `ai`
- `list_bases` (A19f8cd14f9dc452): 1 event(s), 1 changed event(s), now `network_target/read` via `ai`
- `spawn_task` (Ccd Session): 1 event(s), 1 changed event(s), now `shell_command/execute` via `ai`

## All Classification Changes

- None

