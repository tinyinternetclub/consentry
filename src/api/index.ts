import express from "express";
import { getDb } from "../db/index.js";

const API_PORT = 9100;

export function startApi(): void {
  const app = express();
  app.use(express.json());

  // Returns all consent requests waiting for a human decision
  app.get("/api/consent/pending", (_req, res) => {
    const records = getDb()
      .prepare(
        `SELECT * FROM consent_records WHERE status = 'pending' ORDER BY created_at ASC`,
      )
      .all();
    res.json(records);
  });

  // Approve a pending consent request; scope controls how long approval lasts
  app.post("/api/consent/:id/approve", (req, res) => {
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

  // Returns all decision events for a given session
  app.get("/api/events/:session_id", (req, res) => {
    const { session_id } = req.params;
    const events = getDb()
      .prepare(
        `SELECT * FROM decision_events WHERE session_id = ? ORDER BY timestamp ASC`,
      )
      .all(session_id);
    res.json(events);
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
