/**
 * Unit tests for Tier 1 intent analysis and Tier 3 AI paths.
 *
 * All HTTP calls are intercepted by overriding globalThis.fetch per test —
 * no Ollama instance required, fully CI-safe.
 *
 * Run: npm run test:tier3
 * For live model validation: npm run test:smoke (requires Ollama)
 */
import { test } from 'node:test';
import assert from 'node:assert';
import {
  analyzeIntentTier1,
  analyzeIntentTier3,
  analyzeIntent,
  classifyToolRisk,
} from '../src/intent/index.js';
import type { IntentApiConfig } from '../src/intent/index.js';
import type { AnnotatedArgument } from '../src/policy/types.js';

// ─────────────────────────────────────────────────────────────────────────────
// Mock fetch helpers
// ─────────────────────────────────────────────────────────────────────────────

const _origFetch = globalThis.fetch;

function mockFetch(body: unknown, status = 200): void {
  globalThis.fetch = async () => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    json: async () => (typeof body === 'string' ? JSON.parse(body) : body),
  } as unknown as Response);
}

function restoreFetch(): void {
  globalThis.fetch = _origFetch;
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared fixtures
// ─────────────────────────────────────────────────────────────────────────────

const openaiConfig: IntentApiConfig = {
  provider: 'openai-compatible',
  baseUrl: 'http://localhost:11434/v1',
  apiKey: null,
  model: 'test-model',
  timeoutMs: 5000,
};

const anthropicConfig: IntentApiConfig = {
  provider: 'anthropic',
  baseUrl: 'https://api.anthropic.com',
  apiKey: 'test-key',
  model: 'claude-3-haiku-20240307',
  timeoutMs: 5000,
};

function ann(riskType: string): AnnotatedArgument {
  return { argName: 'arg', argValue: 'value', riskType, confidence: 'high' };
}

// ─────────────────────────────────────────────────────────────────────────────
// Tier 1: keyword analysis — pure, no mocking needed
// ─────────────────────────────────────────────────────────────────────────────

test('tier1: no declared intent → unknown', () => {
  const r = analyzeIntentTier1(null, [ann('filesystem_path')]);
  assert.strictEqual(r.match, 'unknown');
  assert.strictEqual(r.tier, 'keyword');
});

test('tier1: empty intent array → unknown', () => {
  const r = analyzeIntentTier1([], [ann('filesystem_path')]);
  assert.strictEqual(r.match, 'unknown');
});

test('tier1: recognized intent matches risk → plausible', () => {
  // "write" maps to filesystem_path
  const r = analyzeIntentTier1(['write'], [ann('filesystem_path')]);
  assert.strictEqual(r.match, 'plausible');
  assert.strictEqual(r.tier, 'keyword');
  assert.ok(r.reason.includes('write'), 'reason should mention the matched intent');
});

test('tier1: recognized intent mismatches risk → suspicious', () => {
  // "execute" maps to shell_command, not network_target
  const r = analyzeIntentTier1(['execute'], [ann('network_target')]);
  assert.strictEqual(r.match, 'suspicious');
});

test('tier1: unrecognized intent keywords → unknown', () => {
  const r = analyzeIntentTier1(['browse', 'surf'], [ann('filesystem_path')]);
  assert.strictEqual(r.match, 'unknown');
  assert.ok(r.reason.includes('not recognized'));
});

test('tier1: no risk annotations → unknown', () => {
  const r = analyzeIntentTier1(['write'], []);
  assert.strictEqual(r.match, 'unknown');
});

test('tier1: only unknown-risk annotations → unknown', () => {
  const r = analyzeIntentTier1(['write'], [ann('unknown')]);
  assert.strictEqual(r.match, 'unknown');
});

test('tier1: intent is case-insensitive', () => {
  const r = analyzeIntentTier1(['WRITE', 'Read'], [ann('filesystem_path')]);
  assert.strictEqual(r.match, 'plausible');
});

test('tier1: mixed recognized and unrecognized — uses recognized only', () => {
  // "write" is recognized and matches filesystem_path; "browse" is unknown
  const r = analyzeIntentTier1(['write', 'browse'], [ann('filesystem_path')]);
  assert.strictEqual(r.match, 'plausible');
});

test('tier1: deploy intent matches network_target', () => {
  const r = analyzeIntentTier1(['deploy'], [ann('network_target')]);
  assert.strictEqual(r.match, 'plausible');
});

// ─────────────────────────────────────────────────────────────────────────────
// Tier 3: API call path — mocked fetch
// ─────────────────────────────────────────────────────────────────────────────

test('tier3 openai-compatible: valid response → parsed result', async () => {
  mockFetch({ choices: [{ message: { content: '{"match":"plausible","reason":"intent matches"}' } }] });
  try {
    const r = await analyzeIntentTier3(
      ['write'], 'write a file', 'write_file', [ann('filesystem_path')], openaiConfig,
    );
    assert.strictEqual(r.match, 'plausible');
    assert.strictEqual(r.reason, 'intent matches');
    assert.strictEqual(r.tier, 'api');
  } finally { restoreFetch(); }
});

test('tier3 openai-compatible: API error status → match error with code', async () => {
  mockFetch('Unauthorized', 401);
  try {
    const r = await analyzeIntentTier3(
      ['write'], null, 'write_file', [ann('filesystem_path')], openaiConfig,
    );
    assert.strictEqual(r.match, 'error');
    assert.ok(r.reason.includes('401'), `expected reason to contain 401, got: ${r.reason}`);
  } finally { restoreFetch(); }
});

test('tier3: markdown-fenced JSON is stripped and parsed', async () => {
  const fenced = '```json\n{"match":"suspicious","reason":"mismatch found"}\n```';
  mockFetch({ choices: [{ message: { content: fenced } }] });
  try {
    const r = await analyzeIntentTier3(
      ['read'], null, 'delete_file', [ann('filesystem_path')], openaiConfig,
    );
    assert.strictEqual(r.match, 'suspicious');
    assert.strictEqual(r.reason, 'mismatch found');
  } finally { restoreFetch(); }
});

test('tier3: malformed JSON response → match error', async () => {
  mockFetch({ choices: [{ message: { content: 'not valid json at all' } }] });
  try {
    const r = await analyzeIntentTier3(
      ['write'], null, 'write_file', [ann('filesystem_path')], openaiConfig,
    );
    assert.strictEqual(r.match, 'error');
    assert.ok(r.reason.includes('Failed to parse'));
  } finally { restoreFetch(); }
});

test('tier3: invalid match value → match error', async () => {
  mockFetch({ choices: [{ message: { content: '{"match":"maybe","reason":"unsure"}' } }] });
  try {
    const r = await analyzeIntentTier3(
      ['write'], null, 'write_file', [ann('filesystem_path')], openaiConfig,
    );
    assert.strictEqual(r.match, 'error');
    assert.ok(r.reason.includes('Invalid match value'));
  } finally { restoreFetch(); }
});

test('tier3 anthropic: valid response → parsed result', async () => {
  mockFetch({ content: [{ text: '{"match":"contradictory","reason":"clear mismatch"}' }] });
  try {
    const r = await analyzeIntentTier3(
      ['read'], 'just reading', 'delete_file', [ann('filesystem_path')], anthropicConfig,
    );
    assert.strictEqual(r.match, 'contradictory');
    assert.strictEqual(r.reason, 'clear mismatch');
    assert.strictEqual(r.tier, 'api');
  } finally { restoreFetch(); }
});

test('tier3: null config → unknown with explanation', async () => {
  const r = await analyzeIntentTier3(['write'], null, 'write_file', [ann('filesystem_path')], null);
  assert.strictEqual(r.match, 'unknown');
  assert.ok(r.reason.includes('No AI provider'));
});

// ─────────────────────────────────────────────────────────────────────────────
// analyzeIntent orchestrator
// ─────────────────────────────────────────────────────────────────────────────

test('orchestrator: tier1 plausible → tier3 never called', async () => {
  let fetchCalled = false;
  globalThis.fetch = async () => { fetchCalled = true; return {} as unknown as Response; };
  try {
    const r = await analyzeIntent(
      ['write'], 'write a file', 'write_file', [ann('filesystem_path')], openaiConfig,
    );
    assert.strictEqual(r.match, 'plausible');
    assert.strictEqual(r.tier, 'keyword');
    assert.strictEqual(fetchCalled, false, 'fetch must not be called when tier1 resolves');
  } finally { restoreFetch(); }
});

test('orchestrator: tier1 suspicious → tier3 never called', async () => {
  let fetchCalled = false;
  globalThis.fetch = async () => { fetchCalled = true; return {} as unknown as Response; };
  try {
    const r = await analyzeIntent(
      ['execute'], null, 'send_email', [ann('network_target')], openaiConfig,
    );
    assert.strictEqual(r.match, 'suspicious');
    assert.strictEqual(fetchCalled, false);
  } finally { restoreFetch(); }
});

test('orchestrator: tier1 unknown + no config → tier1 result returned', async () => {
  const r = await analyzeIntent(null, null, 'write_file', [ann('filesystem_path')], null);
  assert.strictEqual(r.match, 'unknown');
  assert.strictEqual(r.tier, 'keyword');
});

test('orchestrator: tier1 unknown + config → escalates to tier3', async () => {
  mockFetch({ choices: [{ message: { content: '{"match":"suspicious","reason":"no intent declared"}' } }] });
  try {
    // null intent → tier1 returns unknown → should escalate
    const r = await analyzeIntent(null, null, 'write_file', [ann('filesystem_path')], openaiConfig);
    assert.strictEqual(r.match, 'suspicious');
    assert.strictEqual(r.tier, 'api');
  } finally { restoreFetch(); }
});

// ─────────────────────────────────────────────────────────────────────────────
// classifyToolRisk
// ─────────────────────────────────────────────────────────────────────────────

test('classifyToolRisk openai-compatible: valid response → structured result', async () => {
  mockFetch({
    choices: [{ message: { content: '{"risk_type":"network_target","risk_subtype":"network_send","confidence":"high","reason":"sends email"}' } }],
  });
  try {
    const r = await classifyToolRisk('gmail_send_email', 'Sends an email', null, openaiConfig);
    assert.ok(r !== null);
    assert.strictEqual(r!.riskType, 'network_target');
    assert.strictEqual(r!.riskSubtype, 'network_send');
    assert.strictEqual(r!.confidence, 'high');
    assert.ok(r!.reason.length > 0);
  } finally { restoreFetch(); }
});

test('classifyToolRisk: markdown-fenced response is parsed', async () => {
  const fenced = '```json\n{"risk_type":"filesystem_path","risk_subtype":"read","confidence":"medium","reason":"reads file"}\n```';
  mockFetch({ choices: [{ message: { content: fenced } }] });
  try {
    const r = await classifyToolRisk('read_config', null, null, openaiConfig);
    assert.ok(r !== null);
    assert.strictEqual(r!.riskType, 'filesystem_path');
    assert.strictEqual(r!.riskSubtype, 'read');
  } finally { restoreFetch(); }
});

test('classifyToolRisk: invalid risk_type → returns null', async () => {
  mockFetch({ choices: [{ message: { content: '{"risk_type":"teleport","risk_subtype":"read","confidence":"high","reason":"?"}' } }] });
  try {
    const r = await classifyToolRisk('mystery_tool', null, null, openaiConfig);
    assert.strictEqual(r, null);
  } finally { restoreFetch(); }
});

test('classifyToolRisk: invalid risk_subtype → returns null', async () => {
  mockFetch({ choices: [{ message: { content: '{"risk_type":"network_target","risk_subtype":"teleport","confidence":"high","reason":"?"}' } }] });
  try {
    const r = await classifyToolRisk('mystery_tool', null, null, openaiConfig);
    assert.strictEqual(r, null);
  } finally { restoreFetch(); }
});

test('classifyToolRisk: network error → returns null', async () => {
  globalThis.fetch = async () => { throw new Error('ECONNREFUSED'); };
  try {
    const r = await classifyToolRisk('some_tool', null, null, openaiConfig);
    assert.strictEqual(r, null);
  } finally { restoreFetch(); }
});

test('classifyToolRisk anthropic: valid response → structured result', async () => {
  mockFetch({
    content: [{ text: '{"risk_type":"shell_command","risk_subtype":"execute","confidence":"high","reason":"runs commands"}' }],
  });
  try {
    const r = await classifyToolRisk('run_command', 'Runs a shell command', null, anthropicConfig);
    assert.ok(r !== null);
    assert.strictEqual(r!.riskType, 'shell_command');
    assert.strictEqual(r!.riskSubtype, 'execute');
  } finally { restoreFetch(); }
});

test('classifyToolRisk: request includes tool name, description, and param names', async () => {
  let capturedMessages: Array<{ role: string; content: string }> | null = null;
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse((init?.body as string) ?? '{}') as { messages?: typeof capturedMessages };
    capturedMessages = body.messages ?? null;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: '{"risk_type":"network_target","risk_subtype":"read","confidence":"high","reason":"reads"}' } }],
      }),
      text: async () => '',
    } as unknown as Response;
  };
  try {
    await classifyToolRisk(
      'search_slack',
      'Searches Slack messages',
      JSON.stringify({ properties: { query: {}, limit: {} } }),
      openaiConfig,
    );
    const userContent = capturedMessages?.find(m => m.role === 'user')?.content ?? '';
    assert.ok(userContent.includes('search_slack'),      'request body should include tool name');
    assert.ok(userContent.includes('Searches Slack messages'), 'request body should include description');
    assert.ok(userContent.includes('query'),             'request body should include param names');
  } finally { restoreFetch(); }
});
