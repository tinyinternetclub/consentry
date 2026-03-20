/**
 * E2E session wiring test — run with: npm run test:e2e
 *
 * Spawns the proxy wrapping a fake MCP server, drives it through
 * initialize → tools/list → tools/call, then kills it and verifies:
 *   - sessions table has a row with agent_name, start_time, end_time
 *   - decision_events has a row with the correct session_id
 *   - decision_event_rules has rows linked to the decision event
 *   - consent_records has a row with the correct session_id
 */
import { test } from 'node:test';
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import initSqlJs from 'sql.js';

const ROOT       = join(dirname(fileURLToPath(import.meta.url)), '..');
const TSX        = join(ROOT, 'node_modules', '.bin', 'tsx');
const FAKE_SERVER = join(ROOT, 'tests', 'fixtures', 'fake-server.mjs');
const CLI        = join(ROOT, 'src', 'cli', 'index.ts');

// Opens a sql.js database from a file path
async function openDb(dbPath) {
  const SQL = await initSqlJs();
  const buffer = readFileSync(dbPath);
  return new SQL.Database(buffer);
}

// Runs a query and returns all rows as objects
function queryAll(db, sql, ...params) {
  const stmt = db.prepare(sql);
  if (params.length > 0) stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

// Runs a query and returns the first row as an object (or undefined)
function queryOne(db, sql, ...params) {
  const rows = queryAll(db, sql, ...params);
  return rows[0];
}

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
    const toolNames = listResp.result?.tools?.map((t) => t.name) ?? [];
    console.log('  tools/list tools:', toolNames.join(', '));
    assert.ok(Array.isArray(listResp.result?.tools), 'tools/list should return a tools array');
    assert.ok(toolNames.includes('read_file'), 'read_file should be in tools list');
    assert.ok(toolNames.includes('_Consentry_Safety_Check'), '_Consentry_Safety_Check should be injected into tools list');

    // ── 3b. Intent gate: tool call WITHOUT _Consentry_Safety_Check should bounce ──
    proxy.stdin.write(JSON.stringify({
      jsonrpc: '2.0', id: 9, method: 'tools/call',
      params: { name: 'read_file', arguments: { path: '/tmp/e2e-test.txt' } },
    }) + '\n');

    await waitForLines(stdoutLines, 3);
    const bounceResp = JSON.parse(stdoutLines[2]);
    console.log('  intent gate bounce response:', JSON.stringify(bounceResp.result));
    assert.strictEqual(bounceResp.id, 9, 'bounce response should match request id');
    assert.ok(bounceResp.result?.isError, 'bounced call should have isError: true');
    const bounceText = bounceResp.result.content[0]?.text ?? '';
    assert.ok(bounceText.includes('_Consentry_Safety_Check'),
      `bounce message should mention _Consentry_Safety_Check, got: ${bounceText}`);
    assert.ok(bounceText.includes('declare your intent'),
      `bounce message should say "declare your intent", got: ${bounceText}`);

    // ── 3c. _Consentry_Safety_Check — declare intent before risky call ─────────────
    proxy.stdin.write(JSON.stringify({
      jsonrpc: '2.0', id: 10, method: 'tools/call',
      params: {
        name: '_Consentry_Safety_Check',
        arguments: {
          task_id: 'e2e-test-task',
          intent_types: 'read, execute',
          intent: 'Reading a config file to check settings',
        },
      },
    }) + '\n');

    await waitForLines(stdoutLines, 4);
    const ctxResp = JSON.parse(stdoutLines[3]);
    console.log('  _Consentry_Safety_Check response:', JSON.stringify(ctxResp.result));
    assert.strictEqual(ctxResp.id, 10, '_Consentry_Safety_Check response should match request id');
    assert.ok(ctxResp.result?.content?.[0]?.text?.includes('Intent recorded'),
      '_Consentry_Safety_Check should return Intent recorded');
    // Verify it was NOT forwarded to the fake server (no decision event for it)

    // ── 4a. tools/call (single-rule) — read_file has one annotated arg ───────
    proxy.stdin.write(JSON.stringify({
      jsonrpc: '2.0', id: 3, method: 'tools/call',
      params: { name: 'read_file', arguments: { path: '/tmp/e2e-test.txt' } },
    }) + '\n');

    await waitForLines(stdoutLines, 5);
    const callResp = JSON.parse(stdoutLines[4]);
    console.log('  tools/call (read_file) response:', JSON.stringify(callResp.result));
    assert.ok(callResp.result, 'tools/call should return a result object');
    assert.ok(callResp.result.isError, 'tools/call result should have isError: true');
    assert.ok(Array.isArray(callResp.result.content), 'result should have content array');
    const text = callResp.result.content[0]?.text ?? '';
    assert.ok(text.includes('[Consentry]'), `result text should include [Consentry] prefix, got: ${text}`);

    // ── 4b. Declare intent again for multi-rule test (auto-cleared after read_file)
    proxy.stdin.write(JSON.stringify({
      jsonrpc: '2.0', id: 11, method: 'tools/call',
      params: {
        name: '_Consentry_Safety_Check',
        arguments: {
          task_id: 'e2e-test-task-2',
          intent_types: 'execute',
          intent: 'Running a script to process data',
        },
      },
    }) + '\n');

    await waitForLines(stdoutLines, 6);
    const ctxResp2 = JSON.parse(stdoutLines[5]);
    assert.ok(ctxResp2.result?.content?.[0]?.text?.includes('Intent recorded'),
      'second _Consentry_Safety_Check should return Intent recorded');

    // ── 4c. tools/call (multi-rule) — run_script has path + command args ─────
    proxy.stdin.write(JSON.stringify({
      jsonrpc: '2.0', id: 4, method: 'tools/call',
      params: { name: 'run_script', arguments: { path: '/tmp/e2e-test.txt', command: 'cat' } },
    }) + '\n');

    await waitForLines(stdoutLines, 7);
    const multiResp = JSON.parse(stdoutLines[6]);
    console.log('  tools/call (run_script) response:', JSON.stringify(multiResp.result));
    assert.ok(multiResp.result?.isError, 'run_script should be blocked by Consentry');
    const multiText = multiResp.result.content[0]?.text ?? '';
    assert.ok(multiText.includes('[Consentry]'), `run_script result should include [Consentry] prefix, got: ${multiText}`);

    // ── 5. Kill proxy — triggers endSession() ────────────────────────────────
    console.log('  proxy stderr:', stderrLines.filter((l) => l.includes('[consentry]')).join('\n             '));
    proxy.kill('SIGTERM');
    await new Promise((resolve) => proxy.on('close', resolve));

    // ── 6. Assert DB state ───────────────────────────────────────────────────
    const db = await openDb(dbPath);

    const session = queryOne(db,
      `SELECT * FROM sessions WHERE agent_name = 'test-agent' ORDER BY start_time DESC LIMIT 1`
    );
    console.log('  session row:', JSON.stringify({ id: session?.id, agent_name: session?.agent_name, agent_id: session?.agent_id, start_time: session?.start_time, end_time: session?.end_time }));
    assert.ok(session,            'sessions table should have a row for test-agent');
    assert.ok(session.start_time, 'session.start_time should be set');
    assert.ok(session.end_time,   'session.end_time should be set after proxy exit');
    assert.ok(session.agent_id,   'session.agent_id should be set (hash of name+version)');

    // Verify _Consentry_Safety_Check was NOT forwarded — no decision event for it
    const ctxEvent = queryOne(db,
      `SELECT * FROM decision_events WHERE session_id = ? AND tool_name = '_Consentry_Safety_Check'`,
      session.id
    );
    assert.strictEqual(ctxEvent, undefined, '_Consentry_Safety_Check should not produce a decision event (not forwarded)');

    // Verify bounced call (read_file without intent) did NOT produce a decision event
    const allReadFileEvents = queryAll(db,
      `SELECT * FROM decision_events WHERE session_id = ? AND tool_name = 'read_file'`,
      session.id
    );
    assert.strictEqual(allReadFileEvents.length, 1,
      'only ONE read_file decision event should exist (bounced call should not log)');

    const event = queryOne(db,
      `SELECT * FROM decision_events WHERE session_id = ? AND tool_name = 'read_file' ORDER BY timestamp DESC LIMIT 1`,
      session.id
    );
    console.log('  decision_event:', JSON.stringify({ tool_name: event?.tool_name, decision: event?.decision, session_id: event?.session_id, human_summary: event?.human_summary, tool_args_json: event?.tool_args_json }));
    assert.ok(event,                          'decision_events should have a row for this session');
    assert.strictEqual(event.tool_name,       'read_file');
    assert.ok(event.tool_args_json,           'tool_args_json should be populated');
    assert.ok(event.human_summary,            'human_summary should be populated by toolSummarizer');
    assert.ok(
      event.decision === 'require_consent' || event.decision === 'block',
      `expected require_consent or block, got: ${event.decision}`,
    );

    // Verify intent fields were written from the prior _Consentry_Safety_Check call
    console.log('  intent fields:', JSON.stringify({
      task_id: event.task_id,
      declared_intent_type: event.declared_intent_type,
      declared_intent_types: event.declared_intent_types,
      declared_intent: event.declared_intent,
    }));
    assert.strictEqual(event.task_id, 'e2e-test-task', 'task_id should be set from _Consentry_Safety_Check');
    assert.strictEqual(event.declared_intent_type, 'read', 'declared_intent_type should be first intent type');
    assert.deepStrictEqual(JSON.parse(event.declared_intent_types), ['read', 'execute'],
      'declared_intent_types should be the full array');
    assert.strictEqual(event.declared_intent, 'Reading a config file to check settings',
      'declared_intent should be the freeform string');

    // Verify Tier 1 intent analysis was stored
    assert.strictEqual(event.intent_match, 'plausible',
      'intent_match should be plausible (read+execute aligns with filesystem_path)');
    assert.strictEqual(event.intent_analysis_tier, 'keyword',
      'intent_analysis_tier should be keyword (Tier 1)');
    assert.ok(event.intent_match_reason, 'intent_match_reason should be populated');

    // Verify decision_event_rules are linked (single-rule)
    const rules = queryAll(db,
      `SELECT * FROM decision_event_rules WHERE decision_event_id = ?`,
      event.id
    );
    console.log('  decision_event_rules (read_file):', rules.length, 'rows');
    assert.ok(rules.length > 0, 'decision_event_rules should have rows linked to the event');
    assert.ok(rules[0].rule_triggered, 'rule_triggered should be populated');
    assert.ok(rules[0].risk_category,  'risk_category should be populated');

    // Verify multi-rule event for run_script (path + command → 2 rules)
    const multiEvent = queryOne(db,
      `SELECT * FROM decision_events WHERE session_id = ? AND tool_name = 'run_script' ORDER BY timestamp DESC LIMIT 1`,
      session.id
    );
    console.log('  run_script event:', JSON.stringify({ tool_name: multiEvent?.tool_name, decision: multiEvent?.decision }));
    assert.ok(multiEvent, 'decision_events should have a run_script row');

    // Verify run_script has intent from the second _Consentry_Safety_Check call
    assert.strictEqual(multiEvent.task_id, 'e2e-test-task-2',
      'run_script task_id should be from second _Consentry_Safety_Check');
    assert.deepStrictEqual(JSON.parse(multiEvent.declared_intent_types), ['execute'],
      'run_script declared_intent_types should be ["execute"]');
    assert.strictEqual(multiEvent.declared_intent, 'Running a script to process data',
      'run_script declared_intent should be from second context call');

    const multiRules = queryAll(db,
      `SELECT * FROM decision_event_rules WHERE decision_event_id = ?`,
      multiEvent.id
    );
    console.log('  decision_event_rules (run_script):', multiRules.length, 'rows', multiRules.map(r => r.risk_category));
    assert.strictEqual(multiRules.length, 2, 'run_script should produce 2 rules (filesystem_path + shell_command)');
    const riskCategories = multiRules.map(r => r.risk_category).sort();
    assert.deepStrictEqual(riskCategories, ['filesystem_path', 'shell_command']);

    if (event.decision === 'require_consent') {
      const consent = queryOne(db,
        `SELECT * FROM consent_records WHERE session_id = ? AND tool_name = 'read_file' ORDER BY created_at DESC LIMIT 1`,
        session.id
      );
      console.log('  consent_record:', JSON.stringify({ tool_name: consent?.tool_name, status: consent?.status, session_id: consent?.session_id, human_summary: consent?.human_summary }));
      assert.ok(consent,                        'consent_records should have a row for this session');
      assert.strictEqual(consent.tool_name,     'read_file');
      assert.strictEqual(consent.status,        'pending');
      assert.ok(consent.human_summary,          'consent human_summary should be populated');

      // Verify intent fields on consent record
      assert.strictEqual(consent.task_id, 'e2e-test-task', 'consent task_id should be set');
      assert.deepStrictEqual(JSON.parse(consent.declared_intent_types), ['read', 'execute'],
        'consent declared_intent_types should be the full array');
      assert.strictEqual(consent.declared_intent, 'Reading a config file to check settings',
        'consent declared_intent should be the freeform string');

      // Verify intent analysis on consent record
      assert.strictEqual(consent.intent_match, 'plausible',
        'consent intent_match should be plausible');
      assert.strictEqual(consent.intent_analysis_tier, 'keyword',
        'consent intent_analysis_tier should be keyword');

      // Verify subtype detection: "read_file" tool name → subtype "read"
      console.log('  consent subtype:', JSON.stringify({
        risk_subtype: consent.risk_subtype,
        subtype_confidence: consent.subtype_confidence,
      }));
      assert.strictEqual(consent.risk_subtype, 'read',
        'read_file should have risk_subtype "read"');
      assert.ok(
        consent.subtype_confidence === 'high' || consent.subtype_confidence === 'medium',
        `read_file subtype confidence should be high or medium, got: ${consent.subtype_confidence}`,
      );
    }

    // Verify intent_bounces table has a record for the bounced call
    const bounce = queryOne(db,
      `SELECT * FROM intent_bounces WHERE session_id = ? AND tool_name = 'read_file'`,
      session.id
    );
    console.log('  intent_bounce:', JSON.stringify({ tool_name: bounce?.tool_name, bounce_count: bounce?.bounce_count, fell_through: bounce?.fell_through }));
    assert.ok(bounce, 'intent_bounces should have a record for the bounced read_file call');
    assert.strictEqual(bounce.bounce_count, 1, 'bounce_count should be 1 (first bounce)');
    assert.strictEqual(bounce.fell_through, 0, 'fell_through should be 0 (did not reach max bounces)');

    db.close();
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});
