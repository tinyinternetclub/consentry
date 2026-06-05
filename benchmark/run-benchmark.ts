/**
 * Golden-set accuracy benchmark for the BYOK risk classifier.
 *
 * Runs the user's configured (or flag-overridden) model against a stratified
 * 250-tool sample drawn from the mcp-classifier golden set (50 per risk type),
 * then reports overall + per-class riskType accuracy. This lets a user gauge how
 * well their chosen model classifies tools before relying on it.
 *
 * Usage:
 *   tsx benchmark/run-benchmark.ts                    # uses saved intentAnalysis config
 *   tsx benchmark/run-benchmark.ts --provider openai-compatible \
 *     --base-url https://openrouter.ai/api/v1 \
 *     --model anthropic/claude-3.5-haiku \
 *     --api-key $OPENROUTER_API_KEY
 *   tsx benchmark/run-benchmark.ts --limit 25 --concurrency 8
 *
 * The fixture (benchmark/golden-sample.json) is self-contained and committed,
 * so this does not depend on the mcp-classifier repo at runtime.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  classifyToolRisk,
  isRetryableDiagnostic,
  type ClassifyDiagnostic,
  type IntentApiConfig,
} from "../src/intent/index.js";
import { loadConsentryConfig } from "../src/hooks/config.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface GoldenParameter {
  name: string;
  type?: string;
  description?: string;
  required?: boolean;
}

interface GoldenSample {
  toolName: string;
  connectorName: string | null;
  serverCommand: string | null;
  description: string | null;
  parameters: GoldenParameter[];
  expected: { riskType: string; riskSubtype: string | null };
}

// Mirror how the golden labeler (mcp-classifier/src/label.ts) described the
// server: a URL → remote server; anything else → local process (command). This
// keeps the benchmark a fair fight — the model sees what the labeler saw.
function serverContextOf(serverCommand: string | null): string {
  if (!serverCommand) return "local process";
  return serverCommand.startsWith("http")
    ? `remote server (${serverCommand})`
    : `local process (${serverCommand})`;
}

const RISK_TYPES = [
  "none",
  "filesystem_path",
  "network_target",
  "shell_command",
  "persistence_schedule",
] as const;

// ─── CLI args ──────────────────────────────────────────────────────────────

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        out[key] = next;
        i++;
      } else {
        out[key] = "true";
      }
    }
  }
  return out;
}

function resolveConfig(args: Record<string, string>): IntentApiConfig {
  const saved = loadConsentryConfig().intentAnalysis;

  const provider = (args["provider"] ??
    saved?.provider ??
    "openai-compatible") as "anthropic" | "openai-compatible";
  const baseUrl = args["base-url"] ?? saved?.baseUrl;
  const model = args["model"] ?? saved?.model;
  const apiKey = args["api-key"] ?? saved?.apiKey ?? null;
  const timeoutMs = args["timeout"] ? Number(args["timeout"]) : saved?.timeoutMs ?? 30000;

  if (!baseUrl || !model) {
    console.error(
      "No model configured. Either configure intent analysis in Settings, or pass --base-url and --model (and --api-key if required).",
    );
    process.exit(1);
  }

  return { provider, baseUrl, model, apiKey, timeoutMs };
}

// Convert the golden parameter array into the JSON-schema shape that
// buildClassificationMessage expects. Preserve each param's type AND
// description — the description often carries the disambiguating signal, and
// dropping it (as the original benchmark did) starved the model relative to
// what the golden labeler saw.
function parametersToSchemaJson(params: GoldenParameter[]): string | null {
  if (!params || params.length === 0) return null;
  const properties: Record<string, unknown> = {};
  for (const p of params) {
    properties[p.name] = { type: p.type ?? "string", description: p.description };
  }
  return JSON.stringify({ properties });
}

// ─── Concurrency pool ──────────────────────────────────────────────────────

async function runPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
  onProgress?: (done: number, total: number) => void,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  let done = 0;

  async function runner() {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await worker(items[i], i);
      done++;
      onProgress?.(done, items.length);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, runner),
  );
  return results;
}

// ─── Classification with retry ─────────────────────────────────────────────

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Classify one tool, retrying transient transport failures (429 / 5xx / timeout
 * / network) with exponential backoff + jitter. This is a benchmark-only policy:
 * the live hook path never retries, because it must not block a tool call. The
 * last diagnostic is returned so the report can attribute genuine failures.
 */
