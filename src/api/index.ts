import fs from "fs";
import os from "os";
import path from "path";
import express from "express";
import { getDb, refreshDb } from "../db/index.js";
import { getSessionBudgetController } from "../hooks/loader.js";
import { getActiveSessionId } from "../proxy/index.js";
import {
  listClaudeDesktopServers,
  isWrapped,
  wrapEntry,
  unwrappedCommand,
  unwrappedArgs,
  addClaudeDesktopServer,
  type McpServerEntry,
} from "../config/index.js";
import { CONNECTOR_MANIFEST, lookupCatalog } from "../catalog/index.js";

/** Returns true if `consentry hook` is wired into ~/.claude/settings.json PreToolUse hooks. */
function isHookRegistered(): boolean {
  try {
    const raw = fs.readFileSync(path.join(os.homedir(), ".claude", "settings.json"), "utf8");
    const settings = JSON.parse(raw) as Record<string, unknown>;
    const groups = (settings?.hooks as Record<string, unknown>)?.PreToolUse as unknown[];
    if (!Array.isArray(groups)) return false;
    return groups.some((group: unknown) => {
      const hooks = (group as Record<string, unknown>)?.hooks as unknown[];
      return Array.isArray(hooks) && hooks.some((h: unknown) =>
        typeof (h as Record<string, unknown>)?.command === "string" &&
        ((h as Record<string, unknown>).command as string).includes("consentry")
      );
    });
  } catch {
    return false;
  }
}

const API_PORT = 9100;

