// Guards the guard. A test (or a script run under `npm test`) must NEVER be
// able to open the real ~/.consentry/consentry.db. db/index.ts enforces this by
// throwing from any path resolution when it detects a test context and the
// resolved path is the production database. If someone weakens or removes that
// guard, this test fails loudly.
//
// These run a CHILD process so we can simulate "test context, no
// CONSENTRY_DB_PATH" without tripping the guard inside this very test process.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const PRODUCTION_DB_PATH = path.join(os.homedir(), ".consentry", "consentry.db");

function runChild(env: Record<string, string | undefined>): Promise<{ code: number; stderr: string; stdout: string }> {
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      [
        "--import",
        "tsx",
        "-e",
        // Try to open the DB. If the guard works, initDatabase throws → exit 0.
        // If it does NOT throw (guard broken), exit 2.
        `import('${path.resolve("src/db/index.ts")}').then(async (db) => {
           try { await db.initDatabase(); console.log('NO_THROW'); process.exit(2); }
           catch (e) { console.error(String(e.message).split('\\n')[0]); process.exit(0); }
         });`,
      ],
      {
        cwd: process.cwd(),
        env: { ...process.env, ...env } as NodeJS.ProcessEnv,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (c: string) => { stdout += c; });
    child.stderr.on("data", (c: string) => { stderr += c; });
    child.on("close", (code) => resolve({ code: code ?? 0, stderr, stdout }));
  });
}

test("test context refuses to open the real production DB (and never touches it)", async () => {
  const before = fs.existsSync(PRODUCTION_DB_PATH)
    ? fs.statSync(PRODUCTION_DB_PATH).mtimeMs
    : null;

  const result = await runChild({
    NODE_TEST_CONTEXT: "child-v8",
    // Deliberately DO NOT set CONSENTRY_DB_PATH — simulates the bug condition.
    CONSENTRY_DB_PATH: undefined,
  });

  assert.equal(result.code, 0, `guard should have thrown; child said: ${result.stdout} ${result.stderr}`);
  assert.match(result.stderr, /SAFETY GUARD/, "the safety guard error should be raised");

  // The real DB must be byte-for-byte untouched (mtime unchanged / still absent).
  const after = fs.existsSync(PRODUCTION_DB_PATH)
    ? fs.statSync(PRODUCTION_DB_PATH).mtimeMs
    : null;
  assert.equal(after, before, "the real production DB must not be touched by the test context");
});

test("a temp CONSENTRY_DB_PATH is allowed in a test context", async () => {
  const tmp = path.join(os.tmpdir(), `consentry-safety-${Date.now()}.db`);
  const result = await runChild({
    NODE_TEST_CONTEXT: "child-v8",
    CONSENTRY_DB_PATH: tmp,
  });
  // With a temp path the guard must NOT fire; initDatabase succeeds → NO_THROW → exit 2.
  assert.equal(result.code, 2, `temp path should be allowed; child said: ${result.stdout} ${result.stderr}`);
  fs.rmSync(tmp, { force: true });
});
