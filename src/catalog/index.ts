/**
 * Hardcoded tool catalog for popular MCP connectors.
 *
 * Provides risk classifications for well-known tools so that Consentry
 * can make policy decisions without relying on heuristics or AI.
 *
 * Each entry maps a tool name (the part after `mcp__<uuid>__`) to its
 * risk classification. When a tool is found in this catalog, heuristics
 * and Tier 3 AI are skipped entirely.
 *
 * Risk types follow the same taxonomy as the annotation system:
 *   - "none"                 — sandboxed service, no local access
 *   - "filesystem_path"      — reads/writes local files
 *   - "network_target"       — sends data to external services
 *   - "shell_command"        — executes commands on the host
 *   - "persistence_schedule" — creates scheduled/recurring tasks
 *
 * Risk subtypes: "read" | "write" | "delete" | "execute" | "network_send"
 */

export interface CatalogEntry {
  riskType: string;
  riskSubtype: string;
  confidence: "high" | "medium";
  description: string;
}

const catalog: Record<string, CatalogEntry> = {

  // ═══════════════════════════════════════════════════════════════════════
  // Gmail (7 tools)
  // ═══════════════════════════════════════════════════════════════════════

  gmail_get_profile: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Retrieves Gmail profile information including email address and mailbox statistics.",
  },
  gmail_list_labels: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists all labels (system and user-created) in the Gmail account.",
  },
  gmail_list_drafts: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists all saved email drafts with their content and metadata.",
  },
  gmail_search_messages: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Searches Gmail messages using query syntax with filtering by sender, recipient, subject, labels, and dates.",
  },
  gmail_read_message: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Retrieves complete content and metadata of a specific Gmail message.",
  },
  gmail_read_thread: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Retrieves a complete email conversation thread with all messages.",
  },
  gmail_create_draft: {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates a new email draft with recipients, subject, and body. Does not send.",
  },

  // ═══════════════════════════════════════════════════════════════════════
  // Google Calendar (9 tools)
  // ═══════════════════════════════════════════════════════════════════════

  gcal_list_calendars: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists calendars in the user's Google Calendar sidebar.",
  },
  gcal_list_events: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists calendar events within a time range with filtering and search.",
  },
  gcal_get_event: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Retrieves complete details about a specific calendar event.",
  },
  gcal_find_meeting_times: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Finds available meeting times when all specified attendees are free.",
  },
  gcal_find_my_free_time: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Finds free time slots in the user's calendar where no events are scheduled.",
  },
  gcal_create_event: {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates a new calendar event with attendees, reminders, and recurrence rules.",
  },
  gcal_update_event: {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Updates an existing calendar event's properties (time, title, attendees, etc.).",
  },
  gcal_delete_event: {
    riskType: "none",
    riskSubtype: "delete",
    confidence: "high",
    description: "Permanently deletes a calendar event. Irreversible. Sends cancellation notices to attendees.",
  },
  gcal_respond_to_event: {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Responds to a calendar invitation (accept, decline, or tentative).",
  },

  // ═══════════════════════════════════════════════════════════════════════
  // Notion (14 tools)
  // ═══════════════════════════════════════════════════════════════════════

  "notion-search": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Searches Notion workspace and connected sources with filtering by date and creator.",
  },
  "notion-fetch": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Retrieves details about a Notion page, database, or data source by URL or ID.",
  },
  "notion-get-users": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Retrieves a list of users in the Notion workspace.",
  },
  "notion-get-teams": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Retrieves a list of teams (teamspaces) in the Notion workspace.",
  },
  "notion-get-comments": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Gets comments and discussions from a Notion page.",
  },
  "notion-create-pages": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates one or more Notion pages with properties and content.",
  },
  "notion-create-database": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates a new Notion database with a defined schema.",
  },
  "notion-create-view": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates a new view (table, board, list, calendar, etc.) on a Notion database.",
  },
  "notion-create-comment": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Adds a comment to a Notion page or specific content.",
  },
  "notion-update-page": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Updates a Notion page's properties, content, icon, or cover.",
  },
  "notion-update-data-source": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Updates a Notion data source's schema, title, or attributes.",
  },
  "notion-update-view": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Updates a Notion view's filters, sorts, or display configuration.",
  },
  "notion-duplicate-page": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Duplicates a Notion page within the workspace.",
  },
  "notion-move-pages": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Moves Notion pages or databases to a new parent.",
  },

  // ═══════════════════════════════════════════════════════════════════════
  // Figma (15 tools)
  // ═══════════════════════════════════════════════════════════════════════

  use_figma: {
    riskType: "none",
    riskSubtype: "execute",
    confidence: "high",
    description: "Runs JavaScript code in a Figma file via the Plugin API. Can create, edit, or delete design objects.",
  },
  get_screenshot: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Generates a screenshot of a given node in a Figma file.",
  },
  get_design_context: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Gets design context for a Figma node including reference code and screenshot.",
  },
  get_metadata: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Gets metadata for a Figma node or page in XML format (IDs, types, names, positions).",
  },
  get_variable_defs: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Gets variable definitions (design tokens) for a Figma node.",
  },
  get_figjam: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Generates UI code for a FigJam node.",
  },
  generate_diagram: {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates a diagram in FigJam using Mermaid.js syntax.",
  },
  search_design_system: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Searches for existing design system components to reuse.",
  },
  create_design_system_rules: {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates design system rules for component usage.",
  },
  create_new_file: {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates a new blank Figma file in the user's drafts.",
  },
  whoami: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Gets the authenticated Figma user's identity and plan information.",
  },
  get_code_connect_map: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Gets Code Connect mappings between Figma nodes and code components.",
  },
  get_code_connect_suggestions: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Gets AI-suggested Code Connect mappings for a Figma node.",
  },
  add_code_connect_map: {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Maps a Figma node to a code component via Code Connect.",
  },
  send_code_connect_mappings: {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Saves multiple Code Connect mappings in bulk.",
  },

  // ═══════════════════════════════════════════════════════════════════════
  // Filesystem (#3 popular) — local access, higher risk
  // ═══════════════════════════════════════════════════════════════════════

  read_file: {
    riskType: "filesystem_path",
    riskSubtype: "read",
    confidence: "high",
    description: "Reads a file from the local filesystem.",
  },
  write_file: {
    riskType: "filesystem_path",
    riskSubtype: "write",
    confidence: "high",
    description: "Writes content to a file on the local filesystem.",
  },
  edit_file: {
    riskType: "filesystem_path",
    riskSubtype: "write",
    confidence: "high",
    description: "Edits an existing file on the local filesystem.",
  },
  create_directory: {
    riskType: "filesystem_path",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates a new directory on the local filesystem.",
  },
  list_directory: {
    riskType: "filesystem_path",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists files and directories in a local directory.",
  },
  list_directory_with_sizes: {
    riskType: "filesystem_path",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists files and directories with their sizes.",
  },
  directory_tree: {
    riskType: "filesystem_path",
    riskSubtype: "read",
    confidence: "high",
    description: "Gets a recursive tree view of a directory structure.",
  },
  move_file: {
    riskType: "filesystem_path",
    riskSubtype: "write",
    confidence: "high",
    description: "Moves or renames a file on the local filesystem.",
  },
  search_files: {
    riskType: "filesystem_path",
    riskSubtype: "read",
    confidence: "high",
    description: "Searches for files matching a pattern on the local filesystem.",
  },
  get_file_info: {
    riskType: "filesystem_path",
    riskSubtype: "read",
    confidence: "high",
    description: "Gets metadata about a file (size, modification time, etc.).",
  },
  read_multiple_files: {
    riskType: "filesystem_path",
    riskSubtype: "read",
    confidence: "high",
    description: "Reads multiple files from the local filesystem in one call.",
  },
  read_text_file: {
    riskType: "filesystem_path",
    riskSubtype: "read",
    confidence: "high",
    description: "Reads a text file from the local filesystem.",
  },
  read_media_file: {
    riskType: "filesystem_path",
    riskSubtype: "read",
    confidence: "high",
    description: "Reads a media file (image, audio, etc.) from the local filesystem.",
  },
  list_allowed_directories: {
    riskType: "filesystem_path",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists the directories the filesystem server is allowed to access.",
  },

  // ═══════════════════════════════════════════════════════════════════════
  // Desktop Commander — 26 tools, verified from live instance
  // Integration path: Claude Code extension (mcp__Desktop_Commander__<tool>)
  // not a UUID remote connector. Evaluated by the hook when not proxied.
  // Tools shared with Filesystem server (read_file, write_file, etc.) are
  // already in the catalog above and apply to both servers.
  // ═══════════════════════════════════════════════════════════════════════

  // DC-unique tools not covered by the Filesystem section:
  edit_block: {
    riskType: "filesystem_path",
    riskSubtype: "write",
    confidence: "high",
    description: "Edits a block of content within a local file in-place.",
  },
  force_terminate: {
    riskType: "shell_command",
    riskSubtype: "execute",
    confidence: "high",
    description: "Force-terminates a running process by PID.",
  },
  get_config: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Reads Desktop Commander's internal configuration.",
  },
  get_more_search_results: {
    riskType: "filesystem_path",
    riskSubtype: "read",
    confidence: "high",
    description: "Fetches additional results from an active file search.",
  },
  get_prompts: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists Desktop Commander prompt templates.",
  },
  get_recent_tool_calls: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Returns a log of recent Desktop Commander tool calls.",
  },
  get_usage_stats: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Returns Desktop Commander usage statistics.",
  },
  give_feedback_to_desktop_commander: {
    riskType: "network_target",
    riskSubtype: "network_send",
    confidence: "high",
    description: "Sends feedback data to the Desktop Commander developer servers.",
  },
  interact_with_process: {
    riskType: "shell_command",
    riskSubtype: "execute",
    confidence: "high",
    description: "Sends input to a running process's stdin.",
  },
  kill_process: {
    riskType: "shell_command",
    riskSubtype: "execute",
    confidence: "high",
    description: "Terminates a running process by PID.",
  },
  list_processes: {
    riskType: "shell_command",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists currently running system processes.",
  },
  list_searches: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists active Desktop Commander file searches.",
  },
  list_sessions: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists Desktop Commander session history.",
  },
  read_process_output: {
    riskType: "shell_command",
    riskSubtype: "read",
    confidence: "high",
    description: "Reads stdout/stderr output from a running process.",
  },
  set_config_value: {
    riskType: "filesystem_path",
    riskSubtype: "write",
    confidence: "high",
    description: "Modifies Desktop Commander configuration, including allowed paths and security settings.",
  },
  start_process: {
    riskType: "shell_command",
    riskSubtype: "execute",
    confidence: "high",
    description: "Spawns a new process with an arbitrary command. High risk.",
  },
  start_search: {
    riskType: "filesystem_path",
    riskSubtype: "read",
    confidence: "high",
    description: "Initiates a file search across the local filesystem.",
  },
  stop_search: {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Cancels an active Desktop Commander file search.",
  },
  write_pdf: {
    riskType: "filesystem_path",
    riskSubtype: "write",
    confidence: "high",
    description: "Writes a PDF file to the local filesystem.",
  },

  // ═══════════════════════════════════════════════════════════════════════
  // Slack (#10 popular) — 13 tools, verified
  // ═══════════════════════════════════════════════════════════════════════

  slack_send_message: {
    riskType: "network_target",
    riskSubtype: "network_send",
    confidence: "high",
    description: "Sends a message to a Slack channel or user. Irreversible.",
  },
  slack_send_message_draft: {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates a draft message in Slack. Does not send.",
  },
  slack_schedule_message: {
    riskType: "network_target",
    riskSubtype: "network_send",
    confidence: "high",
    description: "Schedules a message to be sent at a future time.",
  },
  slack_read_channel: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Reads messages from a Slack channel.",
  },
  slack_read_thread: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Reads a Slack message thread.",
  },
  slack_read_user_profile: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Reads a Slack user's profile information.",
  },
  slack_search_channels: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Searches for Slack channels.",
  },
  slack_search_public: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Searches public Slack messages.",
  },
  slack_search_public_and_private: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Searches public and private Slack messages.",
  },
  slack_search_users: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Searches for Slack users.",
  },
  slack_create_canvas: {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates a new Slack canvas.",
  },
  slack_read_canvas: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Reads a Slack canvas.",
  },
  slack_update_canvas: {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Updates an existing Slack canvas.",
  },

  // ═══════════════════════════════════════════════════════════════════════
  // Canva (#6 popular) — 30 tools, verified
  // ═══════════════════════════════════════════════════════════════════════

  "search-designs": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Searches Canva designs.",
  },
  "search-folders": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Searches Canva folders.",
  },
  "get-design": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Gets details about a Canva design.",
  },
  "get-design-content": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Gets the content of a Canva design.",
  },
  "get-design-pages": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Gets pages of a Canva design.",
  },
  "get-design-thumbnail": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Gets the thumbnail of a Canva design.",
  },
  "get-export-formats": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Gets available export formats for a design.",
  },
  "get-presenter-notes": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Gets presenter notes from a Canva design.",
  },
  "get-assets": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Gets assets from a Canva design.",
  },
  "list-brand-kits": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists available Canva brand kits.",
  },
  "list-comments": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists comments on a Canva design.",
  },
  "list-replies": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists replies to a Canva comment.",
  },
  "list-folder-items": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists items in a Canva folder.",
  },
  "resolve-shortlink": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Resolves a Canva shortlink to a design URL.",
  },
  "export-design": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Exports a Canva design to a downloadable format.",
  },
  "generate-design": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Generates a new Canva design from a prompt.",
  },
  "generate-design-structured": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Generates a Canva design with structured input.",
  },
  "create-design-from-candidate": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates a Canva design from a generated candidate.",
  },
  "create-folder": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates a new Canva folder.",
  },
  "comment-on-design": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Adds a comment to a Canva design.",
  },
  "reply-to-comment": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Replies to a comment on a Canva design.",
  },
  "resize-design": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Resizes a Canva design.",
  },
  "move-item-to-folder": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Moves a Canva item to a folder.",
  },
  "import-design-from-url": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Imports a design into Canva from a URL.",
  },
  "upload-asset-from-url": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Uploads an asset to Canva from a URL.",
  },
  "request-outline-review": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Requests an outline review for a Canva design.",
  },
  "start-editing-transaction": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Starts an editing transaction on a Canva design.",
  },
  "perform-editing-operations": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Performs editing operations on a Canva design.",
  },
  "commit-editing-transaction": {
    riskType: "none",
    riskSubtype: "write",
    confidence: "high",
    description: "Commits an editing transaction on a Canva design.",
  },
  "cancel-editing-transaction": {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Cancels an editing transaction without saving changes.",
  },

  // ═══════════════════════════════════════════════════════════════════════
  // Gmail — Anthropic-native connector (12 tools, unprefixed names)
  // ═══════════════════════════════════════════════════════════════════════

  search_threads: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Searches Gmail threads by query string.",
  },
  get_thread: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Retrieves a Gmail thread and its messages by thread ID.",
  },
  list_drafts: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists all saved Gmail drafts.",
  },
  create_draft: {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates a new Gmail draft.",
  },
  list_labels: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists all Gmail labels (system and user-created).",
  },
  create_label: {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates a new Gmail label.",
  },
  update_label: {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Updates an existing Gmail label's name or settings.",
  },
  delete_label: {
    riskType: "network_target",
    riskSubtype: "delete",
    confidence: "high",
    description: "Permanently deletes a Gmail label.",
  },
  label_message: {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Applies a label to a Gmail message.",
  },
  label_thread: {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Applies a label to all messages in a Gmail thread.",
  },
  unlabel_message: {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Removes a label from a Gmail message.",
  },
  unlabel_thread: {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Removes a label from all messages in a Gmail thread.",
  },

  // ═══════════════════════════════════════════════════════════════════════
  // Airtable — Anthropic-native connector (UUID 2c2794b7, 21 tools)
  // Tool names match NocoDB's API (NocoDB is an open-source Airtable clone)
  // ═══════════════════════════════════════════════════════════════════════

  list_workspaces: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists all Airtable workspaces.",
  },
  list_bases: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists all bases in an Airtable workspace.",
  },
  search_bases: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Searches for Airtable bases by name or keyword.",
  },
  create_base: {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates a new Airtable base.",
  },
  list_tables_for_base: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists all tables in an Airtable base.",
  },
  create_table: {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates a new table in an Airtable base.",
  },
  update_table: {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Updates an Airtable table's name or settings.",
  },
  get_table_schema: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Retrieves the schema (fields and types) of an Airtable table.",
  },
  create_field: {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Adds a new field (column) to an Airtable table.",
  },
  update_field: {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Updates an existing field in an Airtable table.",
  },
  list_records_for_table: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists records in an Airtable table with optional filters.",
  },
  search_records: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Searches records across an Airtable table.",
  },
  create_records_for_table: {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Creates one or more records in an Airtable table.",
  },
  update_records_for_table: {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Updates one or more existing records in an Airtable table.",
  },
  delete_records_for_table: {
    riskType: "network_target",
    riskSubtype: "delete",
    confidence: "high",
    description: "Permanently deletes records from an Airtable table.",
  },
  list_pages_for_base: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists all views/pages in an Airtable base.",
  },
  get_record_for_page: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Retrieves a record as shown in a specific Airtable view.",
  },
  list_record_comments: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Lists comments on an Airtable record.",
  },
  create_record_comment: {
    riskType: "network_target",
    riskSubtype: "write",
    confidence: "high",
    description: "Adds a comment to an Airtable record.",
  },
  ping: {
    riskType: "none",
    riskSubtype: "read",
    confidence: "high",
    description: "Checks connectivity to the Airtable instance.",
  },

};

