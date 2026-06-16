import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

function listTmpFilesRecursive(root: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const fullPath = path.join(root, entry.name);
    if (entry.isDirectory()) {
      results.push(...listTmpFilesRecursive(fullPath));
      continue;
    }
    if (entry.name.endsWith(".tmp")) {
      results.push(fullPath);
    }
  }
  return results;
}

test("database saves rotate a single backup of the prior live DB without leaving temp files behind", async () => {
  const cleanupDir = await mkdtemp(path.join(os.tmpdir(), "consentry-db-save-"));
  const originalDbPath = process.env.CONSENTRY_DB_PATH;
  const originalBackupPath = process.env.CONSENTRY_DB_BACKUP_PATH;
  const originalBackupInterval = process.env.CONSENTRY_DB_BACKUP_INTERVAL_HOURS;

  try {
    const dbPath = path.join(cleanupDir, "consentry.db");
    const backupPath = path.join(cleanupDir, "snapshots", "consentry.db.backup");
    process.env.CONSENTRY_DB_PATH = dbPath;
    process.env.CONSENTRY_DB_BACKUP_PATH = backupPath;
    process.env.CONSENTRY_DB_BACKUP_INTERVAL_HOURS = "12";

    const dbModule = await import("../src/db/index.js");
    await dbModule.initDatabase();

    const db = dbModule.getDb();
    assert.equal(dbModule.getDbBackupPath(), backupPath);

    for (let i = 0; i < 25; i += 1) {
      db.prepare(`INSERT INTO servers (id, name) VALUES (?, ?)`).run(`server-${i}`, `Server ${i}`);
    }

    const rootFiles = await readdir(cleanupDir);
    assert.ok(rootFiles.includes("consentry.db"));
    assert.equal(fs.existsSync(backupPath), true);
    assert.equal(listTmpFilesRecursive(cleanupDir).length, 0);

    const previousLiveBytes = fs.readFileSync(dbPath);
    const staleAt = new Date(Date.now() - 13 * 60 * 60 * 1000);
    fs.utimesSync(backupPath, staleAt, staleAt);

    db.prepare(`INSERT INTO servers (id, name) VALUES (?, ?)`).run("server-fresh", "Server fresh");

    const refreshedBackup = fs.readFileSync(backupPath);
    const updatedLiveBytes = fs.readFileSync(dbPath);
    assert.notDeepEqual(updatedLiveBytes, previousLiveBytes);
    assert.deepEqual(refreshedBackup, previousLiveBytes);
    assert.notDeepEqual(refreshedBackup, updatedLiveBytes);

    const freshMtimeMs = fs.statSync(backupPath).mtimeMs;
    db.prepare(`INSERT INTO servers (id, name) VALUES (?, ?)`).run("server-no-rotate", "Server no rotate");
    assert.equal(fs.statSync(backupPath).mtimeMs, freshMtimeMs);
    assert.equal(listTmpFilesRecursive(cleanupDir).length, 0);
  } finally {
    if (originalDbPath === undefined) {
      delete process.env.CONSENTRY_DB_PATH;
    } else {
      process.env.CONSENTRY_DB_PATH = originalDbPath;
    }
    if (originalBackupPath === undefined) {
      delete process.env.CONSENTRY_DB_BACKUP_PATH;
    } else {
      process.env.CONSENTRY_DB_BACKUP_PATH = originalBackupPath;
    }
    if (originalBackupInterval === undefined) {
      delete process.env.CONSENTRY_DB_BACKUP_INTERVAL_HOURS;
    } else {
      process.env.CONSENTRY_DB_BACKUP_INTERVAL_HOURS = originalBackupInterval;
    }
    await rm(cleanupDir, { recursive: true, force: true });
  }
});
