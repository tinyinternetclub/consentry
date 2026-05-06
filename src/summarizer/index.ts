/**
 * toolSummarizer.ts
 *
 * Deterministic, no-AI tool-call summarizer.
 * Converts MCP-style tool events into a single plain-English sentence.
 *
 * Architecture (three layers):
 *   1. Generic engine  — action classification + role inference + template rendering
 *   2. Namespace adapters — per-ecosystem improvements (github.*, notion.*, etc.)
 *   3. Exact overrides — per-tool-name pinned sentences for tricky cases
 *
 * Also handles policy events: allowed / blocked / pending.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type PolicyStatus = "allowed" | "blocked" | "pending" | "expired" | "unknown";
export type ActionFamily =
  | "create"
  | "set"
  | "update"
  | "search"
  | "send"
  | "view"
  | "delete"
  | "list"
  | "move"
  | "run"
  | "upload"
  | "download"
  | "approve"
  | "reject"
  | "enable"
  | "disable"
  | "unknown";

export interface ToolEvent {
  /** e.g. "github.create_issue", "ha.set_thermostat" */
  name: string;
  arguments?: Record<string, unknown>;
  /** Optional description — ignored for summarization logic, per spec */
  description?: string;
  /** Who initiated the call */
  actor?: string;
  /** Policy gate result */
  policyStatus?: PolicyStatus;
}

