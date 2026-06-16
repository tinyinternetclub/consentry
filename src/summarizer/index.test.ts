/**
 * toolSummarizer.test.ts  — run with ts-node or paste into a REPL
 * Tests cover: all action families, namespace adapters, policy status,
 * edge cases (arrays, nested objects, missing args, long values, delete, etc.)
 */

import { summarizeToolEvent, ToolEvent, SummaryResult } from "./index";

// ---------------------------------------------------------------------------
// Test runner
// ---------------------------------------------------------------------------

let passed = 0;
let failed = 0;

function test(label: string, event: ToolEvent, expected: RegExp | string) {
  const result: SummaryResult = summarizeToolEvent(event);
  const match =
    typeof expected === "string"
      ? result.sentence === expected
      : expected.test(result.sentence);

  if (match) {
    console.log(`  \u2705  [${result.tier}] ${label}`);
    console.log(`       \u2192 ${result.sentence}`);
    passed++;
  } else {
    console.error(`  \u274C  ${label}`);
    console.error(`       expected: ${expected}`);
    console.error(`       got:      ${result.sentence}  (tier: ${result.tier})`);
    failed++;
  }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

console.log("\n=== Namespace adapters ===\n");

test("GitHub create_issue", {
  name: "github.create_issue",
  arguments: { owner: "acme", repo: "mobile-app", title: "Crash on launch" },
  policyStatus: "allowed",
}, /create a GitHub issue titled "Crash on launch" in acme\/mobile-app/);

test("GitHub create_issue — blocked", {
  name: "github.create_issue",
  arguments: { owner: "acme", repo: "mobile-app", title: "Crash on launch" },
  policyStatus: "blocked",
}, /was not permitted to create a GitHub issue/);

test("GitHub create_issue — pending", {
  name: "github.create_issue",
  arguments: { owner: "acme", repo: "mobile-app", title: "Crash on launch" },
  policyStatus: "pending",
}, /has requested to create a GitHub issue/);

test("GitHub get_file_contents", {
  name: "github.get_file_contents",
  arguments: { owner: "openai", repo: "openai-python", path: "README.md" },
  policyStatus: "allowed",
}, /view.* in openai\/openai-python/);

test("GitHub delete_repository — exact override", {
  name: "github.delete_repository",
  arguments: { owner: "acme", repo: "old-app" },
  policyStatus: "allowed",
}, /permanently delete the repository acme\/old-app/);

test("GitHub delete_repository — blocked exact override", {
  name: "github.delete_repository",
  arguments: { owner: "acme", repo: "old-app" },
  policyStatus: "blocked",
}, /was not permitted to permanently delete the repository acme\/old-app/);

test("Notion create_page — nested parent", {
  name: "notion.create_page",
  arguments: { title: "Q2 Plan", parent: { database_id: "db_123" } },
  policyStatus: "allowed",
}, /create a Notion page titled "Q2 Plan" in a database/);

test("Notion search", {
  name: "notion.search",
  arguments: { query: "meeting notes" },
  policyStatus: "allowed",
}, /search Notion for "meeting notes"/);

test("Notion create_database", {
  name: "notion.create_database",
  arguments: { title: "Project Tracker", parent: { page_id: "page_456" } },
  policyStatus: "allowed",
}, /create a Notion database titled "Project Tracker" in a page/);

test("Notion list_users", {
  name: "notion.list_users",
  arguments: {},
  policyStatus: "allowed",
}, /list Notion users/);

test("Slack post_message", {
  name: "slack.post_message",
  arguments: { channel: "#design", text: "Please review the latest mockups" },
  policyStatus: "allowed",
}, /send a Slack message to #design/);

test("Slack archive_channel — exact override", {
  name: "slack.archive_channel",
  arguments: { channel: "#old-project" },
  policyStatus: "allowed",
}, /archive Slack channel #old-project/);

test("HA set_thermostat", {
  name: "ha.set_thermostat",
  arguments: { entity_id: "living-room", temperature: 72 },
  policyStatus: "allowed",
}, /set the thermostat to 72° in living-room/);

test("HA restart — exact override", {
  name: "ha.restart",
  arguments: {},
  policyStatus: "allowed",
}, /restart the Home Assistant instance/);

test("Calendar create event", {
  name: "calendar.create_event",
  arguments: { summary: "Team sync", start: "2025-03-10T10:00", calendar_id: "work" },
  policyStatus: "allowed",
}, /create a calendar event titled "Team sync"/);

console.log("\n=== Generic engine ===\n");

test("Generic create with title", {
  name: "linear.create_issue",
  arguments: { title: "Bug in auth flow", project: "Backend" },
  policyStatus: "allowed",
}, /create.*"Bug in auth flow"/);

test("Generic search with query", {
  name: "db.search_records",
  arguments: { query: "unpaid invoices", collection: "billing" },
  policyStatus: "allowed",
}, /search.*"unpaid invoices"/);

test("Generic update with status", {
  name: "shopify.update_order",
  arguments: { id: "order_99", status: "shipped" },
  policyStatus: "allowed",
}, /update.*to shipped/);

test("Generic delete", {
  name: "s3.delete_object",
  arguments: { path: "backups/2022/archive.zip" },
  policyStatus: "allowed",
}, /delete/);

test("Generic list", {
  name: "asana.list_tasks",
  arguments: { project: "Q3 Launch" },
  policyStatus: "allowed",
}, /list/);

test("Generic run/execute", {
  name: "ci.run_pipeline",
  arguments: { pipeline: "deploy-prod", branch: "main" },
  policyStatus: "allowed",
}, /run/);

test("Generic run with identifier (name arg)", {
  name: "ci.run_job",
  arguments: { name: "deploy-prod", branch: "main" },
  policyStatus: "allowed",
}, /run.*titled "deploy-prod"/);

test("Generic enable", {
  name: "feature_flags.enable_flag",
  arguments: { name: "dark_mode" },
  policyStatus: "allowed",
}, /enable.*"dark_mode"/);

test("Generic disable", {
  name: "feature_flags.disable_flag",
  arguments: { name: "beta_ui" },
  policyStatus: "allowed",
}, /disable.*"beta_ui"/);

console.log("\n=== Action classification ===\n");

test("open classifies as view, not create", {
  name: "docs.open_document",
  arguments: { path: "/reports/q3.pdf" },
  policyStatus: "allowed",
}, /view.*document/);

console.log("\n=== Edge cases ===\n");

test("Array of recipients (short list)", {
  name: "email.send",
  arguments: { to: ["alice@example.com", "bob@example.com"], subject: "Q3 review" },
  policyStatus: "allowed",
}, /to alice@example\.com and bob@example\.com/);

test("Array of recipients (long list)", {
  name: "slack.post_message",
  arguments: { channel: ["#eng", "#design", "#product", "#marketing"], text: "Outage alert" },
  policyStatus: "allowed",
}, /and 1 more/);

test("Very long title gets truncated", {
  name: "github.create_issue",
  arguments: {
    owner: "co",
    repo: "repo",
    title: "A".repeat(100),
  },
  policyStatus: "allowed",
}, /\u2026"/);

test("Empty arguments — graceful fallback", {
  name: "crm.log_call",
  arguments: {},
  policyStatus: "unknown",
}, /call/i);

test("No arguments at all", {
  name: "system.health_check",
  policyStatus: "unknown",
}, /health check|health_check|run tool/i);

test("Deeply nested object — flatten and pick inner id", {
  name: "notion.update_page",
  arguments: {
    page_id: "page_abc",
    parent: { database_id: "db_xyz" },
    status: "Published",
  },
  policyStatus: "allowed",
}, /update.*Published|update.*page/i);

test("Custom actor label", {
  name: "github.create_issue",
  arguments: { owner: "acme", repo: "app", title: "Login bug" },
  actor: "Sub-agent 2",
  policyStatus: "allowed",
}, /^Sub-agent 2 was allowed to/);

test("Expired consent request", {
  name: "github.create_issue",
  arguments: { owner: "acme", repo: "mobile-app", title: "Crash on launch" },
  policyStatus: "expired",
}, /requested to create a GitHub issue titled "Crash on launch" in acme\/mobile-app/);

test("Default actor is 'The agent'", {
  name: "github.create_issue",
  arguments: { owner: "acme", repo: "app", title: "Test" },
  policyStatus: "allowed",
}, /^The agent was allowed to/);

test("Unknown tool name entirely", {
  name: "some_weird_internal_tool_xyz",
  arguments: {},
  policyStatus: "unknown",
}, /attempted to use "some weird internal tool xyz"/);

console.log("\n=== GitHub MCP — additional tools ===\n");

test("GitHub create_branch", {
  name: "github.create_branch",
  arguments: { owner: "acme", repo: "api", branch: "feat/auth" },
  policyStatus: "allowed",
}, /create a GitHub branch in acme\/api/);

test("GitHub merge_pull_request", {
  name: "github.merge_pull_request",
  arguments: { owner: "acme", repo: "api", pull_number: 42 },
  policyStatus: "allowed",
}, /merge a pull request in acme\/api/);

test("GitHub fork_repository", {
  name: "github.fork_repository",
  arguments: { owner: "acme", repo: "app" },
  policyStatus: "allowed",
}, /fork.*repository|create.*repository/i);

test("GitHub add_issue_comment", {
  name: "github.add_issue_comment",
  arguments: { owner: "acme", repo: "api", issue_number: 1, body: "LGTM!" },
  policyStatus: "allowed",
}, /create a GitHub comment in acme\/api/);

test("GitHub search_repositories", {
  name: "github.search_repositories",
  arguments: { query: "typescript" },
  policyStatus: "allowed",
}, /search.*repositories.*"typescript"/);

test("GitHub push_files", {
  name: "github.push_files",
  arguments: { owner: "acme", repo: "api", branch: "main" },
  policyStatus: "allowed",
}, /upload files to acme\/api/i);

console.log("\n=== Playwright MCP server ===\n");

test("Playwright browser_navigate", {
  name: "browser_navigate",
  arguments: { url: "https://example.com" },
  policyStatus: "allowed",
}, /navigate.*https:\/\/example\.com/i);

test("Playwright browser_click", {
  name: "browser_click",
  arguments: { ref: "ref_123", element: "Submit button" },
  policyStatus: "allowed",
}, /click.*Submit button/i);

test("Playwright browser_type", {
  name: "browser_type",
  arguments: { ref: "ref_1", text: "hello world" },
  policyStatus: "allowed",
}, /type.*"hello world"/i);

test("Playwright browser_take_screenshot", {
  name: "browser_take_screenshot",
  arguments: { type: "png" },
  policyStatus: "allowed",
}, /take a screenshot of the page/i);

test("Playwright browser_close", {
  name: "browser_close",
  arguments: {},
  policyStatus: "allowed",
}, /close the browser/i);

test("Playwright browser_fill_form", {
  name: "browser_fill_form",
  arguments: { fields: [] },
  policyStatus: "allowed",
}, /fill a form on the page/i);

console.log("\n=== Chrome DevTools MCP server ===\n");

test("Chrome DevTools list_pages", {
  name: "list_pages",
  arguments: {},
  policyStatus: "allowed",
}, /list pages/i);

test("Chrome DevTools get_console_message", {
  name: "get_console_message",
  arguments: { id: "msg_1" },
  policyStatus: "allowed",
}, /view.*message/i);

test("Chrome DevTools navigate_page", {
  name: "navigate_page",
  arguments: { url: "https://example.com" },
  policyStatus: "allowed",
}, /view.*page.*example\.com|example\.com/i);

test("Chrome DevTools close_page", {
  name: "close_page",
  arguments: {},
  policyStatus: "allowed",
}, /close page|use "close page"/i);

test("Chrome DevTools performance_start_trace", {
  name: "performance_start_trace",
  arguments: {},
  policyStatus: "allowed",
}, /run.*trace/i);

test("Chrome DevTools performance_stop_trace", {
  name: "performance_stop_trace",
  arguments: {},
  policyStatus: "allowed",
}, /run.*trace/i);

console.log("\n=== OpenSpec MCP server ===\n");

test("OpenSpec list_specs", {
  name: "openspec_list_specs",
  arguments: {},
  policyStatus: "allowed",
}, /list.*specs/i);

test("OpenSpec create_change", {
  name: "openspec_create_change",
  arguments: { title: "Add auth endpoint" },
  policyStatus: "allowed",
}, /create.*change.*"Add auth endpoint"/i);

test("OpenSpec approve_change", {
  name: "openspec_approve_change",
  arguments: { id: "change_1" },
  policyStatus: "allowed",
}, /approve.*change/i);

test("OpenSpec validate_change", {
  name: "openspec_validate_change",
  arguments: { id: "change_1" },
  policyStatus: "allowed",
}, /validate.*change/i);

test("OpenSpec generate_proposal", {
  name: "openspec_generate_proposal",
  arguments: { spec_id: "spec_1" },
  policyStatus: "allowed",
}, /generate.*proposal|create.*proposal/i);

console.log("\n=== Task Master MCP server ===\n");

test("Task Master get_tasks", {
  name: "get_tasks",
  arguments: { status: "pending" },
  policyStatus: "allowed",
}, /view tasks/i);

test("Task Master set_task_status", {
  name: "set_task_status",
  arguments: { id: "task_1", status: "done" },
  policyStatus: "allowed",
}, /set.*status.*done/i);

test("Task Master expand_task", {
  name: "expand_task",
  arguments: { id: "task_5" },
  policyStatus: "allowed",
}, /expand.*task/i);

test("Task Master parse_prd", {
  name: "parse_prd",
  arguments: { input: "requirements.md" },
  policyStatus: "allowed",
}, /parse.*prd|parse.*requirements/i);

console.log("\n=== Context7 MCP server ===\n");

test("Context7 query-docs", {
  name: "query-docs",
  arguments: { libraryId: "/vercel/next.js", query: "app router" },
  policyStatus: "allowed",
}, /search.*docs.*"app router"/i);

test("Context7 resolve-library-id", {
  name: "resolve-library-id",
  arguments: { libraryName: "react" },
  policyStatus: "allowed",
}, /resolve.library.id|use "resolve.library.id"/i);

console.log("\n=== Filesystem adapter ===\n");

test("Filesystem read_file", {
  name: "filesystem.read_file",
  arguments: { path: "/home/user/notes.txt" },
  policyStatus: "allowed",
}, /view a file in \/home\/user\/notes\.txt/i);

test("Filesystem write_file", {
  name: "filesystem.write_file",
  arguments: { path: "/home/user/output.txt", content: "hello" },
  policyStatus: "allowed",
}, /write to a file at \/home\/user\/output\.txt/i);

test("Filesystem create_directory", {
  name: "filesystem.create_directory",
  arguments: { path: "/home/user/projects" },
  policyStatus: "allowed",
}, /create a folder in \/home\/user\/projects/i);

test("Filesystem list_directory", {
  name: "filesystem.list_directory",
  arguments: { path: "/home/user" },
  policyStatus: "allowed",
}, /list files in \/home\/user/i);

test("Filesystem move_file", {
  name: "filesystem.move_file",
  arguments: { source: "/tmp/old.txt", destination: "/home/user/new.txt" },
  policyStatus: "allowed",
}, /move \/tmp\/old\.txt to \/home\/user\/new\.txt/i);

test("Filesystem search_files", {
  name: "filesystem.search_files",
  arguments: { path: "/home/user", pattern: "*.ts" },
  policyStatus: "allowed",
}, /search files for "\*\.ts" in \/home\/user/i);

test("Filesystem get_file_info", {
  name: "filesystem.get_file_info",
  arguments: { path: "/home/user/file.txt" },
  policyStatus: "allowed",
}, /view file info in \/home\/user\/file\.txt/i);

test("Filesystem delete_file", {
  name: "filesystem.delete_file",
  arguments: { path: "/home/user/old.txt" },
  policyStatus: "allowed",
}, /delete a file in \/home\/user\/old\.txt/i);

console.log("\n=== Google Workspace adapter ===\n");

test("Gmail send_email", {
  name: "gmail.send_email",
  arguments: { to: "alice@example.com", subject: "Hello", body: "Hi!" },
  policyStatus: "pending",
}, /send an email to alice@example\.com/i);

test("Gmail reply", {
  name: "gmail.reply_to_email",
  arguments: { thread_id: "thread_1" },
  policyStatus: "allowed",
}, /reply to an email/i);

test("Gmail search", {
  name: "gmail.search_emails",
  arguments: { query: "invoices from acme" },
  policyStatus: "allowed",
}, /search emails for "invoices from acme"/i);

test("Gmail list", {
  name: "gmail.list_emails",
  arguments: {},
  policyStatus: "allowed",
}, /list emails/i);

test("Gmail read", {
  name: "gmail.get_email",
  arguments: { message_id: "msg_42" },
  policyStatus: "allowed",
}, /read an email/i);

test("Gmail delete", {
  name: "gmail.delete_email",
  arguments: { message_id: "msg_42" },
  policyStatus: "blocked",
}, /delete an email/i);

test("Google Drive upload", {
  name: "gdrive.upload_file",
  arguments: { name: "report.pdf" },
  policyStatus: "pending",
}, /upload "report\.pdf" to Google Drive/i);

test("Google Drive search", {
  name: "gdrive.search_files",
  arguments: { query: "Q4 budget" },
  policyStatus: "allowed",
}, /search Google Drive for "Q4 budget"/i);

test("Google Drive share", {
  name: "gdrive.share_file",
  arguments: { file_id: "abc123", email: "bob@example.com" },
  policyStatus: "pending",
}, /change sharing permissions for a file in Google Drive/i);

test("Google Docs create", {
  name: "gdocs.create_document",
  arguments: { title: "Project Plan" },
  policyStatus: "allowed",
}, /create a Google Doc titled "Project Plan"/i);

test("Google Sheets update", {
  name: "gsheets.update_values",
  arguments: { spreadsheet_id: "sheet_1", range: "A1:B2" },
  policyStatus: "allowed",
}, /update a Google Sheet/i);

console.log("\n=== Email adapter ===\n");

test("Email send", {
  name: "email.send",
  arguments: { to: "bob@example.com", subject: "Invoice" },
  policyStatus: "pending",
}, /send an email to bob@example\.com/i);

test("Email reply", {
  name: "email.reply",
  arguments: { message_id: "msg_1" },
  policyStatus: "allowed",
}, /reply to an email/i);

test("Email forward", {
  name: "email.forward",
  arguments: { message_id: "msg_1", to: "carol@example.com" },
  policyStatus: "allowed",
}, /forward an email/i);

test("Email draft", {
  name: "email.create_draft",
  arguments: { to: "dave@example.com", subject: "Draft" },
  policyStatus: "allowed",
}, /create an email draft/i);

test("Email search", {
  name: "email.search",
  arguments: { q: "unpaid invoices" },
  policyStatus: "allowed",
}, /search emails for "unpaid invoices"/i);

test("Email read", {
  name: "email.get",
  arguments: { id: "msg_99" },
  policyStatus: "allowed",
}, /read an email/i);

test("Email delete", {
  name: "email.delete",
  arguments: { id: "msg_99" },
  policyStatus: "blocked",
}, /delete an email/i);

console.log("\n=== CRM adapter ===\n");

test("HubSpot create contact", {
  name: "hubspot.create_contact",
  arguments: { name: "Jane Doe", email: "jane@acme.com" },
  policyStatus: "allowed",
}, /create a contact named Jane Doe/i);

test("HubSpot update contact", {
  name: "hubspot.update_contact",
  arguments: { id: "contact_1", phone: "555-1234" },
  policyStatus: "allowed",
}, /update a contact/i);

test("HubSpot search contacts", {
  name: "hubspot.search_contacts",
  arguments: { query: "acme" },
  policyStatus: "allowed",
}, /search contacts for "acme"/i);

test("HubSpot create deal", {
  name: "hubspot.create_deal",
  arguments: { title: "Acme Enterprise", amount: 50000 },
  policyStatus: "pending",
}, /create a deal titled "Acme Enterprise"/i);

test("Salesforce get contact", {
  name: "salesforce.get_contact",
  arguments: { id: "003xx000004TmiN" },
  policyStatus: "allowed",
}, /view a contact/i);

test("CRM log note", {
  name: "crm.create_note",
  arguments: { contact_id: "c1", body: "Called, left voicemail" },
  policyStatus: "allowed",
}, /log a note/i);

test("CRM create task", {
  name: "crm.create_task",
  arguments: { title: "Follow up call", due_date: "2026-03-20" },
  policyStatus: "allowed",
}, /create a CRM task titled "Follow up call"/i);

console.log("\n=== Desktop Commander adapter ===\n");

test("Desktop Commander execute_command with cmd", {
  name: "desktop.execute_command",
  arguments: { command: "ls -la /home/user", cwd: "/home/user" },
  policyStatus: "pending",
}, /run the command: `ls -la \/home\/user`.*\/home\/user/i);

test("Desktop Commander run_command no args", {
  name: "desktop.run_command",
  arguments: {},
  policyStatus: "allowed",
}, /run a shell command/i);

test("Desktop Commander edit_block", {
  name: "desktop.edit_block",
  arguments: { path: "/home/user/config.yaml" },
  policyStatus: "allowed",
}, /file block.*config\.yaml/i);

test("Desktop Commander search_code", {
  name: "desktop.search_code",
  arguments: { pattern: "TODO" },
  policyStatus: "allowed",
}, /search.*code.*"TODO"/i);

console.log("\n=== Fonoster adapter ===\n");

test("Fonoster make call", {
  name: "fonoster.make_call",
  arguments: { to: "+1-555-1234" },
  policyStatus: "pending",
}, /make a phone call to \+1-555-1234/i);

test("Fonoster hangup", {
  name: "fonoster.hangup",
  arguments: {},
  policyStatus: "allowed",
}, /hang up a phone call/i);

test("Fonoster send SMS", {
  name: "fonoster.send_sms",
  arguments: { to: "+1-555-5678", message: "Hello!" },
  policyStatus: "pending",
}, /send a text message to \+1-555-5678/i);

test("Fonoster list calls", {
  name: "fonoster.list_calls",
  arguments: {},
  policyStatus: "allowed",
}, /Fonoster/i);

console.log("\n=== WhatsApp adapter ===\n");

test("WhatsApp send message", {
  name: "whatsapp.send_message",
  arguments: { to: "+1-555-9999", message: "Hi there" },
  policyStatus: "pending",
}, /send a WhatsApp message to \+1-555-9999.*"Hi there"/i);

test("WhatsApp send without message body", {
  name: "whatsapp.send_message",
  arguments: { to: "+1-555-9999" },
  policyStatus: "pending",
}, /send a WhatsApp message to \+1-555-9999/i);

test("WhatsApp send image", {
  name: "whatsapp.send_image",
  arguments: { to: "+1-555-1111", url: "https://example.com/img.png" },
  policyStatus: "pending",
}, /send a WhatsApp image to \+1-555-1111/i);

test("WhatsApp create group", {
  name: "whatsapp.create_group",
  arguments: { name: "Family Chat" },
  policyStatus: "pending",
}, /create a WhatsApp group called "Family Chat"/i);

test("WhatsApp read messages", {
  name: "whatsapp.get_messages",
  arguments: { chat_id: "chat_abc" },
  policyStatus: "allowed",
}, /read WhatsApp messages from chat_abc/i);

console.log("\n=== Figma adapter ===\n");

test("Figma get_file", {
  name: "figma.get_file",
  arguments: { file_key: "abc123" },
  policyStatus: "allowed",
}, /view a Figma file.*abc123/i);

test("Figma create component", {
  name: "figma.create_component",
  arguments: { name: "Button Primary" },
  policyStatus: "pending",
}, /create a Figma component called "Button Primary"/i);

test("Figma delete component", {
  name: "figma.delete_component",
  arguments: { name: "Old Widget" },
  policyStatus: "blocked",
}, /delete Figma component "Old Widget"/i);

test("Figma update component", {
  name: "figma.update_component",
  arguments: { name: "Header" },
  policyStatus: "allowed",
}, /update Figma component "Header"/i);

test("Figma export as PNG", {
  name: "figma.export",
  arguments: { format: "PNG" },
  policyStatus: "allowed",
}, /export a Figma component as PNG/i);

test("Figma add comment", {
  name: "figma.add_comment",
  arguments: { message: "Looks great!" },
  policyStatus: "allowed",
}, /add a comment to Figma: "Looks great!"/i);

console.log("\n=== Atlassian (Jira/Confluence) adapter ===\n");

test("Jira create issue", {
  name: "jira.create_issue",
  arguments: { summary: "Login page broken", project: "WEB", issue_type: "bug" },
  policyStatus: "pending",
}, /create a Jira bug titled "Login page broken" in WEB/i);

test("Jira transition issue", {
  name: "jira.transition_issue",
  arguments: { issue_key: "WEB-42", status: "In Progress" },
  policyStatus: "allowed",
}, /move Jira issue WEB-42 to "In Progress"/i);

test("Jira add comment", {
  name: "jira.add_comment",
  arguments: { issue_key: "WEB-42", body: "Fixed in latest PR" },
  policyStatus: "allowed",
}, /add a comment to Jira issue WEB-42/i);

test("Jira delete issue", {
  name: "jira.delete_issue",
  arguments: { key: "WEB-99" },
  policyStatus: "blocked",
}, /delete Jira issue WEB-99/i);

test("Jira search issues", {
  name: "jira.search_issues",
  arguments: { query: "sprint = current" },
  policyStatus: "allowed",
}, /Jira issues.*"sprint = current"/i);

test("Jira update issue", {
  name: "jira.update_issue",
  arguments: { key: "WEB-10" },
  policyStatus: "allowed",
}, /update Jira issue WEB-10/i);

test("Confluence create page", {
  name: "confluence.create_page",
  arguments: { title: "API Docs", space: "ENG" },
  policyStatus: "pending",
}, /create a Confluence page titled "API Docs" in ENG/i);

test("Confluence update page", {
  name: "confluence.update_page",
  arguments: { title: "Onboarding Guide" },
  policyStatus: "allowed",
}, /update the Confluence page "Onboarding Guide"/i);

test("Confluence delete page", {
  name: "confluence.delete_page",
  arguments: { title: "Old Notes" },
  policyStatus: "blocked",
}, /delete the Confluence page "Old Notes"/i);

console.log("\n=== Workflow (n8n/Pipedream/Trigger.dev) adapter ===\n");

test("n8n trigger workflow", {
  name: "n8n.execute_workflow",
  arguments: { name: "daily-report" },
  policyStatus: "pending",
}, /trigger the "daily-report" workflow in n8n/i);

test("Pipedream run workflow", {
  name: "pipedream.trigger_workflow",
  arguments: { workflow_name: "sync-contacts" },
  policyStatus: "pending",
}, /trigger the "sync-contacts" workflow in Pipedream/i);

test("Trigger.dev start workflow", {
  name: "trigger.start_workflow",
  arguments: {},
  policyStatus: "allowed",
}, /trigger a workflow in Trigger\.dev/i);

test("n8n stop workflow", {
  name: "n8n.stop_workflow",
  arguments: { name: "daily-report" },
  policyStatus: "allowed",
}, /stop the "daily-report" workflow in n8n/i);

test("Pipedream list workflows", {
  name: "pipedream.list_workflows",
  arguments: {},
  policyStatus: "allowed",
}, /Pipedream workflows/i);

console.log("\n=== Inbox Zero adapter ===\n");

test("Inbox Zero unsubscribe", {
  name: "inbox.unsubscribe",
  arguments: { sender: "newsletter@spam.com" },
  policyStatus: "pending",
}, /unsubscribe from emails from newsletter@spam\.com/i);

test("Inbox Zero bulk archive", {
  name: "inbox.bulk_archive",
  arguments: { query: "older_than:30d" },
  policyStatus: "pending",
}, /archive all emails matching "older_than:30d"/i);

test("Inbox Zero archive", {
  name: "inbox.archive",
  arguments: {},
  policyStatus: "allowed",
}, /archive an email/i);

test("Inbox Zero delete", {
  name: "inbox.delete",
  arguments: {},
  policyStatus: "blocked",
}, /delete an email/i);

test("Inbox Zero mark read", {
  name: "inbox.mark_read",
  arguments: {},
  policyStatus: "allowed",
}, /mark an email as read/i);

test("Inbox Zero label", {
  name: "inbox.label",
  arguments: {},
  policyStatus: "allowed",
}, /label an email/i);

test("Inbox Zero list emails", {
  name: "inbox.list_emails",
  arguments: { query: "from:boss@work.com" },
  policyStatus: "allowed",
}, /emails.*"from:boss@work\.com"/i);

console.log("\n=== Windows adapter ===\n");

test("Windows run PowerShell", {
  name: "windows.run_powershell",
  arguments: { command: "Get-Process" },
  policyStatus: "pending",
}, /run a PowerShell script: `Get-Process`/i);

test("Windows run command", {
  name: "windows.execute_command",
  arguments: { command: "dir C:\\Users" },
  policyStatus: "pending",
}, /run the command: `dir C:\\Users`/i);

test("Windows open application", {
  name: "windows.open_application",
  arguments: { application: "Notepad" },
  policyStatus: "allowed",
}, /open Notepad/i);

test("Windows type text", {
  name: "windows.type_text",
  arguments: { text: "Hello World" },
  policyStatus: "allowed",
}, /type "Hello World" on screen/i);

test("Windows click element", {
  name: "windows.click_element",
  arguments: { element: "Save button" },
  policyStatus: "allowed",
}, /click "Save button" on screen/i);

test("Windows screenshot", {
  name: "windows.take_screenshot",
  arguments: {},
  policyStatus: "allowed",
}, /take a screenshot/i);

console.log("\n=== Git adapter ===\n");

test("Git commit with message", {
  name: "git.commit",
  arguments: { message: "fix: resolve login bug" },
  policyStatus: "pending",
}, /commit "fix: resolve login bug" to git/i);

test("Git commit no message", {
  name: "git.commit",
  arguments: {},
  policyStatus: "pending",
}, /commit changes to git/i);

test("Git push", {
  name: "git.push",
  arguments: { remote: "origin", branch: "main" },
  policyStatus: "pending",
}, /push commits to origin\/main/i);

test("Git pull", {
  name: "git.pull",
  arguments: { remote: "origin", branch: "develop" },
  policyStatus: "allowed",
}, /pull changes from origin\/develop/i);

test("Git merge", {
  name: "git.merge",
  arguments: { branch: "feature/auth" },
  policyStatus: "allowed",
}, /merge branch "feature\/auth"/i);

test("Git rebase", {
  name: "git.rebase",
  arguments: { branch: "main" },
  policyStatus: "allowed",
}, /rebase onto "main"/i);

test("Git checkout", {
  name: "git.checkout",
  arguments: { branch: "develop" },
  policyStatus: "allowed",
}, /switch to branch "develop"/i);

test("Git create branch", {
  name: "git.create_branch",
  arguments: { branch: "feature/new-ui" },
  policyStatus: "allowed",
}, /create git branch "feature\/new-ui"/i);

test("Git delete branch", {
  name: "git.delete_branch",
  arguments: { branch: "old-feature" },
  policyStatus: "blocked",
}, /delete git branch "old-feature"/i);

test("Git reset", {
  name: "git.reset",
  arguments: {},
  policyStatus: "pending",
}, /reset git changes/i);

test("Git status", {
  name: "git.status",
  arguments: {},
  policyStatus: "allowed",
}, /check git status/i);

test("Git log", {
  name: "git.log",
  arguments: {},
  policyStatus: "allowed",
}, /view git history/i);

test("Git diff", {
  name: "git.diff",
  arguments: {},
  policyStatus: "allowed",
}, /view git changes/i);

test("Git stage files", {
  name: "git.add",
  arguments: { files: ["src/app.ts", "src/utils.ts"] },
  policyStatus: "allowed",
}, /stage src\/app\.ts and src\/utils\.ts for commit/i);

test("Git stash", {
  name: "git.stash",
  arguments: {},
  policyStatus: "allowed",
}, /stash uncommitted changes/i);

test("Git clone", {
  name: "git.clone",
  arguments: { url: "https://github.com/acme/app.git" },
  policyStatus: "allowed",
}, /clone repository https:\/\/github\.com\/acme\/app\.git/i);

console.log("\n=== Exact overrides (bare tool names) ===\n");

test("execute_command exact override", {
  name: "execute_command",
  arguments: { command: "npm install", cwd: "/home/user/project" },
  policyStatus: "pending",
}, /run the command: `npm install`.*\/home\/user\/project/i);

test("run_command exact override", {
  name: "run_command",
  arguments: { command: "cargo build" },
  policyStatus: "allowed",
}, /run the command: `cargo build`/i);

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
