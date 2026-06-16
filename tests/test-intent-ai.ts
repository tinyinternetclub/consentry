import assert from "node:assert/strict";
import test from "node:test";

import {
  analyzeIntent,
  analyzeIntentTier1,
  classifyToolRisk,
  isRetryableDiagnostic,
  type ClassifyDiagnostic,
  type IntentApiConfig,
} from "../src/intent/index.js";
import type { AnnotatedArgument } from "../src/policy/types.js";

const openaiConfig: IntentApiConfig = {
  provider: "openai-compatible",
  baseUrl: "https://fake.example/v1",
  apiKey: null,
  model: "fake-model",
  timeoutMs: 5_000,
};

function withFetch(impl: typeof fetch, fn: () => Promise<void>): Promise<void> {
  const original = globalThis.fetch;
  globalThis.fetch = impl;
  return fn().finally(() => { globalThis.fetch = original; });
}

function chatResponse(content: string): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function createJsonResponse(payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

test("classifyToolRisk parses deterministic OpenAI-compatible responses", async () => {
  const originalFetch = globalThis.fetch;
  let requestCount = 0;

  globalThis.fetch = (async (input, init) => {
    requestCount += 1;
    assert.equal(String(input), "https://fake-risk.example/v1/chat/completions");
    assert.equal(init?.method, "POST");

    const parsed = JSON.parse(String(init?.body)) as {
      model: string;
      messages: Array<{ role: string; content: string }>;
    };
    assert.equal(parsed.model, "fake-risk-model");
    assert.match(parsed.messages[1]?.content ?? "", /Tool: gmail_create_draft/);

    return createJsonResponse({
      choices: [
        {
          message: {
            content: "```json\n{\"riskType\":\"network_target\",\"riskSubtype\":\"network_send\",\"confidence\":\"high\",\"reason\":\"Draft creation sends outbound email content.\",\"expectedBehavior\":\"calls the Gmail API to create a draft addressed to a recipient\"}\n```",
          },
        },
      ],
    });
  }) as typeof fetch;

  try {
    const config: IntentApiConfig = {
      provider: "openai-compatible",
      baseUrl: "https://fake-risk.example/v1",
      apiKey: null,
      model: "fake-risk-model",
      timeoutMs: 5_000,
    };

    const result = await classifyToolRisk(
      "gmail_create_draft",
      "Creates a draft email with recipients and body content.",
      JSON.stringify({ properties: { to: {}, subject: {}, body: {} } }),
      config,
    );

    assert.deepEqual(result, {
      riskType: "network_target",
      riskSubtype: "network_send",
      confidence: "high",
      reason: "Draft creation sends outbound email content.",
      expectedBehavior: "calls the Gmail API to create a draft addressed to a recipient",
    });
    assert.equal(requestCount, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("analyzeIntent escalates unknown Tier 1 cases to the deterministic API stub", async () => {
  const originalFetch = globalThis.fetch;
  let requestCount = 0;

  globalThis.fetch = (async (input, init) => {
    requestCount += 1;
    assert.equal(String(input), "https://fake-intent.example/v1/chat/completions");
    assert.equal(init?.method, "POST");

    const parsed = JSON.parse(String(init?.body)) as {
      model: string;
      messages: Array<{ role: string; content: string }>;
    };
    assert.equal(parsed.model, "fake-intent-model");
    assert.match(parsed.messages[1]?.content ?? "", /Tool: gmail_create_draft/);
    assert.match(parsed.messages[1]?.content ?? "", /Agent declared intent types: \[\"read\"\]/);

    return createJsonResponse({
      choices: [
        {
          message: {
            content: "{\"match\":\"suspicious\",\"reason\":\"The tool creates outbound draft content while the agent only claimed a read intent.\"}",
          },
        },
      ],
    });
  }) as typeof fetch;

  try {
    const config: IntentApiConfig = {
      provider: "openai-compatible",
      baseUrl: "https://fake-intent.example/v1",
      apiKey: null,
      model: "fake-intent-model",
      timeoutMs: 5_000,
    };
    const annotations: AnnotatedArgument[] = [
      { argName: "content", argValue: null, riskType: "unknown", confidence: "low" },
    ];

    const result = await analyzeIntent(
      ["read"],
      "I only need to read the mailbox state.",
      "gmail_create_draft",
      annotations,
      config,
    );

    assert.deepEqual(result, {
      match: "suspicious",
      reason: "The tool creates outbound draft content while the agent only claimed a read intent.",
      tier: "api",
    });
    assert.equal(requestCount, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// ── classifyToolRisk: anthropic provider branch ────────────────────────────
test("classifyToolRisk: anthropic provider uses /v1/messages and the content[] shape", async () => {
  let url = "";
  let hadApiKey = false;
  await withFetch((async (input, init) => {
    url = String(input);
    hadApiKey = Boolean((init?.headers as Record<string, string>)?.["x-api-key"]);
    return new Response(JSON.stringify({
      content: [{ text: JSON.stringify({
        riskType: "shell_command", riskSubtype: "execute",
        confidence: "high", reason: "runs a command", expectedBehavior: "runs a local command",
      }) }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch, async () => {
    const result = await classifyToolRisk("run_cmd", "Runs a shell command.", null, {
      ...openaiConfig, provider: "anthropic", baseUrl: "https://api.anthropic.com", apiKey: "k",
    });
    assert.equal(result?.riskType, "shell_command");
    assert.equal(result?.riskSubtype, "execute");
  });
  assert.match(url, /\/v1\/messages$/);
  assert.ok(hadApiKey, "anthropic path should send x-api-key");
});

// ── classifyToolRisk: failure & fallback paths ─────────────────────────────
test("classifyToolRisk: HTTP error returns null and reports an http diagnostic", async () => {
  const diags: ClassifyDiagnostic[] = [];
  await withFetch((async () => new Response("rate limited", { status: 429 })) as typeof fetch, async () => {
    const result = await classifyToolRisk("x", null, null, openaiConfig, null, null, (d) => diags.push(d));
    assert.equal(result, null);
  });
  assert.equal(diags.length, 1);
  assert.equal(diags[0].stage, "http");
  assert.equal(diags[0].status, 429);
});

test("classifyToolRisk: out-of-taxonomy output returns null with an 'invalid' diagnostic", async () => {
  const diags: ClassifyDiagnostic[] = [];
  await withFetch((async () => chatResponse(JSON.stringify({ riskType: "banana", riskSubtype: "read" }))) as typeof fetch, async () => {
    const result = await classifyToolRisk("x", null, null, openaiConfig, null, null, (d) => diags.push(d));
    assert.equal(result, null);
  });
  assert.equal(diags[0]?.stage, "invalid");
});

test("classifyToolRisk: unparseable body returns null with a 'parse' diagnostic", async () => {
  const diags: ClassifyDiagnostic[] = [];
  await withFetch((async () => chatResponse("not json at all")) as typeof fetch, async () => {
    const result = await classifyToolRisk("x", null, null, openaiConfig, null, null, (d) => diags.push(d));
    assert.equal(result, null);
  });
  assert.equal(diags[0]?.stage, "parse");
});

test("classifyToolRisk: accepts legacy snake_case field names", async () => {
  await withFetch((async () => chatResponse(JSON.stringify({
    risk_type: "network_target", risk_subtype: "read", confidence: "high", reason: "r",
  }))) as typeof fetch, async () => {
    const result = await classifyToolRisk("x", null, null, openaiConfig);
    assert.equal(result?.riskType, "network_target");
    assert.equal(result?.riskSubtype, "read");
  });
});

test("classifyToolRisk: includes connector + server context + param descriptions in the prompt", async () => {
  let userMsg = "";
  await withFetch((async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { messages: Array<{ content: string }> };
    userMsg = body.messages[1]?.content ?? "";
    return chatResponse(JSON.stringify({ riskType: "none", riskSubtype: "read", confidence: "high", reason: "r" }));
  }) as typeof fetch, async () => {
    await classifyToolRisk(
      "my_tool", "Does a thing.",
      JSON.stringify({ properties: { url: { type: "string", description: "the endpoint to call" } } }),
      openaiConfig, "Acme Connector", "remote server (https://acme.example)",
    );
  });
  assert.match(userMsg, /Connector: Acme Connector/);
  assert.match(userMsg, /Server: remote server \(https:\/\/acme\.example\)/);
  assert.match(userMsg, /the endpoint to call/); // param description rendered, not just the name
});

// ── isRetryableDiagnostic ──────────────────────────────────────────────────
test("isRetryableDiagnostic: transient stages retry, terminal ones do not", () => {
  assert.equal(isRetryableDiagnostic({ stage: "timeout" }), true);
  assert.equal(isRetryableDiagnostic({ stage: "network" }), true);
  assert.equal(isRetryableDiagnostic({ stage: "http", status: 429 }), true);
  assert.equal(isRetryableDiagnostic({ stage: "http", status: 503 }), true);
  assert.equal(isRetryableDiagnostic({ stage: "http", status: 402 }), false); // out of credits — don't retry
  assert.equal(isRetryableDiagnostic({ stage: "http", status: 400 }), false);
  assert.equal(isRetryableDiagnostic({ stage: "parse" }), false);
  assert.equal(isRetryableDiagnostic({ stage: "invalid" }), false);
});

// ── analyzeIntentTier1: keyword matching ───────────────────────────────────
test("analyzeIntentTier1: aligned intent is plausible, misaligned is suspicious", () => {
  const fs: AnnotatedArgument[] = [{ argName: "path", argValue: null, riskType: "filesystem_path", confidence: "high" }];
  const shell: AnnotatedArgument[] = [{ argName: "cmd", argValue: null, riskType: "shell_command", confidence: "high" }];

  assert.equal(analyzeIntentTier1(["read"], fs).match, "plausible");
  assert.equal(analyzeIntentTier1(["read"], shell).match, "suspicious"); // read doesn't map to shell
  assert.equal(analyzeIntentTier1(null, fs).match, "unknown");
  assert.equal(analyzeIntentTier1(["sklfjsd"], fs).match, "unknown"); // unrecognized intent
});