export interface SummaryResult {
  sentence: string;
  /** How confident the engine is. "exact" | "adapter" | "generic" | "fallback" */
  tier: "exact" | "adapter" | "generic" | "fallback";
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const MAX_VALUE_LENGTH = 80;
const MAX_PATH_LENGTH  = 80;
const MAX_LIST_ITEMS = 3;

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function truncate(s: string, max = MAX_VALUE_LENGTH): string {
  if (s === undefined || s === null) return "";
  const str = String(s);
  return str.length > max ? str.slice(0, max - 1) + "\u2026" : str;
}

/** Truncate a file path from the left, keeping the filename end. */
function truncatePath(s: string, max = MAX_PATH_LENGTH): string {
  if (!s) return "";
  const str = String(s);
  return str.length > max ? "\u2026" + str.slice(-(max - 1)) : str;
}

function resolveActor(actor?: string): string {
  if (!actor) return "The agent";
  return actor;
}

/**
 * Conjugate the verb phrase based on policy status.
 *
 *   allowed  → "was allowed to"       (policy approved, call forwarded)
 *   blocked  → "was not permitted to"  (denied by policy)
 *   pending  → "has requested to"     (awaiting human approval)
 *   expired  → "requested to"         (request timed out or was superseded)
 *   unknown  → "attempted to"
 */
function verbPhrase(status: PolicyStatus = "unknown"): string {
  switch (status) {
    case "allowed":  return "was allowed to";
    case "blocked":  return "was not permitted to";
    case "pending":  return "has requested to";
    case "expired":  return "requested to";
    default:         return "attempted to";
  }
}

function renderList(items: unknown[]): string {
  const strs = items.map((i) => truncate(String(i)));
  if (strs.length === 0) return "";
  if (strs.length === 1) return strs[0];
  if (strs.length <= MAX_LIST_ITEMS) {
    return strs.slice(0, -1).join(", ") + " and " + strs[strs.length - 1];
  }
  return strs.slice(0, MAX_LIST_ITEMS).join(", ") + ` and ${strs.length - MAX_LIST_ITEMS} more`;
}

function flattenArgs(args: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(args)) {
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      for (const [nk, nv] of Object.entries(v as Record<string, unknown>)) {
        result[`${k}.${nk}`] = nv;
        if (!(nk in result)) result[nk] = nv;
      }
    } else {
      result[k] = v;
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Step 1 — Action classification from tool name
// ---------------------------------------------------------------------------

const ACTION_KEYWORDS: [ActionFamily, string[]][] = [
  ["create",   ["create", "add", "new", "insert", "init", "register", "make", "fork", "clone", "copy"]],
  ["set",      ["set", "configure", "assign", "put", "update_setting", "resize"]],
  ["update",   ["update", "edit", "modify", "patch", "rename", "replace", "write", "save", "overwrite"]],
  ["search",   ["search", "find", "query", "lookup", "filter", "seek"]],
  ["send",     ["send", "post", "publish", "notify", "email", "push", "broadcast"]],
  ["view",     ["get", "view", "read", "fetch", "show", "retrieve", "load", "open", "inspect", "describe",
                "navigate", "browse", "screenshot", "take", "capture", "snapshot", "audit"]],
  ["delete",   ["delete", "remove", "destroy", "drop", "archive", "purge", "trash"]],
  ["list",     ["list", "index", "enumerate", "all", "items", "tree"]],
  ["move",     ["move", "transfer", "relocate", "reorder", "rebase", "migrate"]],
  ["run",      ["run", "execute", "invoke", "trigger", "call", "start", "launch", "deploy", "log",
                "evaluate", "stop", "click", "type", "fill", "press", "hover", "drag", "wait",
                "select", "handle"]],
  ["upload",   ["upload", "import", "ingest", "attach"]],
  ["download", ["download", "export", "extract", "pull"]],
  ["approve",  ["approve", "accept", "confirm", "merge"]],
  ["reject",   ["reject", "deny", "decline", "dismiss", "cancel"]],
  ["enable",   ["enable", "activate", "turn_on", "on"]],
  ["disable",  ["disable", "deactivate", "turn_off", "off", "mute", "silence"]],
];

function classifyAction(toolName: string): ActionFamily {
  const parts = toolName.toLowerCase().split(/[\._\-\s]+/);
  for (const [family, keywords] of ACTION_KEYWORDS) {
    for (const part of parts) {
      if (keywords.includes(part)) return family;
    }
  }
  return "unknown";
}

// ---------------------------------------------------------------------------
// Step 2 — Role inference from argument keys
// ---------------------------------------------------------------------------

type FieldRole =
  | "identifier"
  | "destination"
  | "query"
  | "recipient"
  | "container"
  | "location"
  | "content"
  | "unit"
  | "unknown";

const ROLE_MATCHERS: [FieldRole, string[]][] = [
  ["identifier",  ["title", "name", "label", "summary", "subject", "heading", "key", "id", "slug", "filename", "issue_title"]],
  ["destination", ["value", "status", "temperature", "amount", "price", "score", "level", "mode", "state", "setting", "target", "to_status"]],
  ["query",       ["query", "q", "search", "keyword", "term", "filter", "search_query"]],
  ["recipient",   ["to", "assignee", "assignees", "email", "user", "users", "channel", "member", "members", "recipient", "cc", "bcc"]],
  ["container",   ["repo", "repository", "database_id", "db_id", "workspace", "project", "project_id", "board", "list_id", "space", "parent", "parent_id", "collection"]],
  ["location",    ["location", "path", "paths", "source", "entity_id", "file", "url", "uri", "address", "directory", "folder"]],
  ["content",     ["text", "body", "message", "content", "description", "note", "comment", "details"]],
  ["unit",        ["unit"]],
];

interface ExtractedRoles {
  identifier?: string;
  destination?: string;
  query?: string;
  recipient?: string;
  container?: string;
  location?: string;
  content?: string;
}

function inferRoles(args: Record<string, unknown>): ExtractedRoles {
  const flat = flattenArgs(args);
  const roles: ExtractedRoles = {};

  for (const [role, matchers] of ROLE_MATCHERS) {
    if (role === "unit") continue;
    if (roles[role as keyof ExtractedRoles]) continue;

    for (const matcher of matchers) {
      const val = flat[matcher];
      if (val === undefined || val === null) continue;

      if (Array.isArray(val)) {
        roles[role as keyof ExtractedRoles] = renderList(val);
      } else if (typeof val === "object") {
        const inner = val as Record<string, unknown>;
        const snippet = inner.id ?? inner.name ?? inner.database_id ?? inner.title ?? JSON.stringify(inner).slice(0, 40);
        roles[role as keyof ExtractedRoles] = truncate(String(snippet));
      } else {
        roles[role as keyof ExtractedRoles] = role === "location"
          ? truncatePath(String(val))
          : truncate(String(val));
      }
      break;
    }
  }
  return roles;
}

// ---------------------------------------------------------------------------
// Step 3 — Action-family sentence templates
// ---------------------------------------------------------------------------

function renderTemplate(
  family: ActionFamily,
  roles: ExtractedRoles,
  actor: string,
  verb: string,
  objectWord: string
): string {
  const id   = roles.identifier  ? ` titled "${roles.identifier}"`     : "";
  const dest = roles.destination ? ` to ${roles.destination}`           : "";
  const q    = roles.query       ? ` for "${roles.query}"`              : "";
  const rcpt = roles.recipient   ? ` to ${roles.recipient}`             : "";
  const loc  = roles.location    ? ` in ${roles.location}`              : "";
  const ctr  = roles.container   ? ` in ${roles.container}`             : "";
  const body = roles.content     ? `: "${truncate(roles.content, 40)}"` : "";

  switch (family) {
    case "create":   return `${actor} ${verb} create ${objectWord}${id}${ctr}${loc}.`;
    case "set":      return `${actor} ${verb} set ${objectWord}${dest}${loc}${ctr}.`;
    case "update":   return `${actor} ${verb} update ${objectWord}${id}${dest}${loc}${ctr}.`;
    case "search":   return `${actor} ${verb} search ${objectWord}${q}${ctr}${loc}.`;
    case "send":     return `${actor} ${verb} send ${objectWord}${rcpt}${body}${ctr}.`;
    case "view":     return `${actor} ${verb} view ${objectWord}${id}${loc}${ctr}.`;
    case "delete":   return `${actor} ${verb} delete ${objectWord}${id}${loc}${ctr}.`;
    case "list":     return `${actor} ${verb} list ${objectWord}${ctr}${loc}.`;
    case "move":     return `${actor} ${verb} move ${objectWord}${id}${dest}${loc}.`;
    case "run":      return `${actor} ${verb} run ${objectWord}${id}${loc}${ctr}.`;
    case "upload":   return `${actor} ${verb} upload ${objectWord}${loc}${ctr}.`;
    case "download": return `${actor} ${verb} download ${objectWord}${loc}${ctr}.`;
    case "approve":  return `${actor} ${verb} approve ${objectWord}${id}${ctr}.`;
    case "reject":   return `${actor} ${verb} reject ${objectWord}${id}${ctr}.`;
    case "enable":   return `${actor} ${verb} enable ${objectWord}${id}${loc}.`;
    case "disable":  return `${actor} ${verb} disable ${objectWord}${id}${loc}.`;
    default:         return `${actor} ${verb} use "${objectWord}".`;
  }
}

// ---------------------------------------------------------------------------
// Step 4 — Parse tool name into a human object word
// ---------------------------------------------------------------------------

function objectWordFromToolName(toolName: string): string {
  const rawParts = toolName.toLowerCase().split(/[\._\-\s]+/);
  const actionKeywords = new Set(ACTION_KEYWORDS.flatMap(([, kws]) => kws));
  const knownNamespaces = new Set([
    "github", "notion", "slack", "ha", "calendar", "google", "linear", "jira", "asana",
    "figma", "stripe", "twilio", "sendgrid", "fs", "filesystem", "file", "db", "api",
    "http", "web", "crm", "erp", "s3", "gcs", "gcp", "aws", "azure",
    "browser", "chrome", "cdp",
  ]);

  const hasNamespace = toolName.includes(".");
  const parts = hasNamespace ? rawParts.slice(1) : rawParts;

  const candidates = parts.filter(
    (p) => !actionKeywords.has(p) && !knownNamespaces.has(p) && p.length > 1
  );

  if (candidates.length === 0) {
    if (hasNamespace && parts.length > 0) {
      return parts[parts.length - 1].replace(/_/g, " ");
    }
    const fallback = rawParts.filter((p) => !actionKeywords.has(p) && p.length > 1);
    return fallback.length > 0 ? fallback[fallback.length - 1].replace(/_/g, " ") : toolName;
  }
  return candidates[candidates.length - 1].replace(/_/g, " ");
}

// ---------------------------------------------------------------------------
// Namespace adapters
// ---------------------------------------------------------------------------

interface AdapterResult {
  objectWord?: string;
  roles?: Partial<ExtractedRoles>;
  /** String or function that produces the full sentence (receives actor + verb). */
  sentenceOverride?: string | ((actor: string, verb: string) => string);
}

type NamespaceAdapter = (
  toolName: string,
  args: Record<string, unknown>,
  flat: Record<string, unknown>
) => AdapterResult | null;

const githubAdapter: NamespaceAdapter = (toolName, args, flat) => {
  const action = toolName.replace(/^github\./, "");
  const repoCtx = flat.owner && flat.repo
    ? `${flat.owner}/${flat.repo}`
    : flat.repo ? String(flat.repo) : undefined;

  if (action === "create_issue") {
    return {
      objectWord: "a GitHub issue",
      roles: { identifier: flat.title ? truncate(String(flat.title)) : undefined, container: repoCtx },
    };
  }
  if (action === "create_pull_request") {
    return {
      objectWord: "a GitHub pull request",
      roles: { identifier: (flat.title ?? flat.head) as string, container: repoCtx },
    };
  }
  if (action === "merge_pull_request") {
    return {
      sentenceOverride: (actor, verb) =>
        repoCtx
          ? `${actor} ${verb} merge a pull request in ${repoCtx}.`
          : `${actor} ${verb} merge a pull request.`,
    };
  }
  if (action === "fork_repository") {
    return { objectWord: "a repository", roles: { container: repoCtx } };
  }
  if (action === "push_files" || action === "push_multiple_files") {
    return {
      sentenceOverride: (actor, verb) =>
        repoCtx
          ? `${actor} ${verb} upload files to ${repoCtx}.`
          : `${actor} ${verb} upload files to GitHub.`,
    };
  }
  if (action.startsWith("get_") || action.startsWith("list_") || action.startsWith("search_")) {
    const noun = action.replace(/^(get|list|search)_/, "").replace(/_/g, " ");
    return { objectWord: `GitHub ${noun}`, roles: { container: repoCtx } };
  }
  if (action === "delete_file" || action === "create_or_update_file") {
    return {
      objectWord: "a GitHub file",
      roles: { location: flat.path as string, container: repoCtx },
    };
  }
  return { objectWord: `a GitHub ${objectWordFromToolName(action)}`, roles: { container: repoCtx } };
};

const notionAdapter: NamespaceAdapter = (toolName, _args, flat) => {
  const action = toolName.replace(/^notion\./, "");
  const parentType =
    flat["parent.database_id"] ? "a database"
    : flat["parent.page_id"]   ? "a page"
    : flat["parent.workspace"] ? "the workspace"
    : flat.database_id         ? "a database"
    : undefined;

  if (action.includes("database")) {
    return {
      objectWord: "a Notion database",
      roles: {
        identifier: (flat.title ?? flat.name) as string | undefined,
        container: parentType,
      },
    };
  }
  if (action === "search") {
    return {
      objectWord: "Notion",
      roles: { query: (flat.query ?? flat.search ?? flat.filter) as string | undefined },
    };
  }
  if (action.includes("block")) {
    return {
      objectWord: "a Notion block",
      roles: {
        identifier: (flat.block_id ?? flat.id) as string | undefined,
        container: flat.page_id as string | undefined,
      },
    };
  }
  if (action.includes("user")) {
    return { objectWord: "Notion users", roles: {} };
  }
  return {
    objectWord: "a Notion page",
    roles: {
      identifier: (flat.title ?? flat.name) as string | undefined,
      container: parentType,
    },
  };
};

const slackAdapter: NamespaceAdapter = (toolName, _args, flat) => {
  const action = toolName.replace(/^slack\./, "");
  const rawChannel = flat.channel;
  const channel = Array.isArray(rawChannel)
    ? renderList(rawChannel)
    : rawChannel ? String(rawChannel) : undefined;

  if (action === "post_message" || action === "send_message") {
    return {
      objectWord: "a Slack message",
      roles: { recipient: channel, content: flat.text as string | undefined },
    };
  }
  if (action === "create_channel") {
    return { objectWord: "a Slack channel", roles: { identifier: truncate(flat.name as string) } };
  }
  return { objectWord: `a Slack ${objectWordFromToolName(action)}`, roles: { location: channel } };
};

const haAdapter: NamespaceAdapter = (toolName, _args, flat) => {
  const entityId = flat.entity_id as string | undefined;
  const action = toolName.replace(/^ha\./, "");

  if (action.includes("thermostat") || action.includes("temperature") || flat.temperature !== undefined) {
    const tempStr = flat.temperature !== undefined ? `${flat.temperature}\u00B0` : undefined;
    return {
      objectWord: "the thermostat",
      roles: { destination: tempStr, location: entityId },
    };
  }
  if (action.includes("light")) {
    const brightness = flat.brightness !== undefined ? `to ${flat.brightness}%` : undefined;
    return {
      objectWord: "the light",
      roles: { destination: brightness ?? (flat.state as string), location: entityId },
    };
  }
  if (action.includes("lock")) {
    return { objectWord: "the lock", roles: { location: entityId } };
  }
  return { objectWord: `the ${objectWordFromToolName(action)}`, roles: { location: entityId } };
};

const calendarAdapter: NamespaceAdapter = (_toolName, _args, flat) => {
  return {
    objectWord: "a calendar event",
    roles: {
      identifier: (flat.summary ?? flat.title ?? flat.name) as string | undefined,
      destination: flat.start as string | undefined,
      container: (flat.calendar_id ?? flat.calendarId) as string | undefined,
    },
  };
};

const browserAdapter: NamespaceAdapter = (toolName, _args, flat) => {
  const action = toolName.replace(/^browser_/, "");
  const url     = flat.url     as string | undefined;
  const element = flat.element as string | undefined;
  const text    = flat.text    as string | undefined;
  const key     = flat.key     as string | undefined;
  const accept  = flat.accept;

  switch (action) {
    case "navigate":
      return {
        sentenceOverride: (actor, verb) =>
          url
            ? `${actor} ${verb} navigate to ${url} in the browser.`
            : `${actor} ${verb} navigate the browser.`,
      };
    case "navigate_back":
      return {
        sentenceOverride: (actor, verb) => `${actor} ${verb} go back to the previous page.`,
      };
    case "click":
      return {
        sentenceOverride: (actor, verb) =>
          element
            ? `${actor} ${verb} click "${element}" on the page.`
            : `${actor} ${verb} click an element on the page.`,
      };
    case "type":
      return {
        sentenceOverride: (actor, verb) =>
          text
            ? `${actor} ${verb} type "${truncate(text, 40)}" on the page.`
            : `${actor} ${verb} type text on the page.`,
      };
    case "fill_form":
      return {
        sentenceOverride: (actor, verb) => `${actor} ${verb} fill a form on the page.`,
      };
    case "take_screenshot":
      return {
        sentenceOverride: (actor, verb) => `${actor} ${verb} take a screenshot of the page.`,
      };
    case "snapshot":
      return {
        sentenceOverride: (actor, verb) => `${actor} ${verb} capture the page structure.`,
      };
    case "close":
      return {
        sentenceOverride: (actor, verb) => `${actor} ${verb} close the browser.`,
      };
    case "evaluate":
      return {
        sentenceOverride: (actor, verb) => `${actor} ${verb} run a script on the page.`,
      };
    case "press_key":
      return {
        sentenceOverride: (actor, verb) =>
          key
            ? `${actor} ${verb} press ${key} on the page.`
            : `${actor} ${verb} press a key on the page.`,
      };
    case "hover":
      return {
        sentenceOverride: (actor, verb) =>
          element
            ? `${actor} ${verb} hover over "${element}" on the page.`
            : `${actor} ${verb} hover over an element on the page.`,
      };
    case "drag": {
      const from = flat.startElement as string | undefined;
      const to   = flat.endElement   as string | undefined;
      return {
        sentenceOverride: (actor, verb) =>
          from && to
            ? `${actor} ${verb} drag "${from}" to "${to}" on the page.`
            : `${actor} ${verb} drag an element on the page.`,
      };
    }
    case "tabs": {
      const tabAction = flat.action as string | undefined;
      return {
        sentenceOverride: (actor, verb) => {
          if (tabAction === "new")    return `${actor} ${verb} open a new browser tab.`;
          if (tabAction === "close")  return `${actor} ${verb} close a browser tab.`;
          if (tabAction === "list")   return `${actor} ${verb} list open browser tabs.`;
          return `${actor} ${verb} manage browser tabs.`;
        },
      };
    }
    case "wait_for": {
      const waitText = flat.text     as string | undefined;
      const waitGone = flat.textGone as string | undefined;
      const waitTime = flat.time;
      return {
        sentenceOverride: (actor, verb) => {
          if (waitText) return `${actor} ${verb} wait for "${truncate(waitText, 40)}" to appear on the page.`;
          if (waitGone) return `${actor} ${verb} wait for "${truncate(String(waitGone), 40)}" to disappear from the page.`;
          if (waitTime) return `${actor} ${verb} wait ${waitTime} seconds.`;
          return `${actor} ${verb} wait for the page.`;
        },
      };
    }
    case "handle_dialog":
      return {
        sentenceOverride: (actor, verb) =>
          accept !== undefined
            ? `${actor} ${verb} ${accept ? "accept" : "dismiss"} a browser dialog.`
            : `${actor} ${verb} handle a browser dialog.`,
      };
    case "console_messages":
      return {
        sentenceOverride: (actor, verb) => `${actor} ${verb} view browser console messages.`,
      };
    case "network_requests":
      return {
        sentenceOverride: (actor, verb) => `${actor} ${verb} view network requests from the page.`,
      };
    case "file_upload":
      return {
        sentenceOverride: (actor, verb) => `${actor} ${verb} upload files via the browser.`,
      };
    case "run_code":
      return {
        sentenceOverride: (actor, verb) => `${actor} ${verb} run Playwright code on the page.`,
      };
    case "resize": {
      const w = flat.width;
      const h = flat.height;
      return {
        sentenceOverride: (actor, verb) =>
          w && h
            ? `${actor} ${verb} resize the browser to ${w}\u00D7${h}.`
            : `${actor} ${verb} resize the browser window.`,
      };
    }
    case "select_option":
      return {
        sentenceOverride: (actor, verb) =>
          element
            ? `${actor} ${verb} select an option in "${element}" on the page.`
            : `${actor} ${verb} select an option on the page.`,
      };
    case "install":
      return {
        sentenceOverride: (actor, verb) => `${actor} ${verb} install the browser.`,
      };
    default:
      return {
        sentenceOverride: (actor, verb) => `${actor} ${verb} interact with the browser.`,
      };
  }
};

const filesystemAdapter: NamespaceAdapter = (toolName, _args, flat) => {
  const action = toolName.replace(/^(filesystem|fs)\./, "");
  const path   = (flat.path ?? flat.file ?? flat.directory ?? flat.source) as string | undefined;
  const dest   = flat.destination as string | undefined;

  if (action === "read_file") {
    return { objectWord: "a file", roles: { location: path } };
  }
  if (action === "read_multiple_files") {
    return { objectWord: "multiple files", roles: { location: path } };
  }
  if (action === "write_file") {
    return {
      sentenceOverride: (actor, verb) =>
        path
          ? `${actor} ${verb} write to a file at ${path}.`
          : `${actor} ${verb} write to a file.`,
    };
  }
  if (action === "edit_file") {
    return { objectWord: "a file", roles: { location: path } };
  }
  if (action === "create_directory") {
    return { objectWord: "a folder", roles: { location: path } };
  }
  if (action === "list_directory" || action === "list_allowed_directories") {
    return { objectWord: "files", roles: { location: path } };
  }
  if (action === "move_file") {
    return {
      sentenceOverride: (actor, verb) =>
        path && dest
          ? `${actor} ${verb} move ${path} to ${dest}.`
          : `${actor} ${verb} move a file.`,
    };
  }
  if (action === "search_files") {
    const pattern = (flat.pattern ?? flat.query ?? flat.regex) as string | undefined;
    return { objectWord: "files", roles: { query: pattern, location: path } };
  }
  if (action === "get_file_info") {
    return { objectWord: "file info", roles: { location: path } };
  }
  return { objectWord: "a file", roles: { location: path } };
};

const googleAdapter: NamespaceAdapter = (toolName, _args, flat) => {
  const ns     = toolName.split(/[\._]/)[0];
  const action = toolName.replace(/^(gmail|gdrive|gdocs|gsheets|gcal|google)\./, "");
  const to     = (flat.to ?? flat.recipient) as string | undefined;
  const name   = (flat.name ?? flat.title ?? flat.filename) as string | undefined;
  const query  = (flat.query ?? flat.q ?? flat.search) as string | undefined;

  if (ns === "gmail") {
    if (action.includes("send"))    return { sentenceOverride: (a, v) => to ? `${a} ${v} send an email to ${to}.` : `${a} ${v} send an email.` };
    if (action.includes("reply"))   return { sentenceOverride: (a, v) => `${a} ${v} reply to an email.` };
    if (action.includes("forward")) return { sentenceOverride: (a, v) => `${a} ${v} forward an email.` };
    if (action.includes("delete") || action.includes("trash")) return { sentenceOverride: (a, v) => `${a} ${v} delete an email.` };
    if (action.includes("search") || action.includes("list"))  return { sentenceOverride: (a, v) => query ? `${a} ${v} search emails for "${query}".` : `${a} ${v} list emails.` };
    if (action.includes("get") || action.includes("read") || action.includes("fetch")) return { sentenceOverride: (a, v) => `${a} ${v} read an email.` };
    return { objectWord: "an email", roles: {} };
  }

  if (ns === "gdrive") {
    if (action.includes("upload") || (action.includes("create") && !action.includes("folder")))
      return { sentenceOverride: (a, v) => name ? `${a} ${v} upload "${name}" to Google Drive.` : `${a} ${v} upload a file to Google Drive.` };
    if (action.includes("download") || action.includes("get") || action.includes("read"))
      return { sentenceOverride: (a, v) => name ? `${a} ${v} view "${name}" in Google Drive.` : `${a} ${v} view a file in Google Drive.` };
    if (action.includes("delete") || action.includes("trash")) return { sentenceOverride: (a, v) => `${a} ${v} delete a file from Google Drive.` };
    if (action.includes("share") || action.includes("permission"))  return { sentenceOverride: (a, v) => `${a} ${v} change sharing permissions for a file in Google Drive.` };
    if (action.includes("search") || action.includes("list") || action.includes("find"))
      return { sentenceOverride: (a, v) => query ? `${a} ${v} search Google Drive for "${query}".` : `${a} ${v} list files in Google Drive.` };
    return { objectWord: "a Google Drive file", roles: {} };
  }

  if (ns === "gdocs") {
    const title = (flat.title ?? flat.name) as string | undefined;
    if (action.includes("create")) return { sentenceOverride: (a, v) => title ? `${a} ${v} create a Google Doc titled "${title}".` : `${a} ${v} create a Google Doc.` };
    if (action.includes("get") || action.includes("read")) return { sentenceOverride: (a, v) => `${a} ${v} read a Google Doc.` };
    if (action.includes("update") || action.includes("append") || action.includes("insert")) return { sentenceOverride: (a, v) => `${a} ${v} update a Google Doc.` };
    return { objectWord: "a Google Doc", roles: {} };
  }

  if (ns === "gsheets") {
    const title = (flat.title ?? flat.name) as string | undefined;
    if (action.includes("create")) return { sentenceOverride: (a, v) => title ? `${a} ${v} create a Google Sheet titled "${title}".` : `${a} ${v} create a Google Sheet.` };
    if (action.includes("read") || action.includes("get")) return { sentenceOverride: (a, v) => `${a} ${v} read a Google Sheet.` };
    if (action.includes("update") || action.includes("append") || action.includes("write")) return { sentenceOverride: (a, v) => `${a} ${v} update a Google Sheet.` };
    return { objectWord: "a Google Sheet", roles: {} };
  }

  if (ns === "gcal") {
    return {
      objectWord: "a calendar event",
      roles: { identifier: (flat.summary ?? flat.title ?? flat.name) as string | undefined },
    };
  }

  return { objectWord: `a Google ${objectWordFromToolName(action)}`, roles: {} };
};

const emailAdapter: NamespaceAdapter = (toolName, _args, flat) => {
  const action  = toolName.replace(/^email\./, "");
  const rawTo   = flat.to ?? flat.recipient;
  const to      = Array.isArray(rawTo) ? renderList(rawTo) : rawTo ? String(rawTo) : undefined;
  const query   = (flat.query ?? flat.q ?? flat.subject) as string | undefined;

  if (action.includes("send"))    return { sentenceOverride: (a, v) => to ? `${a} ${v} send an email to ${to}.` : `${a} ${v} send an email.` };
  if (action.includes("reply"))   return { sentenceOverride: (a, v) => `${a} ${v} reply to an email.` };
  if (action.includes("forward")) return { sentenceOverride: (a, v) => `${a} ${v} forward an email.` };
  if (action.includes("delete") || action.includes("trash")) return { sentenceOverride: (a, v) => `${a} ${v} delete an email.` };
  if (action.includes("draft"))   return { sentenceOverride: (a, v) => `${a} ${v} create an email draft.` };
  if (action.includes("search") || action.includes("list")) return { sentenceOverride: (a, v) => query ? `${a} ${v} search emails for "${query}".` : `${a} ${v} list emails.` };
  if (action.includes("get") || action.includes("read") || action.includes("fetch")) return { sentenceOverride: (a, v) => `${a} ${v} read an email.` };
  return { objectWord: "an email", roles: { recipient: to } };
};

const crmAdapter: NamespaceAdapter = (toolName, _args, flat) => {
  const ns    = toolName.split(/[\._]/)[0];
  const rest  = toolName.replace(/^(hubspot|salesforce|crm|pipedrive)[\._]/, "");
  const name  = (flat.name ?? flat.first_name ?? flat.email) as string | undefined;
  const title = (flat.title ?? flat.name ?? flat.deal_name ?? flat.subject) as string | undefined;
  const query = (flat.query ?? flat.q ?? flat.search ?? flat.keyword) as string | undefined;

  if (rest.includes("contact") || rest.includes("person") || rest.includes("lead")) {
    if (rest.includes("create") || rest.includes("add") || rest.includes("new"))
      return { sentenceOverride: (a, v) => name ? `${a} ${v} create a contact named ${name}.` : `${a} ${v} create a contact.` };
    if (rest.includes("update") || rest.includes("edit"))   return { sentenceOverride: (a, v) => `${a} ${v} update a contact.` };
    if (rest.includes("get") || rest.includes("view") || rest.includes("read") || rest.includes("fetch")) return { sentenceOverride: (a, v) => `${a} ${v} view a contact.` };
    if (rest.includes("search") || rest.includes("find") || rest.includes("list"))
      return { sentenceOverride: (a, v) => query ? `${a} ${v} search contacts for "${query}".` : `${a} ${v} list contacts.` };
    if (rest.includes("delete") || rest.includes("remove")) return { sentenceOverride: (a, v) => `${a} ${v} delete a contact.` };
  }

  if (rest.includes("deal") || rest.includes("opportunity")) {
    if (rest.includes("create") || rest.includes("add"))    return { sentenceOverride: (a, v) => title ? `${a} ${v} create a deal titled "${title}".` : `${a} ${v} create a deal.` };
    if (rest.includes("update") || rest.includes("edit"))   return { sentenceOverride: (a, v) => `${a} ${v} update a deal.` };
    if (rest.includes("get") || rest.includes("view"))      return { sentenceOverride: (a, v) => `${a} ${v} view a deal.` };
  }

  if (rest.includes("note") || rest.includes("log_activity") || rest.includes("activity"))
    return { sentenceOverride: (a, v) => `${a} ${v} log a note.` };
  if (rest.includes("log_call") || rest.includes("call_log") || (rest.includes("log") && rest.includes("call")))
    return { sentenceOverride: (a, v) => `${a} ${v} log a call.` };
  if (rest.includes("send_email") || (rest.includes("email") && rest.includes("send")))
    return { sentenceOverride: (a, v) => `${a} ${v} send an email via CRM.` };
  if (rest.includes("task"))
    return { sentenceOverride: (a, v) => title ? `${a} ${v} create a CRM task titled "${title}".` : `${a} ${v} create a CRM task.` };

  return { objectWord: `a ${ns} record`, roles: {} };
};

const desktopCommanderAdapter: NamespaceAdapter = (toolName, _args, flat) => {
  const action = toolName.replace(/^(desktop|desktopcommander)[\._]/, "");
  const cmd  = (flat.command ?? flat.cmd) as string | undefined;
  const cwd  = flat.cwd as string | undefined;
  const cwdStr = cwd ? ` in ${truncatePath(cwd)}` : "";

  if (["execute_command", "run_command", "bash", "shell", "run_script"].includes(action)) {
    return {
      sentenceOverride: (actor, verb) =>
        cmd
          ? `${actor} ${verb} run the command: \`${truncate(cmd, 60)}\`${cwdStr}.`
          : `${actor} ${verb} run a shell command${cwdStr}.`,
    };
  }
  if (action === "edit_block") {
    return { objectWord: "a file block", roles: { location: flat.path as string | undefined } };
  }
  if (action === "search_code") {
    return { objectWord: "code", roles: { query: (flat.pattern ?? flat.query) as string | undefined } };
  }
  return null;
};

const fonosterAdapter: NamespaceAdapter = (toolName, _args, flat) => {
  const action = toolName.replace(/^fonoster[\._]/, "");
  const to  = (flat.to ?? flat.number ?? flat.phone) as string | undefined;
  const msg = (flat.message ?? flat.body ?? flat.text) as string | undefined;

  if (action.includes("call") && !action.includes("list") && !action.includes("get")) {
    return {
      sentenceOverride: (actor, verb) =>
        to
          ? `${actor} ${verb} make a phone call to ${to}.`
          : `${actor} ${verb} make a phone call.`,
    };
  }
  if (action.includes("hangup") || action.includes("hang_up") || action.includes("end_call")) {
    return { sentenceOverride: (actor, verb) => `${actor} ${verb} hang up a phone call.` };
  }
  if (action.includes("sms") || (action.includes("send") && action.includes("message"))) {
    return {
      sentenceOverride: (actor, verb) =>
        to
          ? `${actor} ${verb} send a text message to ${to}.`
          : `${actor} ${verb} send a text message.`,
    };
  }
  const noun = action.replace(/^(list|get)_?/, "").replace(/_/g, " ") || "record";
  return { objectWord: `a Fonoster ${noun}`, roles: {} };
};

const whatsappAdapter: NamespaceAdapter = (toolName, _args, flat) => {
  const action = toolName.replace(/^whatsapp[\._]/, "");
  const rawTo = flat.to ?? flat.phone ?? flat.chat_id ?? flat.recipient;
  const to  = Array.isArray(rawTo) ? renderList(rawTo) : rawTo ? String(rawTo) : undefined;
  const msg = (flat.message ?? flat.text ?? flat.body) as string | undefined;
  const name = (flat.name ?? flat.subject) as string | undefined;

  if (action.includes("get") || action.includes("read") || action.includes("list") || action.includes("fetch")) {
    return {
      sentenceOverride: (actor, verb) =>
        to
          ? `${actor} ${verb} read WhatsApp messages from ${to}.`
          : `${actor} ${verb} read WhatsApp messages.`,
    };
  }
  if (action.includes("send") || action.includes("message")) {
    const mediaType = action.includes("image") ? "image"
      : action.includes("video") ? "video"
      : action.includes("file")  ? "file"
      : action.includes("audio") ? "audio"
      : null;
    if (mediaType) {
      return {
        sentenceOverride: (actor, verb) =>
          to
            ? `${actor} ${verb} send a WhatsApp ${mediaType} to ${to}.`
            : `${actor} ${verb} send a WhatsApp ${mediaType}.`,
      };
    }
    return {
      sentenceOverride: (actor, verb) =>
        to && msg
          ? `${actor} ${verb} send a WhatsApp message to ${to}: "${truncate(msg, 40)}".`
          : to
            ? `${actor} ${verb} send a WhatsApp message to ${to}.`
            : `${actor} ${verb} send a WhatsApp message.`,
    };
  }
  if (action.includes("group")) {
    return {
      sentenceOverride: (actor, verb) =>
        name
          ? `${actor} ${verb} create a WhatsApp group called "${name}".`
          : `${actor} ${verb} create a WhatsApp group.`,
    };
  }
  return { objectWord: "a WhatsApp message", roles: { recipient: to } };
};

const figmaAdapter: NamespaceAdapter = (toolName, _args, flat) => {
  const action  = toolName.replace(/^figma[\._]/, "");
  const name    = (flat.name ?? flat.title) as string | undefined;
  const fileKey = flat.file_key as string | undefined;
  const format  = flat.format as string | undefined;
  const msg     = flat.message as string | undefined;

  if (action === "get_file" || action === "get_file_nodes") {
    return {
      sentenceOverride: (actor, verb) =>
        fileKey
          ? `${actor} ${verb} view a Figma file (${fileKey}).`
          : `${actor} ${verb} view a Figma file.`,
    };
  }
  if (action.includes("create")) {
    const type = action.replace(/^create_?/, "").replace(/_/g, " ") || "component";
    return {
      sentenceOverride: (actor, verb) =>
        name
          ? `${actor} ${verb} create a Figma ${type} called "${name}".`
          : `${actor} ${verb} create a Figma ${type}.`,
    };
  }
  if (action.includes("delete") || action.includes("remove")) {
    return {
      sentenceOverride: (actor, verb) =>
        name
          ? `${actor} ${verb} delete Figma component "${name}".`
          : `${actor} ${verb} delete a Figma component.`,
    };
  }
  if (action.includes("update") || action.includes("set") || action.includes("modify")) {
    return {
      sentenceOverride: (actor, verb) =>
        name
          ? `${actor} ${verb} update Figma component "${name}".`
          : `${actor} ${verb} update a Figma component.`,
    };
  }
  if (action.includes("export")) {
    return {
      sentenceOverride: (actor, verb) =>
        format
          ? `${actor} ${verb} export a Figma component as ${format}.`
          : `${actor} ${verb} export a Figma component.`,
    };
  }
  if (action.includes("comment")) {
    return {
      sentenceOverride: (actor, verb) =>
        msg
          ? `${actor} ${verb} add a comment to Figma: "${truncate(msg, 40)}".`
          : `${actor} ${verb} add a comment to Figma.`,
    };
  }
  const noun = action.replace(/^(get|list|search)_?/, "").replace(/_/g, " ") || "component";
  return { objectWord: `Figma ${noun}`, roles: {} };
};

const atlassianAdapter: NamespaceAdapter = (toolName, _args, flat) => {
  const ns     = toolName.split(/[\._]/)[0];
  const action = toolName.replace(/^(jira|confluence|atlassian)[\._]/, "");
  const title  = (flat.summary ?? flat.title ?? flat.name ?? flat.subject) as string | undefined;
  const key    = (flat.issue_key ?? flat.key ?? flat.id) as string | undefined;
  const project = (flat.project ?? flat.project_key) as string | undefined;
  const space  = (flat.space ?? flat.space_key) as string | undefined;
  const status = (flat.status ?? flat.transition) as string | undefined;

  if (ns === "jira" || action.includes("issue") || action.includes("ticket")) {
    if (action.includes("comment")) {
      return {
        sentenceOverride: (actor, verb) =>
          key
            ? `${actor} ${verb} add a comment to Jira issue ${key}.`
            : `${actor} ${verb} add a comment to a Jira issue.`,
      };
    }
    if (action.includes("create") || action.includes("add")) {
      const type = String(flat.issue_type ?? flat.type ?? "issue");
      const where = project ? ` in ${project}` : "";
      return {
        sentenceOverride: (actor, verb) =>
          title
            ? `${actor} ${verb} create a Jira ${type} titled "${title}"${where}.`
            : `${actor} ${verb} create a Jira ${type}${where}.`,
      };
    }
    if (action.includes("transition") || action.includes("move") || (action.includes("update") && action.includes("status"))) {
      const issue = key ? ` ${key}` : "";
      return {
        sentenceOverride: (actor, verb) =>
          status
            ? `${actor} ${verb} move Jira issue${issue} to "${status}".`
            : `${actor} ${verb} update the status of Jira issue${issue}.`,
      };
    }
    if (action.includes("delete")) {
      return {
        sentenceOverride: (actor, verb) =>
          key
            ? `${actor} ${verb} delete Jira issue ${key}.`
            : `${actor} ${verb} delete a Jira issue.`,
      };
    }
    if (action.includes("update") || action.includes("edit")) {
      return {
        sentenceOverride: (actor, verb) =>
          key
            ? `${actor} ${verb} update Jira issue ${key}.`
            : `${actor} ${verb} update a Jira issue.`,
      };
    }
    if (action.includes("search") || action.includes("list")) {
      return { objectWord: "Jira issues", roles: { query: flat.query as string | undefined } };
    }
    return { objectWord: "a Jira issue", roles: { identifier: title ?? key } };
  }

  if (ns === "confluence" || action.includes("page")) {
    if (action.includes("create")) {
      const where = space ? ` in ${space}` : "";
      return {
        sentenceOverride: (actor, verb) =>
          title
            ? `${actor} ${verb} create a Confluence page titled "${title}"${where}.`
            : `${actor} ${verb} create a Confluence page${where}.`,
      };
    }
    if (action.includes("update") || action.includes("edit")) {
      return {
        sentenceOverride: (actor, verb) =>
          title
            ? `${actor} ${verb} update the Confluence page "${title}".`
            : `${actor} ${verb} update a Confluence page.`,
      };
    }
    if (action.includes("delete")) {
      return {
        sentenceOverride: (actor, verb) =>
          title
            ? `${actor} ${verb} delete the Confluence page "${title}".`
            : `${actor} ${verb} delete a Confluence page.`,
      };
    }
    return { objectWord: "a Confluence page", roles: { identifier: title } };
  }

  return { objectWord: `an Atlassian ${objectWordFromToolName(action)}`, roles: {} };
};

const workflowAdapter: NamespaceAdapter = (toolName, _args, flat) => {
  const ns     = toolName.split(/[\._]/)[0]; // n8n, pipedream, trigger
  const action = toolName.replace(/^(n8n|pipedream|trigger)[\._]/, "");
  const name   = (flat.name ?? flat.workflow_name ?? flat.workflow_id ?? flat.id) as string | undefined;
  const nsLabel = ns === "n8n" ? "n8n" : ns === "pipedream" ? "Pipedream" : "Trigger.dev";

  if (action.includes("execute") || action.includes("trigger") || action.includes("run") || action.includes("start")) {
    return {
      sentenceOverride: (actor, verb) =>
        name
          ? `${actor} ${verb} trigger the "${name}" workflow in ${nsLabel}.`
          : `${actor} ${verb} trigger a workflow in ${nsLabel}.`,
    };
  }
  if (action.includes("stop") || action.includes("cancel") || action.includes("disable")) {
    return {
      sentenceOverride: (actor, verb) =>
        name
          ? `${actor} ${verb} stop the "${name}" workflow in ${nsLabel}.`
          : `${actor} ${verb} stop a workflow in ${nsLabel}.`,
    };
  }
  if (action.includes("list") || action.includes("get")) {
    return { objectWord: `${nsLabel} workflows`, roles: {} };
  }
  return { objectWord: `a ${nsLabel} workflow`, roles: {} };
};

const inboxZeroAdapter: NamespaceAdapter = (toolName, _args, flat) => {
  const action = toolName.replace(/^(inbox|inboxzero|inbox_zero)[\._]/, "");
  const sender = (flat.sender ?? flat.from ?? flat.email) as string | undefined;
  const query  = (flat.query ?? flat.filter ?? flat.label) as string | undefined;

  if (action.includes("unsubscribe")) {
    return {
      sentenceOverride: (actor, verb) =>
        sender
          ? `${actor} ${verb} unsubscribe from emails from ${sender}.`
          : `${actor} ${verb} unsubscribe from a mailing list.`,
    };
  }
  if (action.includes("bulk") && action.includes("archive")) {
    return {
      sentenceOverride: (actor, verb) =>
        query
          ? `${actor} ${verb} archive all emails matching "${query}".`
          : `${actor} ${verb} bulk archive emails.`,
    };
  }
  if (action.includes("archive")) {
    return { sentenceOverride: (actor, verb) => `${actor} ${verb} archive an email.` };
  }
  if (action.includes("delete") || action.includes("trash")) {
    return { sentenceOverride: (actor, verb) => `${actor} ${verb} delete an email.` };
  }
  if (action.includes("mark_read") || action.includes("read")) {
    return { sentenceOverride: (actor, verb) => `${actor} ${verb} mark an email as read.` };
  }
  if (action.includes("label") || action.includes("tag")) {
    return { sentenceOverride: (actor, verb) => `${actor} ${verb} label an email.` };
  }
  if (action.includes("list") || action.includes("get") || action.includes("search")) {
    return {
      sentenceOverride: (actor, verb) =>
        query
          ? `${actor} ${verb} search emails for "${query}".`
          : `${actor} ${verb} list emails.`,
    };
  }
  return { objectWord: "an email", roles: {} };
};

const windowsAdapter: NamespaceAdapter = (toolName, _args, flat) => {
  const action = toolName.replace(/^windows[\._]/, "");
  const cmd    = (flat.command ?? flat.script ?? flat.cmd) as string | undefined;
  const app    = (flat.application ?? flat.app ?? flat.name) as string | undefined;
  const text   = flat.text as string | undefined;
  const element = flat.element as string | undefined;

  if (action.includes("powershell") || action.includes("ps")) {
    return {
      sentenceOverride: (actor, verb) =>
        cmd
          ? `${actor} ${verb} run a PowerShell script: \`${truncate(cmd, 60)}\`.`
          : `${actor} ${verb} run a PowerShell script.`,
    };
  }
  if (action.includes("command") || action.includes("run") || action.includes("execute") || action.includes("shell")) {
    return {
      sentenceOverride: (actor, verb) =>
        cmd
          ? `${actor} ${verb} run the command: \`${truncate(cmd, 60)}\`.`
          : `${actor} ${verb} run a shell command.`,
    };
  }
  if (action.includes("open") || action.includes("launch")) {
    return {
      sentenceOverride: (actor, verb) =>
        app
          ? `${actor} ${verb} open ${app}.`
          : `${actor} ${verb} open an application.`,
    };
  }
  if (action.includes("type") || action.includes("keyboard")) {
    return {
      sentenceOverride: (actor, verb) =>
        text
          ? `${actor} ${verb} type "${truncate(text, 40)}" on screen.`
          : `${actor} ${verb} type text on screen.`,
    };
  }
  if (action.includes("click")) {
    return {
      sentenceOverride: (actor, verb) =>
        element
          ? `${actor} ${verb} click "${element}" on screen.`
          : `${actor} ${verb} click an element on screen.`,
    };
  }
  if (action.includes("screenshot")) {
    return { sentenceOverride: (actor, verb) => `${actor} ${verb} take a screenshot.` };
  }
  return { objectWord: `a Windows ${objectWordFromToolName(action)}`, roles: {} };
};

const gitAdapter: NamespaceAdapter = (toolName, _args, flat) => {
  const action = toolName.replace(/^git[\._]/, "");
  const branch = (flat.branch ?? flat.ref ?? flat.name) as string | undefined;
  const remote = (flat.remote ?? flat.origin) as string | undefined;
  const msg    = (flat.message ?? flat.msg) as string | undefined;
  const files  = flat.files as unknown;

  if (action === "commit") {
    return {
      sentenceOverride: (actor, verb) =>
        msg
          ? `${actor} ${verb} commit "${truncate(msg, 60)}" to git.`
          : `${actor} ${verb} commit changes to git.`,
    };
  }
  if (action === "push") {
    const dest = remote && branch ? `${remote}/${branch}` : branch ?? remote;
    return {
      sentenceOverride: (actor, verb) =>
        dest
          ? `${actor} ${verb} push commits to ${dest}.`
          : `${actor} ${verb} push commits to the remote.`,
    };
  }
  if (action === "pull" || action === "fetch") {
    const src = remote && branch ? `${remote}/${branch}` : branch ?? remote;
    return {
      sentenceOverride: (actor, verb) =>
        src
          ? `${actor} ${verb} pull changes from ${src}.`
          : `${actor} ${verb} pull changes from the remote.`,
    };
  }
  if (action === "merge") {
    return {
      sentenceOverride: (actor, verb) =>
        branch
          ? `${actor} ${verb} merge branch "${branch}".`
          : `${actor} ${verb} merge a branch.`,
    };
  }
  if (action === "rebase") {
    return {
      sentenceOverride: (actor, verb) =>
        branch
          ? `${actor} ${verb} rebase onto "${branch}".`
          : `${actor} ${verb} rebase the current branch.`,
    };
  }
  if (action === "checkout" || action === "switch") {
    return {
      sentenceOverride: (actor, verb) =>
        branch
          ? `${actor} ${verb} switch to branch "${branch}".`
          : `${actor} ${verb} switch branches.`,
    };
  }
  if (action === "create_branch" || action === "branch") {
    return {
      sentenceOverride: (actor, verb) =>
        branch
          ? `${actor} ${verb} create git branch "${branch}".`
          : `${actor} ${verb} create a git branch.`,
    };
  }
  if (action === "delete_branch") {
    return {
      sentenceOverride: (actor, verb) =>
        branch
          ? `${actor} ${verb} delete git branch "${branch}".`
          : `${actor} ${verb} delete a git branch.`,
    };
  }
  if (action === "reset" || action === "revert") {
    return { sentenceOverride: (actor, verb) => `${actor} ${verb} reset git changes.` };
  }
  if (action === "status") {
    return { sentenceOverride: (actor, verb) => `${actor} ${verb} check git status.` };
  }
  if (action === "log" || action === "history") {
    return { sentenceOverride: (actor, verb) => `${actor} ${verb} view git history.` };
  }
  if (action === "diff") {
    return { sentenceOverride: (actor, verb) => `${actor} ${verb} view git changes.` };
  }
  if (action === "add" || action === "stage") {
    const fileStr = Array.isArray(files) ? renderList(files as unknown[]) : undefined;
    return {
      sentenceOverride: (actor, verb) =>
        fileStr
          ? `${actor} ${verb} stage ${fileStr} for commit.`
          : `${actor} ${verb} stage files for commit.`,
    };
  }
  if (action === "stash") {
    return { sentenceOverride: (actor, verb) => `${actor} ${verb} stash uncommitted changes.` };
  }
  if (action === "clone") {
    const url = (flat.url ?? flat.repo) as string | undefined;
    return {
      sentenceOverride: (actor, verb) =>
        url
          ? `${actor} ${verb} clone repository ${url}.`
          : `${actor} ${verb} clone a repository.`,
    };
  }
  return { objectWord: `a git ${objectWordFromToolName(action)}`, roles: {} };
};

const NAMESPACE_ADAPTERS: Record<string, NamespaceAdapter> = {
  github:      githubAdapter,
  notion:      notionAdapter,
  slack:       slackAdapter,
  ha:          haAdapter,
  calendar:    calendarAdapter,
  browser:     browserAdapter,
  filesystem:  filesystemAdapter,
  fs:          filesystemAdapter,
  gmail:       googleAdapter,
  gdrive:      googleAdapter,
  gdocs:       googleAdapter,
  gsheets:     googleAdapter,
  gcal:        googleAdapter,
  google:      googleAdapter,
  email:       emailAdapter,
  hubspot:     crmAdapter,
  salesforce:  crmAdapter,
  crm:         crmAdapter,
  pipedrive:   crmAdapter,
  desktop:     desktopCommanderAdapter,
  fonoster:    fonosterAdapter,
  whatsapp:    whatsappAdapter,
  figma:       figmaAdapter,
  jira:        atlassianAdapter,
  confluence:  atlassianAdapter,
  atlassian:   atlassianAdapter,
  linear:      atlassianAdapter,
  n8n:         workflowAdapter,
  pipedream:   workflowAdapter,
  trigger:     workflowAdapter,
  inbox:       inboxZeroAdapter,
  windows:     windowsAdapter,
  git:         gitAdapter,
};

// ---------------------------------------------------------------------------
// Exact overrides
// ---------------------------------------------------------------------------

type ExactOverride = (args: Record<string, unknown>, actor: string, verb: string) => string;

const EXACT_OVERRIDES: Record<string, ExactOverride> = {
  "slack.archive_channel": (args, actor, verb) =>
    `${actor} ${verb} archive Slack channel ${args.channel ?? "unknown"}.`,

  "ha.restart": (_args, actor, verb) =>
    `${actor} ${verb} restart the Home Assistant instance.`,

  "github.delete_repository": (args, actor, verb) => {
    const repo = args.owner && args.repo
      ? `${args.owner}/${args.repo}`
      : String(args.repo ?? "a repository");
    return `${actor} ${verb} permanently delete the repository ${repo}.`;
  },

  "github.fork_repository": (args, actor, verb) => {
    const repo = args.owner && args.repo
      ? `${args.owner}/${args.repo}`
      : args.repo ? String(args.repo) : undefined;
    return repo
      ? `${actor} ${verb} fork ${repo} (create a personal copy of the repository).`
      : `${actor} ${verb} fork a repository (create a personal copy).`;
  },

  "execute_command": (args, actor, verb) => {
    const cmd = (args.command ?? args.cmd) as string | undefined;
    const cwd = args.cwd as string | undefined;
    const cwdStr = cwd ? ` in ${truncatePath(String(cwd))}` : "";
    return cmd
      ? `${actor} ${verb} run the command: \`${truncate(String(cmd), 60)}\`${cwdStr}.`
      : `${actor} ${verb} run a shell command${cwdStr}.`;
  },

  "run_command": (args, actor, verb) => {
    const cmd = (args.command ?? args.cmd) as string | undefined;
    const cwd = args.cwd as string | undefined;
    const cwdStr = cwd ? ` in ${truncatePath(String(cwd))}` : "";
    return cmd
      ? `${actor} ${verb} run the command: \`${truncate(String(cmd), 60)}\`${cwdStr}.`
      : `${actor} ${verb} run a shell command${cwdStr}.`;
  },

  "move_file": (args, actor, verb) => {
    const src = args.source as string | undefined;
    const dst = args.destination as string | undefined;
    if (src && dst) return `${actor} ${verb} move ${src} to ${dst}.`;
    if (src)        return `${actor} ${verb} move ${src}.`;
    return `${actor} ${verb} move a file.`;
  },
};

// ---------------------------------------------------------------------------
// Fallback helpers
// ---------------------------------------------------------------------------

/**
 * Extract the most human-readable arg value for the fallback sentence.
 * Prefers URLs, queries, names, and paths over internal IDs.
 */
function bestArgSummary(args: Record<string, unknown>): string | undefined {
  const flat = flattenArgs(args);
  const priorityKeys = ["url", "query", "name", "title", "subject", "text", "path", "label", "keyword", "input"];
  for (const key of priorityKeys) {
    const val = flat[key];
    if (val && typeof val === "string" && val.length > 0 && val.length < 200) {
      return truncate(val, 60);
    }
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Main summarizer
// ---------------------------------------------------------------------------

export function summarizeToolEvent(event: ToolEvent): SummaryResult {
  const actor = resolveActor(event.actor);
  const verb  = verbPhrase(event.policyStatus ?? "unknown");
  const args  = event.arguments ?? {};
  const flat  = flattenArgs(args);

  // --- Tier 1: Exact override ---
  const exactFn = EXACT_OVERRIDES[event.name];
  if (exactFn) {
    return { sentence: exactFn(args, actor, verb), tier: "exact" };
  }

  // --- Tier 2: Namespace adapter ---
  const ns = event.name.split(/[\._]/)[0];
  const adapterFn = NAMESPACE_ADAPTERS[ns];

  if (adapterFn) {
    const result = adapterFn(event.name, args, flat);
    if (result) {
      const action      = classifyAction(event.name);
      const objWord     = result.objectWord ?? objectWordFromToolName(event.name);
      const baseRoles   = inferRoles(args);
      const mergedRoles = { ...baseRoles, ...(result.roles ?? {}) };
      const raw         = result.sentenceOverride;
      const sentence    = raw == null
        ? renderTemplate(action, mergedRoles, actor, verb, objWord)
        : typeof raw === "function"
          ? raw(actor, verb)
          : raw;
      return { sentence, tier: "adapter" };
    }
  }

  // --- Tier 3: Generic engine ---
  const action  = classifyAction(event.name);
  const objWord = objectWordFromToolName(event.name);
  const roles   = inferRoles(args);

  if (action !== "unknown" && Object.values(roles).some(Boolean)) {
    return { sentence: renderTemplate(action, roles, actor, verb, objWord), tier: "generic" };
  }

  // --- Tier 4: Parsed tool name only ---
  if (action !== "unknown") {
    return { sentence: `${actor} ${verb} ${action} ${objWord}.`, tier: "fallback" };
  }

  // --- Tier 5: Humanized tool name + best arg ---
  const humanName = event.name.replace(/[._-]/g, " ");
  const bestArg   = bestArgSummary(args);
  return {
    sentence: bestArg
      ? `${actor} ${verb} use "${humanName}" (${bestArg}).`
      : `${actor} ${verb} use "${humanName}".`,
    tier: "fallback",
  };
}
