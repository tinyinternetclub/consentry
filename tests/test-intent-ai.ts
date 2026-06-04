import assert from "node:assert/strict";
import test from "node:test";

import { analyzeIntent, classifyToolRisk, type IntentApiConfig } from "../src/intent/index.js";
import type { AnnotatedArgument } from "../src/policy/types.js";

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