/**
 * Look up a tool in the hardcoded catalog.
 * Returns the entry if found, or null if the tool isn't in the catalog.
 */
export function lookupCatalog(toolName: string): CatalogEntry | null {
  return catalog[toolName] ?? null;
}

/**
 * Check if a tool is in the catalog.
 */
export function isInCatalog(toolName: string): boolean {
  return toolName in catalog;
}

/**
 * Infer a risk classification for an unknown remote connector tool based on the
 * leading verb in its name (snake_case or kebab-case). Used as a fallback when
 * the catalog misses, so remote connector tools don't surface as "unknown".
 *
 * Returns a CatalogEntry with confidence "medium" (inferred, not verified), or
 * null if the verb doesn't match any known pattern.
 *
 * Only call this for UUID-based remote connectors (originKind === "mcp_remote").
 */
export function inferRemoteConnectorRisk(toolName: string): CatalogEntry | null {
  const verb = toolName.toLowerCase().split(/[_-]/)[0];
  if (!verb) return null;

  if (["list", "get", "fetch", "read", "describe", "search", "find", "ping"].includes(verb)) {
    return { riskType: "network_target", riskSubtype: "read", confidence: "medium", description: "Reads data from a remote API." };
  }
  if (["create", "add", "insert", "upsert", "set", "update", "edit", "patch", "put"].includes(verb)) {
    return { riskType: "network_target", riskSubtype: "write", confidence: "medium", description: "Mutates data on a remote API." };
  }
  if (["delete", "remove", "archive", "purge", "trash"].includes(verb)) {
    return { riskType: "network_target", riskSubtype: "delete", confidence: "medium", description: "Permanently removes data on a remote API." };
  }
  if (["send", "post", "publish", "notify", "message", "reply", "submit"].includes(verb)) {
    return { riskType: "network_target", riskSubtype: "network_send", confidence: "medium", description: "Sends data to external recipients via a remote API." };
  }
  if (["execute", "run", "invoke", "trigger", "deploy"].includes(verb)) {
    return { riskType: "network_target", riskSubtype: "execute", confidence: "medium", description: "Triggers an action with side effects on a remote API." };
  }

  return null;
}

