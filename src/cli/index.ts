import { startProxy } from '../proxy/index.js';
import { startApi } from '../api/index.js';

const API_BASE = 'http://localhost:9100';
const argv = process.argv.slice(2); // drop 'node' and script path
const subcommand = argv[0];

// Wraps fetch with a friendly error for when the proxy isn't running
async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    console.error('Error: Cannot connect to Consentry API on port 9100.');
    console.error('Is the proxy running?  consentry wrap -- <command>');
    process.exit(1);
  }
}

// ─── consentry wrap ───────────────────────────────────────────────────────────

if (subcommand === 'wrap') {
  // Everything after '--' is the real server command + args
  // e.g. consentry wrap -- npx @modelcontextprotocol/server-github
  const separatorIndex = argv.indexOf('--');

  if (separatorIndex === -1 || separatorIndex === argv.length - 1) {
    console.error('Usage: consentry wrap -- <command> [args...]');
    process.exit(1);
  }

  const [command, ...args] = argv.slice(separatorIndex + 1);
  startApi();
  startProxy(command, args);

// ─── consentry pending ────────────────────────────────────────────────────────

} else if (subcommand === 'pending') {
  const res = await apiFetch(`${API_BASE}/api/consent/pending`);
  if (!res.ok) {
    console.error(`Error: ${res.status} ${res.statusText} — is consentry running?`);
    process.exit(1);
  }

  const records = await res.json() as Array<{
    id: string;
    tool_name: string;
    execution_summary: string;
    risk_category: string;
    risk_level: string;
    created_at: string;
  }>;

  if (records.length === 0) {
    console.log('No pending consent requests.');
  } else {
    console.log(`\nPending consent requests (${records.length}):\n`);
    for (const [i, r] of records.entries()) {
      const args = (() => {
        try { return JSON.parse(r.execution_summary); } catch { return r.execution_summary; }
      })();
      console.log(`  [${i + 1}] ${r.tool_name} — ${r.risk_category} (${r.risk_level})`);
      console.log(`      ID:      ${r.id}`);
      console.log(`      Args:    ${JSON.stringify(args)}`);
      console.log(`      Created: ${r.created_at}`);
      console.log(`      Approve: consentry approve ${r.id}`);
      console.log(`      Deny:    consentry deny ${r.id}\n`);
    }
  }

// ─── consentry approve <id> [--scope once|session] ───────────────────────────

} else if (subcommand === 'approve') {
  const id = argv[1];
  if (!id) {
    console.error('Usage: consentry approve <id> [--scope once|session]');
    process.exit(1);
  }

  const scopeFlag = argv.indexOf('--scope');
  const scope = scopeFlag !== -1 ? argv[scopeFlag + 1] : 'once';

  if (scope !== 'once' && scope !== 'session') {
    console.error('--scope must be "once" or "session"');
    process.exit(1);
  }

  const res = await apiFetch(`${API_BASE}/api/consent/${id}/approve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scope }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error(`Error ${res.status}: ${body}`);
    process.exit(1);
  }

  const result = await res.json() as { id: string; status: string; scope: string };
  console.log(`✅ Approved (${result.scope}): ${result.id}`);

// ─── consentry deny <id> ─────────────────────────────────────────────────────

} else if (subcommand === 'deny') {
  const id = argv[1];
  if (!id) {
    console.error('Usage: consentry deny <id>');
    process.exit(1);
  }

  const res = await apiFetch(`${API_BASE}/api/consent/${id}/deny`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });

  if (!res.ok) {
    const body = await res.text();
    console.error(`Error ${res.status}: ${body}`);
    process.exit(1);
  }

  const result = await res.json() as { id: string; status: string };
  console.log(`🚫 Denied: ${result.id}`);

// ─── unknown ──────────────────────────────────────────────────────────────────

} else {
  console.error(`Unknown command: ${subcommand}`);
  console.error('');
  console.error('Usage:');
  console.error('  consentry wrap -- <command> [args...]');
  console.error('  consentry pending');
  console.error('  consentry approve <id> [--scope once|session]');
  console.error('  consentry deny <id>');
  process.exit(1);
}