export function startApi(): void {
  const app = express();
  app.use(express.json());

  // Returns all consent requests waiting for a human decision
  app.get("/api/consent/pending", (_req, res) => {
    refreshDb();
    const records = getDb()
      .prepare(
        `SELECT * FROM consent_records
         WHERE status = 'pending'
         ORDER BY created_at ASC`,
      )
      .all();
    res.json(records);
  });

  // Approve a pending consent request; scope controls how long approval lasts
  app.post("/api/consent/:id/approve", (req, res) => {
    refreshDb();
    const { id } = req.params;
    const { scope } = req.body as { scope?: string };
    const resolvedScope = scope === "session" ? "session" : "once";

    const info = getDb()
      .prepare(
        `UPDATE consent_records
         SET status = 'approved', scope = ?, resolved_by = 'api', resolved_at = datetime('now')
         WHERE id = ? AND status = 'pending'`,
      )
      .run(resolvedScope, id);

    if (info.changes === 0) {
      res
        .status(404)
        .json({ error: "Consent record not found or already resolved" });
      return;
    }
    res.json({ id, status: "approved", scope: resolvedScope });
  });

  // Deny a pending consent request; the proxy will hard-block future retries
  app.post("/api/consent/:id/deny", (req, res) => {
    refreshDb();
    const { id } = req.params;

    const info = getDb()
      .prepare(
        `UPDATE consent_records
         SET status = 'denied', resolved_by = 'api', resolved_at = datetime('now')
         WHERE id = ? AND status = 'pending'`,
      )
      .run(id);

    if (info.changes === 0) {
      res
        .status(404)
        .json({ error: "Consent record not found or already resolved" });
      return;
    }
    res.json({ id, status: "denied" });
  });

  // Returns all sessions (session tracking is wired up in a later step)
  app.get("/api/sessions", (_req, res) => {
    const sessions = getDb()
      .prepare(`SELECT * FROM sessions ORDER BY start_time DESC`)
      .all();
    res.json(sessions);
  });

  // Returns all decision events for a given session, each with a nested rules array
  app.get("/api/events/:session_id", (req, res) => {
    const { session_id } = req.params;
    const db = getDb();

    const events = db
      .prepare(`SELECT * FROM decision_events WHERE session_id = ? ORDER BY timestamp ASC`)
      .all(session_id) as Record<string, unknown>[];

    if (events.length === 0) {
      res.json([]);
      return;
    }

    // Fetch all rules for these events in one query, then join in JS
    const placeholders = events.map(() => "?").join(",");
    const eventIds = events.map((e) => e.id as string);
    const allRules = db
      .prepare(`SELECT * FROM decision_event_rules WHERE decision_event_id IN (${placeholders}) ORDER BY rowid ASC`)
      .all(...eventIds) as Record<string, unknown>[];

    const rulesByEventId = new Map<string, Record<string, unknown>[]>();
    for (const rule of allRules) {
      const eid = rule.decision_event_id as string;
      if (!rulesByEventId.has(eid)) rulesByEventId.set(eid, []);
      rulesByEventId.get(eid)!.push(rule);
    }

    const enriched = events.map((e) => ({
      ...e,
      rules: rulesByEventId.get(e.id as string) ?? [],
    }));

    res.json(enriched);
  });

  // Returns just the rules for a single event — useful for the detail panel
  app.get("/api/event/:event_id/rules", (req, res) => {
    const { event_id } = req.params;
    const rules = getDb()
      .prepare(`SELECT * FROM decision_event_rules WHERE decision_event_id = ? ORDER BY rowid ASC`)
      .all(event_id);
    res.json(rules);
  });

  // ─── Session budget ──────────────────────────────────────────────────────────

  // Returns the current session budget status (count, max, percentage).
  // Returns 404 if the session budget hook is not enabled.
  app.get("/api/budget/status", (_req, res) => {
    const controller = getSessionBudgetController();
    if (!controller) {
      res.status(404).json({ error: "Session budget hook is not enabled" });
      return;
    }
    const sessionId = getActiveSessionId();
    res.json(controller.getStatus(sessionId));
  });

  // Extends the session budget for the current session.
  // Body: { "amount": <positive integer, max 500> }
  // Returns the new max on success.
  app.post("/api/budget/extend", (req, res) => {
    const controller = getSessionBudgetController();
    if (!controller) {
      res.status(404).json({ error: "Session budget hook is not enabled" });
      return;
    }

    const { amount } = req.body as { amount?: unknown };

    if (amount === undefined || amount === null) {
      res.status(400).json({ error: "Missing required field: amount" });
      return;
    }

    const parsed = Number(amount);
    if (!Number.isFinite(parsed)) {
      res.status(400).json({ error: "Amount must be a number" });
      return;
    }

    const sessionId = getActiveSessionId();
    const result = controller.extend(sessionId, parsed);

    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    res.json({ newMax: result.newMax, sessionId });
  });

  // ─── Dashboard read endpoints ────────────────────────────────────────────────

  // Distinct agents seen in sessions
  app.get("/api/agents", (_req, res) => {
    refreshDb();
    const agents = getDb()
      .prepare(
        `SELECT DISTINCT agent_id as id, agent_name as name
         FROM sessions
         WHERE agent_id IS NOT NULL AND agent_name IS NOT NULL
         ORDER BY agent_name`,
      )
      .all();
    res.json(agents);
  });

  // All known MCP servers, merged with live config to compute `protected`
  app.get("/api/servers", (_req, res) => {
    refreshDb();
    const rows = getDb()
      .prepare(
        `SELECT
           s.id, s.name, s.command, s.args,
           s.source, s.registry_identifier,
           s.last_scanned,
           COUNT(de.id) AS call_count
         FROM servers s
         LEFT JOIN decision_events de ON de.server_id = s.id
         GROUP BY s.id
         ORDER BY s.name`,
      )
      .all() as Record<string, unknown>[];

    let configMap: Record<string, McpServerEntry> = {};
    try { configMap = listClaudeDesktopServers(); } catch { /* daemon not running or no config */ }

    // One entry per config key — deduplicate by name, keeping highest call_count row.
    const seen = new Set<string>();
    const mapped = rows
      .filter((s) => {
        const name = s.name as string;
        if (!configMap[name]) return false;
        if (seen.has(name)) return false;
        seen.add(name);
        return true;
      })
      .map((s) => {
        let args: string[] = [];
        try { args = JSON.parse((s.args as string) || "[]"); } catch { /* ignore */ }
        const configEntry = configMap[s.name as string];
        const isProtected = configEntry ? isWrapped(configEntry) : false;
        // If wrapped, expose the original (unwrapped) command for display
        const displayCommand = configEntry && isWrapped(configEntry)
          ? (unwrappedCommand(configEntry) ?? (s.command as string))
          : (s.command as string);
        const displayArgs = configEntry && isWrapped(configEntry)
          ? unwrappedArgs(configEntry)
          : args;

        return {
          id: s.id,
          name: s.name,
          command: displayCommand,
          args: displayArgs,
          source: (s.source as string) || "manual",
          registry_identifier: s.registry_identifier ?? null,
          protected: isProtected,
          last_scanned: s.last_scanned ?? null,
          call_count: Number(s.call_count ?? 0),
        };
      });
    res.json(mapped);
  });

  // Wrap a server with the Consentry proxy
  app.post("/api/servers/:name/wrap", (req, res) => {
    const { name } = req.params;
    let configMap: Record<string, McpServerEntry>;
    try { configMap = listClaudeDesktopServers(); } catch {
      res.status(503).json({ error: "Could not read Claude Desktop config" });
      return;
    }
    const entry = configMap[name];
    if (!entry) { res.status(404).json({ error: "Server not found" }); return; }
    if (isWrapped(entry)) { res.status(400).json({ error: "Already protected" }); return; }
    const wrapped = wrapEntry(entry);
    addClaudeDesktopServer(name, wrapped);
    res.json({ protected: true, restartRequired: true });
  });

  // Unwrap a server from the Consentry proxy
  app.post("/api/servers/:name/unwrap", (req, res) => {
    const { name } = req.params;
    let configMap: Record<string, McpServerEntry>;
    try { configMap = listClaudeDesktopServers(); } catch {
      res.status(503).json({ error: "Could not read Claude Desktop config" });
      return;
    }
    const entry = configMap[name];
    if (!entry) { res.status(404).json({ error: "Server not found" }); return; }
    if (!isWrapped(entry)) { res.status(400).json({ error: "Not protected" }); return; }
    const bare: McpServerEntry = {
      command: unwrappedCommand(entry)!,
      args: unwrappedArgs(entry),
      ...(entry.env ? { env: entry.env } : {}),
    };
    addClaudeDesktopServer(name, bare);
    res.json({ protected: false, restartRequired: true });
  });

  // Remote connectors from the hardcoded catalog, enriched with hook status
  app.get("/api/connectors", (_req, res) => {
    const hookActive = isHookRegistered();
    const connectors = CONNECTOR_MANIFEST.map(({ id, displayName, description, tools }) => ({
      id,
      displayName,
      description,
      type: "remote" as const,
      hookActive,
      tools: tools.map((name) => {
        const entry = lookupCatalog(name);
        return {
          name,
          riskType: entry?.riskType ?? "unknown",
          riskSubtype: entry?.riskSubtype ?? "unknown",
          description: entry?.description ?? "",
        };
      }),
    }));
    res.json(connectors);
  });

  // Most recent active policy, flattened for the dashboard
  app.get("/api/policy", (_req, res) => {
    refreshDb();
    const row = getDb()
      .prepare(`SELECT * FROM policies ORDER BY created_at DESC LIMIT 1`)
      .get() as Record<string, unknown> | undefined;

    let policyJson: Record<string, unknown> = {};
    if (row?.policy_json) {
      try { policyJson = JSON.parse(row.policy_json as string); } catch { /* ignore */ }
    }

    res.json({
      id: row?.id ?? "default",
      name: "Default Policy",
      preset: row?.preset ?? "balanced",
      verbosity_mode: policyJson.verbosity_mode ?? "standard",
      scopes: null,
      is_active: true,
      created_at: row?.created_at ?? new Date().toISOString(),
      updated_at: row?.created_at ?? new Date().toISOString(),
    });
  });

  // All decision events, optionally filtered, joined with session for agent_name
  app.get("/api/events", (req, res) => {
    refreshDb();
    const {
      agent_id, risk_category, risk_level,
      trigger_source, resolution, date_from, date_to,
    } = req.query as Record<string, string>;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (agent_id)       { conditions.push("de.agent_id = ?");      params.push(agent_id); }
    if (risk_category)  { conditions.push("de.risk_category = ?"); params.push(risk_category); }
    if (risk_level)     { conditions.push("de.risk_level = ?");    params.push(risk_level); }
    if (trigger_source) { conditions.push("s.trigger_source = ?"); params.push(trigger_source); }
    if (date_from)      { conditions.push("de.timestamp >= ?");    params.push(date_from); }
    if (date_to)        { conditions.push("de.timestamp <= ?");    params.push(date_to); }

    if (resolution) {
      if (resolution === "pending") {
        conditions.push("de.decision IS NULL");
      } else {
        const decisionMap: Record<string, string[]> = {
          allow_once:    ["allowed", "allowed_once"],
          allow_session: ["allowed_session"],
          deny:          ["blocked"],
        };
        const vals = decisionMap[resolution] ?? [resolution];
        conditions.push(`de.decision IN (${vals.map(() => "?").join(",")})`);
        params.push(...vals);
      }
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const rows = getDb()
      .prepare(
        `SELECT
           de.id, de.session_id, de.agent_id,
           s.agent_name, s.trigger_source,
           de.server_id, de.tool_name,
           de.risk_category, de.risk_level,
           de.policy_rule_triggered, de.consent_id,
           de.decision, de.timestamp, de.human_summary
         FROM decision_events de
         LEFT JOIN sessions s ON de.session_id = s.id
         ${where}
         ORDER BY de.timestamp DESC
         LIMIT 100`,
      )
      .all(...params) as Record<string, unknown>[];

    const toResolution = (d: string | null) => {
      if (!d) return "pending";
      if (d === "allowed" || d === "allowed_once") return "allow_once";
      if (d === "allowed_session") return "allow_session";
      if (d === "blocked") return "deny";
      return null;
    };

    const toTrigger = (t: string | null) =>
      t === "autonomous" ? "auto" : (t ?? "manual");

    const mapped = rows.map((e) => ({
      ...e,
      resolution: toResolution(e.decision as string | null),
      agent_name: (e.agent_name as string) || (e.agent_id as string) || "Unknown",
      trigger_source: toTrigger(e.trigger_source as string | null),
    }));

    res.json(mapped);
  });

  const server = app.listen(API_PORT, () => {
    process.stderr.write(
      `[consentry] API listening on http://localhost:${API_PORT}\n`,
    );
  });

  // If another Consentry instance already owns port 9100, skip silently
  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      process.stderr.write(
        `[consentry] API already running on port ${API_PORT}, skipping\n`,
      );
    } else {
      process.stderr.write(`[consentry] API error: ${err}\n`);
    }
  });
}
