/**
 * E2E session wiring test — run with: npm run test:e2e
 *
 * Spawns the proxy wrapping a fake MCP server, drives it through
 * initialize → tools/list → tools/call, then kills it and verifies:
 *   - sessions table has a row with agent_name, start_time, end_time
 *   - decision_events has a row with the correct session_id
 *   - consent_records has a row with the correct session_id
 */
import { test } from 'node:test';
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const ROOT       = dirname(fileURLToPath(import.meta.url));
const TSX        = join(ROOT, 'node_modules', '.bin', 'tsx');
const FAKE_SERVER = join(ROOT, 'test-fixtures', 'fake-server.mjs');
const CLI        = join(ROOT, 'src', 'cli', 'index.ts');

// Collects complete newline-terminated lines from a readable stream
function collectLines(stream) {
  const lines = [];
  let buf = '';
  stream.on('data', (chunk) => {
    buf += chunk.toString();
    const parts = buf.split('\n');
    buf = parts.pop() ?? '';
    for (const line of parts) {
      if (line.trim()) lines.push(line);
    }
  });
  return lines;
}

// Polls until lines.length >= target or timeout fires
function waitForLines(lines, target, timeoutMs = 10_000) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + timeoutMs;
    const check = () => {
      if (lines.length >= target) return resolve();
      if (Date.now() > deadline) {
        return reject(new Error(
          `Timed out waiting for ${target} stdout lines (got ${lines.length}):\n` +
          lines.map((l, i) => `  [${i}] ${l}`).join('\n')
        ));
      }
      setTimeout(check, 50);
    };
    check();
  });
}

test('session wiring: initialize → tool call → exit produces correct DB rows', { timeout: 30_000 }, async () => {

  const tmpDir = mkdtempSync(join(tmpdir(), 'consentry-e2e-'));
  const dbPath = join(tmpDir, 'consentry.db');

  try {
    // ── 1. Spawn proxy wrapping the fake server ─────────────────────────────
    const proxy = spawn(TSX, [CLI, 'wrap', '--agent-name', 'test-agent', '--', 'node', FAKE_SERVER], {
      env: { ...process.env, CONSENTRY_DB_PATH: dbPath },
      cwd: ROOT,
    });

    const stderrLines = collectLines(proxy.stderr);
    const stdoutLines = collectLines(proxy.stdout);

    // ── 2. initialize ────────────────────────────────────────────────────────
    proxy.stdin.write(JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'initialize',
      params: {
        protocolVersion: '2024-11-05',
        clientInfo: { name: 'test-client', version: '0.1.0' },
        capabilities: {},
      },
    }) + '\n');

    await waitForLines(stdoutLines, 1);
    const initResp = JSON.parse(stdoutLines[0]);
    console.log('  initialize response:', JSON.stringify(initResp.result?.serverInfo));
    assert.strictEqual(initResp.result?.serverInfo?.name, 'fake-server',
      'initialize response should come from fake-server');

    // ── 3. tools/list — triggers annotation scanner ──────────────────────────
    proxy.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }) + '\n');

    await waitForLines(stdoutLines, 2);
    const listResp = JSON.parse(stdoutLines[1]);
    console.log('  tools/list tools:', listResp.result?.tools?.map((t) => t.name).join(', '));
    assert.ok(Array.isArray(listResp.result?.tools), 'tools/list should return a tools array');
    assert.ok(listResp.result.tools.some((t) => t.name === 'read_file'),
      'read_file should be in tools list');

    // ── 4. tools/call — exercises session_id threading ───────────────────────
    proxy.stdin.write(JSON.stringify({
      jsonrpc: '2.0', id: 3, method: 'tools/call',
      params: { name: 'read_file', arguments: { path: '/tmp/e2e-test.txt' } },
    }) + '\n');

    await waitForLines(stdoutLines, 3);
    const callResp = JSON.parse(stdoutLines[2]);
    console.log('  tools/call response:', JSON.stringify(callResp.error));
    // Policy evaluates read_file/path as filesystem_path → require_consent
    assert.ok(callResp.error, 'tools/call should be blocked or require consent');
    assert.ok(
      callResp.error.type === 'consent_required' || callResp.error.type === 'policy_block',
      `expected consent_required or policy_block, got: ${callResp.error.type}`,
    );

    // ── 5. Kill proxy — triggers endSession() ────────────────────────────────
    console.log('  proxy stderr:', stderrLines.filter((l) => l.includes('[consentry]')).join('\n             '));
    proxy.kill('SIGTERM');
    await new Promise((resolve) => proxy.on('close', resolve));

    // ── 6. Assert DB state ───────────────────────────────────────────────────
    const db = new Database(dbPath, { readonly: true });

    const session = db.prepare(
      `SELECT * FROM sessions WHERE agent_name = 'test-agent' ORDER BY start_time DESC LIMIT 1`
    ).get();
    console.log('  session row:', JSON.stringify({ id: session?.id, agent_name: session?.agent_name, agent_id: session?.agent_id, start_time: session?.start_time, end_time: session?.end_time }));
    assert.ok(session,            'sessions table should have a row for test-agent');
    assert.ok(session.start_time, 'session.start_time should be set');
    assert.ok(session.end_time,   'session.end_time should be set after proxy exit');
    assert.ok(session.agent_id,   'session.agent_id should be set (hash of name+version)');

    const event = db.prepare(
      `SELECT * FROM decision_events WHERE session_id = ? ORDER BY timestamp DESC LIMIT 1`
    ).get(session.id);
    console.log('  decision_event:', JSON.stringify({ tool_name: event?.tool_name, decision: event?.decision, session_id: event?.session_id, human_summary: event?.human_summary, tool_args_json: event?.tool_args_json }));
    assert.ok(event,                          'decision_events should have a row for this session');
    assert.strictEqual(event.tool_name,       'read_file');
    assert.ok(event.tool_args_json,           'tool_args_json should be populated');
    assert.ok(event.human_summary,            'human_summary should be populated by toolSummarizer');
    assert.ok(
      event.decision === 'require_consent' || event.decision === 'block',
      `expected require_consent or block, got: ${event.decision}`,
    );

    if (event.decision === 'require_consent') {
      const consent = db.prepare(
        `SELECT * FROM consent_records WHERE session_id = ? ORDER BY created_at DESC LIMIT 1`
      ).get(session.id);
      console.log('  consent_record:', JSON.stringify({ tool_name: consent?.tool_name, status: consent?.status, session_id: consent?.session_id, human_summary: consent?.human_summary }));
      assert.ok(consent,                        'consent_records should have a row for this session');
      assert.strictEqual(consent.tool_name,     'read_file');
      assert.strictEqual(consent.status,        'pending');
      assert.ok(consent.human_summary,          'consent human_summary should be populated');
    }

    db.close();
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});