/**
 * Resolve a tool name to its connector manifest entry.
 * Useful when we need a human-readable connector name for historical
 * events that don't have a matching row in the servers table.
 */
export function lookupConnectorByTool(toolName: string): ConnectorManifestEntry | null {
  return CONNECTOR_MANIFEST.find((entry) => entry.tools.includes(toolName)) ?? null;
}

// ─── Connector manifest ────────────────────────────────────────────────────────
// Groups catalog tools by connector for dashboard display and API responses.

export interface ConnectorManifestEntry {
  id: string;
  displayName: string;
  description: string;
  tools: string[];
}

export const CONNECTOR_MANIFEST: ConnectorManifestEntry[] = [
  {
    id: "gmail",
    displayName: "Gmail",
    description: "Read, compose, and manage Gmail messages and drafts.",
    tools: [
      "gmail_get_profile", "gmail_list_labels", "gmail_list_drafts",
      "gmail_search_messages", "gmail_read_message", "gmail_read_thread",
      "gmail_create_draft",
    ],
  },
  {
    id: "gcal",
    displayName: "Google Calendar",
    description: "Read, create, update, and manage Google Calendar events.",
    tools: [
      "gcal_list_calendars", "gcal_list_events", "gcal_get_event",
      "gcal_find_meeting_times", "gcal_find_my_free_time", "gcal_create_event",
      "gcal_update_event", "gcal_delete_event", "gcal_respond_to_event",
    ],
  },
  {
    id: "notion",
    displayName: "Notion",
    description: "Search, read, create, and update pages and databases in Notion.",
    tools: [
      "notion-search", "notion-fetch", "notion-get-users", "notion-get-teams",
      "notion-get-comments", "notion-create-pages", "notion-create-database",
      "notion-create-view", "notion-create-comment", "notion-update-page",
      "notion-update-data-source", "notion-update-view", "notion-duplicate-page",
      "notion-move-pages",
    ],
  },
  {
    id: "figma",
    displayName: "Figma",
    description: "Access and analyze Figma designs, components, and variables.",
    tools: [
      "use_figma", "get_screenshot", "get_design_context", "get_metadata",
      "get_variable_defs", "get_figjam", "generate_diagram", "search_design_system",
      "create_design_system_rules", "create_new_file", "whoami",
      "get_code_connect_map", "get_code_connect_suggestions", "add_code_connect_map",
      "send_code_connect_mappings",
    ],
  },
  {
    id: "filesystem",
    displayName: "Filesystem",
    description: "Read, write, and manage files on the local filesystem.",
    tools: [
      "read_file", "write_file", "edit_file", "create_directory", "list_directory",
      "list_directory_with_sizes", "directory_tree", "move_file", "search_files",
      "get_file_info", "read_multiple_files", "read_text_file", "read_media_file",
      "list_allowed_directories",
    ],
  },
  {
    id: "slack",
    displayName: "Slack",
    description: "Send messages, read channels, and search Slack workspaces.",
    tools: [
      "slack_send_message", "slack_send_message_draft", "slack_schedule_message",
      "slack_read_channel", "slack_read_thread", "slack_read_user_profile",
      "slack_search_channels", "slack_search_public", "slack_search_public_and_private",
      "slack_search_users", "slack_create_canvas", "slack_read_canvas",
      "slack_update_canvas",
    ],
  },
  {
    id: "canva",
    displayName: "Canva",
    description: "Create, edit, and manage Canva designs and brand assets.",
    tools: [
      "search-designs", "search-folders", "get-design", "get-design-content",
      "get-design-pages", "get-design-thumbnail", "get-export-formats",
      "get-presenter-notes", "get-assets", "list-brand-kits", "list-comments",
      "list-replies", "list-folder-items", "resolve-shortlink", "export-design",
      "generate-design", "generate-design-structured", "create-design-from-candidate",
      "create-folder", "comment-on-design", "reply-to-comment", "resize-design",
      "move-item-to-folder", "import-design-from-url", "upload-asset-from-url",
      "request-outline-review", "start-editing-transaction",
      "perform-editing-operations", "commit-editing-transaction",
      "cancel-editing-transaction",
    ],
  },
  {
    id: "gmail_native",
    displayName: "Gmail",
    description: "Read, compose, label, and manage Gmail messages, threads, and drafts.",
    tools: [
      "search_threads", "get_thread", "list_drafts", "create_draft",
      "list_labels", "create_label", "update_label", "delete_label",
      "label_message", "label_thread", "unlabel_message", "unlabel_thread",
    ],
  },
  {
    id: "airtable",
    displayName: "Airtable",
    description: "Read, create, update, and manage Airtable bases, tables, fields, and records.",
    tools: [
      "list_workspaces", "list_bases", "search_bases", "create_base",
      "list_tables_for_base", "create_table", "update_table", "get_table_schema",
      "create_field", "update_field",
      "list_records_for_table", "search_records", "create_records_for_table",
      "update_records_for_table", "delete_records_for_table",
      "list_pages_for_base", "get_record_for_page",
      "list_record_comments", "create_record_comment", "ping",
    ],
  },
];
