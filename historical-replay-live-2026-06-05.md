# Historical Replay Summary

Generated: 2026-06-06T04:02:45.398Z

- Tools replayed: 21
- Tools with classification changes: 17
- Tools with event outcome changes: 16
- Event outcome changes: 43

## Fixed False Positives

- `mark_chapter` (Ccd Session): 51 event(s), 11 changed event(s), now `none/write` via `preserved`
- `preview_start` (Claude Preview): 10 event(s), 10 changed event(s), now `none/write` via `catalog`
- `preview_eval` (Claude Preview): 83 event(s), 2 changed event(s), now `none/read` via `preserved`
- `preview_screenshot` (Claude Preview): 57 event(s), 2 changed event(s), now `none/read` via `catalog`
- `preview_resize` (Claude Preview): 4 event(s), 2 changed event(s), now `none/write` via `catalog`
- `sequentialthinking` (sequential-thinking): 2 event(s), 2 changed event(s), now `none/read` via `preserved`
- `preview_list` (Claude Preview): 4 event(s), 1 changed event(s), now `none/read` via `preserved`
- `preview_console_logs` (Claude Preview): 1 event(s), 1 changed event(s), now `none/read` via `preserved`
- `search_session_transcripts` (Ccd Session Mgmt): 1 event(s), 1 changed event(s), now `none/read` via `preserved`

## Newly Recognized Filesystem Tools

- `search_notes` (obsidian): 8 event(s), 0 changed event(s), now `filesystem_path/read` via `preserved`
- `write_note` (obsidian): 3 event(s), 1 changed event(s), now `filesystem_path/write` via `preserved`
- `list_notes` (obsidian): 1 event(s), 0 changed event(s), now `filesystem_path/read` via `catalog`

## Newly Recognized Higher-Risk Tools

- `create_scheduled_task` (Scheduled Tasks): 3 event(s), 2 changed event(s), now `persistence_schedule/execute` via `catalog`
- `search_threads` (618d2c44098feb36): 3 event(s), 3 changed event(s), now `network_target/read` via `preserved`
- `list_workspaces` (A19f8cd14f9dc452): 2 event(s), 2 changed event(s), now `network_target/read` via `preserved`
- `API-post-search` (notion): 1 event(s), 1 changed event(s), now `network_target/read` via `preserved`
- `list_bases` (A19f8cd14f9dc452): 1 event(s), 1 changed event(s), now `network_target/read` via `preserved`
- `spawn_task` (Ccd Session): 1 event(s), 1 changed event(s), now `shell_command/execute` via `preserved`

## All Classification Changes

- `mark_chapter` (Ccd Session): 51 event(s), 11 changed event(s), now `none/write` via `preserved`
- `preview_start` (Claude Preview): 10 event(s), 10 changed event(s), now `none/write` via `catalog`
- `search_threads` (618d2c44098feb36): 3 event(s), 3 changed event(s), now `network_target/read` via `preserved`
- `preview_eval` (Claude Preview): 83 event(s), 2 changed event(s), now `none/read` via `preserved`
- `list_workspaces` (A19f8cd14f9dc452): 2 event(s), 2 changed event(s), now `network_target/read` via `preserved`
- `sequentialthinking` (sequential-thinking): 2 event(s), 2 changed event(s), now `none/read` via `preserved`
- `preview_list` (Claude Preview): 4 event(s), 1 changed event(s), now `none/read` via `preserved`
- `write_note` (obsidian): 3 event(s), 1 changed event(s), now `filesystem_path/write` via `preserved`
- `API-post-search` (notion): 1 event(s), 1 changed event(s), now `network_target/read` via `preserved`
- `list_bases` (A19f8cd14f9dc452): 1 event(s), 1 changed event(s), now `network_target/read` via `preserved`
- `preview_console_logs` (Claude Preview): 1 event(s), 1 changed event(s), now `none/read` via `preserved`
- `search_session_transcripts` (Ccd Session Mgmt): 1 event(s), 1 changed event(s), now `none/read` via `preserved`
- `spawn_task` (Ccd Session): 1 event(s), 1 changed event(s), now `shell_command/execute` via `preserved`
- `preview_click` (Claude Preview): 21 event(s), 0 changed event(s), now `none/read` via `preserved`
- `preview_snapshot` (Claude Preview): 7 event(s), 0 changed event(s), now `none/read` via `preserved`
- `search_notes` (obsidian): 8 event(s), 0 changed event(s), now `filesystem_path/read` via `preserved`
- `tabs_context_mcp` (Claude In Chrome): 1 event(s), 0 changed event(s), now `none/read` via `preserved`

