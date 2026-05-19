import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

test("database saves do not leave behind shared temp files", async () => {
  const cleanupDir = await mkdtemp(path.join(os.tmpdir(), "consentry-db-save-"));
  const originalDbPath = process.env.CONSENTRY_DB_PATH;

  try {
    process.env.CONSENTRY_DB_PATH = path.join(cleanupDir, "consentry.db");

    const dbModule = await import("../src/db/index.js");
    await dbModule.initDatabase();

    const db = dbModule.getDb();
    for (let i = 0; i < 25; i += 1) {
      db.prepare(`INSERT INTO servers (id, name) VALUES (?, ?)`).run(`server-${i}`, `Server ${i}`);
    }

    db.refresh();
    const files = await readdir(cleanupDir);
    assert.ok(files.includes("consentry.db"));
    assert.equal(files.some((name) => name.endsWith(".tmp")), false);
  } finally {
    if (originalDbPath === undefined) {
      delete process.env.CONSENTRY_DB_PATH;
    } else {
      process.env.CONSENTRY_DB_PATH = originalDbPath;
    }
    await rm(cleanupDir, { recursive: true, force: true });
  }
});