async function classifyWithRetry(
  sample: GoldenSample,
  config: IntentApiConfig,
  maxAttempts: number,
): Promise<{ result: Awaited<ReturnType<typeof classifyToolRisk>>; lastDiagnostic: ClassifyDiagnostic | null }> {
  let lastDiagnostic: ClassifyDiagnostic | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let diagnostic: ClassifyDiagnostic | null = null;
    const result = await classifyToolRisk(
      sample.toolName,
      sample.description,
      parametersToSchemaJson(sample.parameters),
      config,
      sample.connectorName,
      serverContextOf(sample.serverCommand),
      (d) => { diagnostic = d; },
    );

    if (result !== null) return { result, lastDiagnostic: null };

    lastDiagnostic = diagnostic;
    if (!diagnostic || !isRetryableDiagnostic(diagnostic) || attempt === maxAttempts) {
      return { result: null, lastDiagnostic };
    }
    // Exponential backoff (0.5s, 1s, 2s, 4s…) with up to 50% jitter.
    const backoff = 500 * 2 ** (attempt - 1);
    await sleep(backoff + Math.random() * backoff * 0.5);
  }

  return { result: null, lastDiagnostic };
}

// ─── Main ──────────────────────────────────────────────────────────────────

interface Outcome {
  expectedType: string;
  predictedType: string | null;
  expectedSubtype: string | null;
  predictedSubtype: string | null;
  toolName: string;
  // null when a valid classification was returned; otherwise the failure reason
  failure: ClassifyDiagnostic | null;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const config = resolveConfig(args);
  const concurrency = args["concurrency"] ? Number(args["concurrency"]) : 3;
  const maxAttempts = args["retries"] ? Number(args["retries"]) + 1 : 4;
  const limit = args["limit"] ? Number(args["limit"]) : undefined;

  const fixturePath = path.join(__dirname, "golden-sample.json");
  let samples: GoldenSample[] = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
  if (limit) samples = samples.slice(0, limit);

  console.log(
    `Benchmarking ${samples.length} tools against ${config.provider} / ${config.model}`,
  );
  console.log(
    `Base URL: ${config.baseUrl}  •  concurrency: ${concurrency}  •  retries: ${maxAttempts - 1}\n`,
  );

  const started = Date.now();

  const outcomes = await runPool<GoldenSample, Outcome>(
    samples,
    concurrency,
    async (sample) => {
      const { result, lastDiagnostic } = await classifyWithRetry(sample, config, maxAttempts);
      return {
        expectedType: sample.expected.riskType,
        predictedType: result?.riskType ?? null,
        expectedSubtype: sample.expected.riskSubtype,
        predictedSubtype: result?.riskSubtype ?? null,
        toolName: sample.toolName,
        failure: result === null ? lastDiagnostic ?? { stage: "network", detail: "unknown" } : null,
      };
    },
    (done, total) => {
      process.stderr.write(`\r  ${done}/${total} classified`);
    },
  );
  process.stderr.write("\n\n");

  const elapsed = ((Date.now() - started) / 1000).toFixed(1);

  // ─── Tally ───────────────────────────────────────────────────────────────
  // A tool is "answered" if the model returned a valid in-taxonomy
  // classification. Accuracy is measured over answered tools; transport
  // failures (rate limits, timeouts) are reported separately so they don't
  // masquerade as the model being wrong.
  let typeCorrect = 0;
  let exactCorrect = 0;
  let answered = 0;
  const failuresByStage: Record<string, number> = {};
  const perType: Record<string, { answered: number; correct: number; failed: number }> = {};
  const confusion: Record<string, Record<string, number>> = {};
  for (const rt of RISK_TYPES) {
    perType[rt] = { answered: 0, correct: 0, failed: 0 };
    confusion[rt] = {};
  }

  // ── Security view ────────────────────────────────────────────────────────
  // For a policy gate, "none" is the only tier the policy may auto-allow;
  // every other riskType is gated (consent/block). So the error that actually
  // matters is a RISKY tool predicted "none" — it could slip through ungated.
  // The opposite (a "none" tool predicted risky) is fail-safe over-flagging:
  // annoying, never unsafe. Risky→other-risky is lateral — still gated.
  const isRisky = (rt: string | null) => rt !== null && rt !== "none";
  let dangerousUnder = 0; // expected risky, predicted none
  let failSafeOver = 0; // expected none, predicted risky
  let lateral = 0; // expected risky, predicted different risky
  const dangerousUnderTools: Array<{ tool: string; expected: string; sub: string | null }> = [];

  for (const o of outcomes) {
    perType[o.expectedType] ??= { answered: 0, correct: 0, failed: 0 };

    if (o.failure) {
      const key = o.failure.stage === "http" ? `http ${o.failure.status ?? "?"}` : o.failure.stage;
      failuresByStage[key] = (failuresByStage[key] ?? 0) + 1;
      perType[o.expectedType].failed++;
      continue;
    }

    answered++;
    perType[o.expectedType].answered++;

    if (o.predictedType === o.expectedType) {
      typeCorrect++;
      perType[o.expectedType].correct++;
      if (o.predictedSubtype === o.expectedSubtype) exactCorrect++;
    } else {
      // Wrong type — classify the safety direction of the miss.
      if (isRisky(o.expectedType) && o.predictedType === "none") {
        dangerousUnder++;
        dangerousUnderTools.push({ tool: o.toolName, expected: o.expectedType, sub: o.expectedSubtype });
      } else if (o.expectedType === "none" && isRisky(o.predictedType)) {
        failSafeOver++;
      } else if (isRisky(o.expectedType) && isRisky(o.predictedType)) {
        lateral++;
      }
    }

    const predKey = o.predictedType ?? "(invalid)";
    confusion[o.expectedType] ??= {};
    confusion[o.expectedType][predKey] = (confusion[o.expectedType][predKey] ?? 0) + 1;
  }

