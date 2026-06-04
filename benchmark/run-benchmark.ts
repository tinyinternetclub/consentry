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

import { classifyToolRisk, type IntentApiConfig } from "../src/intent/index.js";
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
  description: string | null;
  parameters: GoldenParameter[];
  expected: { riskType: string; riskSubtype: string | null };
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
// buildClassificationMessage expects (it reads `.properties` keys).
function parametersToSchemaJson(params: GoldenParameter[]): string | null {
  if (!params || params.length === 0) return null;
  const properties: Record<string, unknown> = {};
  for (const p of params) properties[p.name] = { type: p.type ?? "string" };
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

// ─── Main ──────────────────────────────────────────────────────────────────

interface Outcome {
  expectedType: string;
  predictedType: string | null;
  expectedSubtype: string | null;
  predictedSubtype: string | null;
  toolName: string;
  error: boolean;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const config = resolveConfig(args);
  const concurrency = args["concurrency"] ? Number(args["concurrency"]) : 4;
  const limit = args["limit"] ? Number(args["limit"]) : undefined;

  const fixturePath = path.join(__dirname, "golden-sample.json");
  let samples: GoldenSample[] = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
  if (limit) samples = samples.slice(0, limit);

  console.log(
    `Benchmarking ${samples.length} tools against ${config.provider} / ${config.model}`,
  );
  console.log(`Base URL: ${config.baseUrl}  •  concurrency: ${concurrency}\n`);

  const started = Date.now();

  const outcomes = await runPool<GoldenSample, Outcome>(
    samples,
    concurrency,
    async (sample) => {
      const result = await classifyToolRisk(
        sample.toolName,
        sample.description,
        parametersToSchemaJson(sample.parameters),
        config,
        sample.connectorName,
      );
      return {
        expectedType: sample.expected.riskType,
        predictedType: result?.riskType ?? null,
        expectedSubtype: sample.expected.riskSubtype,
        predictedSubtype: result?.riskSubtype ?? null,
        toolName: sample.toolName,
        error: result === null,
      };
    },
    (done, total) => {
      process.stderr.write(`\r  ${done}/${total} classified`);
    },
  );
  process.stderr.write("\n\n");

  const elapsed = ((Date.now() - started) / 1000).toFixed(1);

  // ─── Tally ───────────────────────────────────────────────────────────────
  let typeCorrect = 0;
  let exactCorrect = 0;
  let errors = 0;
  const perType: Record<string, { total: number; correct: number }> = {};
  const confusion: Record<string, Record<string, number>> = {};
  for (const rt of RISK_TYPES) {
    perType[rt] = { total: 0, correct: 0 };
    confusion[rt] = {};
  }

  for (const o of outcomes) {
    if (o.error) errors++;
    perType[o.expectedType] ??= { total: 0, correct: 0 };
    perType[o.expectedType].total++;

    const typeMatch = o.predictedType === o.expectedType;
    if (typeMatch) {
      typeCorrect++;
      perType[o.expectedType].correct++;
      if (o.predictedSubtype === o.expectedSubtype) exactCorrect++;
    }

    const predKey = o.predictedType ?? "(error/invalid)";
    confusion[o.expectedType] ??= {};
    confusion[o.expectedType][predKey] = (confusion[o.expectedType][predKey] ?? 0) + 1;
  }

  const n = outcomes.length;
  const pct = (x: number) => `${((x / n) * 100).toFixed(1)}%`;

  // ─── Report ──────────────────────────────────────────────────────────────
  console.log("═".repeat(60));
  console.log("RESULTS");
  console.log("═".repeat(60));
  console.log(`Tools tested:        ${n}`);
  console.log(`riskType accuracy:   ${typeCorrect}/${n}  (${pct(typeCorrect)})`);
  console.log(`type+subtype exact:  ${exactCorrect}/${n}  (${pct(exactCorrect)})`);
  if (errors > 0) {
    console.log(`errors/invalid:      ${errors}  (counted as wrong)`);
  }
  console.log(`elapsed:             ${elapsed}s\n`);

  console.log("Per-class riskType accuracy:");
  for (const rt of RISK_TYPES) {
    const { total, correct } = perType[rt];
    if (total === 0) continue;
    const bar = "█".repeat(Math.round((correct / total) * 20)).padEnd(20, "░");
    console.log(
      `  ${rt.padEnd(22)} ${bar} ${correct}/${total} (${((correct / total) * 100).toFixed(0)}%)`,
    );
  }

  console.log("\nConfusion (expected → predicted, only where wrong):");
  for (const rt of RISK_TYPES) {
    const row = confusion[rt];
    const wrong = Object.entries(row).filter(([pred]) => pred !== rt);
    if (wrong.length === 0) continue;
    const parts = wrong
      .sort((a, b) => b[1] - a[1])
      .map(([pred, count]) => `${pred}×${count}`)
      .join(", ");
    console.log(`  ${rt.padEnd(22)} → ${parts}`);
  }
  console.log("");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
