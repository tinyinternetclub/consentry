import express from "express";
import { getDb, refreshDb } from "../db/index.js";
import { getSessionBudgetController } from "../hooks/loader.js";
import { getActiveSessionId } from "../proxy/index.js";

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