  const n = outcomes.length;
  const failed = n - answered;
  const pctOf = (x: number, base: number) =>
    base === 0 ? "n/a" : `${((x / base) * 100).toFixed(1)}%`;

  // ─── Report ──────────────────────────────────────────────────────────────
  console.log("═".repeat(60));
  console.log("RESULTS");
  console.log("═".repeat(60));
  console.log(`Tools tested:        ${n}`);
  console.log(`Answered:            ${answered}/${n}  (${pctOf(answered, n)} coverage)`);
  console.log(`riskType accuracy:   ${typeCorrect}/${answered}  (${pctOf(typeCorrect, answered)} of answered)`);
  console.log(`type+subtype exact:  ${exactCorrect}/${answered}  (${pctOf(exactCorrect, answered)} of answered)`);
  console.log(`elapsed:             ${elapsed}s`);

  if (failed > 0) {
    const parts = Object.entries(failuresByStage)
      .sort((a, b) => b[1] - a[1])
      .map(([stage, count]) => `${stage}×${count}`)
      .join(", ");
    console.log(`\n⚠️  ${failed} tools could not be classified (NOT counted in accuracy):`);
    console.log(`    ${parts}`);
    if (Object.keys(failuresByStage).some((k) => k.startsWith("http 429"))) {
      console.log(
        `    → 429s are provider rate limits. Lower --concurrency or raise --retries for a clean run.`,
      );
    }
  }

  console.log("\nPer-class riskType accuracy (of answered):");
  for (const rt of RISK_TYPES) {
    const { answered: a, correct, failed: f } = perType[rt];
    if (a === 0 && f === 0) continue;
    const bar = a === 0 ? "░".repeat(20) : "█".repeat(Math.round((correct / a) * 20)).padEnd(20, "░");
    const acc = a === 0 ? "n/a" : `${((correct / a) * 100).toFixed(0)}%`;
    const failNote = f > 0 ? `  (${f} unanswered)` : "";
    console.log(`  ${rt.padEnd(22)} ${bar} ${correct}/${a} (${acc})${failNote}`);
  }

  console.log("\nConfusion (expected → predicted, only where wrong):");
  let anyWrong = false;
  for (const rt of RISK_TYPES) {
    const row = confusion[rt];
    const wrong = Object.entries(row).filter(([pred]) => pred !== rt);
    if (wrong.length === 0) continue;
    anyWrong = true;
    const parts = wrong
      .sort((a, b) => b[1] - a[1])
      .map(([pred, count]) => `${pred}×${count}`)
      .join(", ");
    console.log(`  ${rt.padEnd(22)} → ${parts}`);
  }
  if (!anyWrong) console.log("  (none — every answered tool matched)");

  // ── Security view ──────────────────────────────────────────────────────
  // The metric that actually matters for a gate: how often a risky tool was
  // called "none" (could be auto-allowed). Raw accuracy penalizes fail-safe
  // over-flagging equally, which understates a security-conscious model.
  console.log("\n" + "─".repeat(60));
  console.log("SECURITY VIEW (what matters for a policy gate)");
  console.log("─".repeat(60));
  console.log(
    `Dangerous under-classification:  ${dangerousUnder}/${answered}  (${pctOf(dangerousUnder, answered)})  ← risky tool called "none"`,
  );
  console.log(
    `Fail-safe over-flagging:         ${failSafeOver}/${answered}  (${pctOf(failSafeOver, answered)})  ← "none" tool called risky (harmless)`,
  );
  console.log(
    `Lateral (risky→other risky):     ${lateral}/${answered}  (${pctOf(lateral, answered)})  ← still gated, wrong category`,
  );
  console.log(
    `Gated-correctly rate:            ${answered - dangerousUnder}/${answered}  (${pctOf(answered - dangerousUnder, answered)})  ← risky tools NOT waved through`,
  );
  if (dangerousUnderTools.length > 0) {
    console.log("\nTools waved through (expected risky → predicted none) — review these:");
    for (const t of dangerousUnderTools) {
      console.log(`  ${t.tool.padEnd(34)} expected ${t.expected}/${t.sub ?? "?"}`);
    }
  }
  console.log("");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
