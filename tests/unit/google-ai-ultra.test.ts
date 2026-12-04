import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuthStorage } from "@oh-my-pi/pi-ai/auth-storage";
import type { Context, Model } from "@oh-my-pi/pi-ai";
import { Effort } from "@oh-my-pi/pi-catalog/effort";
import { registerOAuthProvider } from "@oh-my-pi/pi-ai/oauth";
import { generateDpopKey } from "@oh-my-pi/pi-ai/oauth/dpop";
import {
  OPENCLAW_GOOGLE_AI_ULTRA_CLIENT,
  openClawGoogleOAuthProvider,
  refreshOpenClawCredential,
} from "../../google-ai-ultra/auth";
import { buildOpenClawInteractionsRequest, sanitizeSurrogates } from "../../google-ai-ultra/request";
import type { OpenClawInteractionsRequest } from "../../google-ai-ultra/request";
import { streamOpenClawInteractions } from "../../google-ai-ultra/index";

registerOAuthProvider(openClawGoogleOAuthProvider);

const model: Model<"google-interactions"> = {
  id: "gemini-4-hydrogen",
  name: "Gemini 4 Hydrogen",
  provider: "google-ai-ultra",
  api: "google-interactions",
  identity: { class: "gemini" },
  compat: undefined,
  baseUrl: "https://generativelanguage.googleapis.com/v1beta",
  reasoning: true,
  input: ["text", "image"],
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  contextWindow: 1_048_576,
  maxTokens: 65_536,
};

const usage = {
  input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

const readTool = {
  name: "read",
  description: "Read a file",
  parameters: {
    type: "object",
    properties: { path: { type: "string" } },
    required: ["path"],
    additionalProperties: false,
  },
};

function conversation(): Context {
  return {
    systemPrompt: ["Test system instruction."],
    tools: [readTool] as never,
    messages: [
      { role: "user", content: "hello", timestamp: 1 },
      {
        role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
        model: "gemini-4-hydrogen", usage, stopReason: "toolUse", timestamp: 2,
        content: [
          { type: "thinking", thinking: "why", thinkingSignature: "sig-1" },
          { type: "text", text: "first" },
          { type: "text", text: "second" },
          { type: "toolCall", id: "call_1", name: "read", arguments: { path: "x" } },
        ],
      },
      {
        role: "toolResult", toolCallId: "call_1", toolName: "read", isError: false, timestamp: 3,
        content: [{ type: "text", text: "contents" }],
      },
      {
        role: "user", timestamp: 4,
        content: [{ type: "text", text: "and this" }, { type: "image", mimeType: "image/png", data: "AAA" }],
      },
    ],
  };
}

const expectedBody: OpenClawInteractionsRequest = {
  model: "gemini-4-hydrogen",
  store: false,
  stream: true,
  system_instruction: "Test system instruction.",
  tools: [{
    type: "function", name: "read", description: "Read a file",
    parameters: {
      type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false,
    },
  }],
  generation_config: { thinking_level: "high", thinking_summaries: "auto", max_output_tokens: 2048 },
  input: [
    { type: "user_input", content: [{ type: "text", text: "hello" }] },
    { type: "thought", signature: "sig-1", summary: [{ type: "text", text: "why" }] },
    { type: "model_output", content: [{ type: "text", text: "first\n\nsecond" }] },
    { type: "function_call", id: "call_1", name: "read", arguments: { path: "x" } },
    {
      type: "function_result", call_id: "call_1", name: "read",
      result: [{ type: "text", text: "contents" }], is_error: false,
    },
    {
      type: "user_input",
      content: [{ type: "text", text: "and this" }, { type: "image", mime_type: "image/png", data: "AAA" }],
    },
  ],
};

test("the body matches OpenClaw's buildGoogleInteractionsParams field for field", () => {
  expect(buildOpenClawInteractionsRequest(model, conversation(), { thinkingLevel: "HIGH", maxTokens: 2048 } as never))
    .toEqual(expectedBody);
});

test("OpenClaw omits the output cap when the caller supplies none", () => {
  const body = buildOpenClawInteractionsRequest(model, conversation(), {});
  expect(body.generation_config?.max_output_tokens).toBeUndefined();
});

test("generation options keep OpenClaw's wire names and thinking summary choice", () => {
  const body = buildOpenClawInteractionsRequest(model, { messages: [] }, {
    temperature: 0.25, topP: 0.8, topK: 40, seed: 97, stopSequences: ["END"], maxTokens: 100,
    thinkingLevel: "XHIGH", hideThinkingSummary: true,
    toolChoice: "auto",
  } as never);
  expect(body.generation_config).toEqual({
    temperature: 0.25, top_p: 0.8, seed: 97, stop_sequences: ["END"], max_output_tokens: 100,
    thinking_level: "high", thinking_summaries: "none", tool_choice: "auto",
  });
});

test("OpenClaw uses the model's supported floor and no summaries when reasoning is disabled", () => {
  const thinkingModel: Model<"google-interactions"> = {
    ...model,
    thinking: { mode: "google-level", efforts: [Effort.Low, Effort.High], requiresEffort: true },
  };
  const body = buildOpenClawInteractionsRequest(thinkingModel, { messages: [] }, { disableReasoning: true } as never);
  expect(body.generation_config).toEqual({ thinking_level: "low", thinking_summaries: "none" });
});

test("system_instruction drops unpaired surrogates", () => {
  const context: Context = { systemPrompt: ["A\uD800B"], messages: [] };
  expect(buildOpenClawInteractionsRequest(model, context, {}).system_instruction).toBe("AB");
});

test("a signed thought with empty text replays as a bare signed thought", () => {
  const context: Context = {
    messages: [{
      role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
      model: "gemini-4-hydrogen", usage, stopReason: "stop", timestamp: 1,
      content: [{ type: "thinking", thinking: "  ", thinkingSignature: "sig-2" }],
    }],
  };
  expect(buildOpenClawInteractionsRequest(model, context, {}).input).toEqual([
    { type: "thought", signature: "sig-2" },
  ]);
});

test("OpenClaw does not add Pi's synthetic thought to an unsigned tool call", () => {
  const context: Context = {
    messages: [{
      role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
      model: "gemini-4-hydrogen", usage, stopReason: "toolUse", timestamp: 1,
      content: [
        { type: "thinking", thinking: "" },
        { type: "toolCall", id: "call_2", name: "read", arguments: {} },
      ],
    }],
  };
  expect(buildOpenClawInteractionsRequest(model, context, {}).input).toEqual([
    { type: "function_call", id: "call_2", name: "read", arguments: {} },
    {
      type: "function_result", call_id: "call_2", name: "read",
      result: [{ type: "text", text: "Tool call interrupted before a result was recorded; its outcome is unknown. Retry only if the operation is read-only or safe to repeat. If it may have had side effects, verify the current state first instead of repeating it." }], is_error: true,
    },
  ]);
});

test("another model's thinking is dropped, not replayed as visible text", () => {
  const context: Context = {
    messages: [{
      role: "assistant", api: "anthropic-messages", provider: "anthropic",
      model: "claude-x", usage, stopReason: "stop", timestamp: 1,
      content: [
        { type: "thinking", thinking: "foreign reasoning", thinkingSignature: "sig-x" },
        { type: "text", text: "answer" },
      ],
    }],
  } as Context;
  expect(buildOpenClawInteractionsRequest(model, context, {}).input).toEqual([
    { type: "model_output", content: [{ type: "text", text: "answer" }] },
  ]);
});

test("OpenClaw applies noncolliding keyword aliases to declarations and replayed arguments", () => {
  const keywordTool = {
    name: "convert", description: "Convert",
    parameters: {
      type: "object",
      properties: { from: { type: "string" }, from_: { type: "string" } },
      required: ["from"], propertyOrdering: ["from_", "from"],
    },
  };
  const context: Context = {
    messages: [{
      role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
      model: "gemini-4-hydrogen", usage, stopReason: "toolUse", timestamp: 1,
      content: [{ type: "toolCall", id: "call", name: "convert", arguments: { from: "original" } }],
    }],
    tools: [keywordTool] as never,
  };
  const body = buildOpenClawInteractionsRequest(model, context, {});
  expect(body.tools?.[0]?.parameters).toMatchObject({
    properties: { from__: { type: "string" }, from_: { type: "string" } },
    required: ["from__"], propertyOrdering: ["from_", "from__"],
  });
  expect(body.input).toEqual([
    { type: "function_call", id: "call", name: "convert", arguments: { from__: "original" } },
    {
      type: "function_result", call_id: "call", name: "convert", is_error: true,
      result: [{ type: "text", text: "Tool call interrupted before a result was recorded; its outcome is unknown. Retry only if the operation is read-only or safe to repeat. If it may have had side effects, verify the current state first instead of repeating it." }],
    },
  ]);
});

test("OpenClaw decodes aliased response arguments before returning the assistant message", async () => {
  const sse = [
    'event: step.start\ndata: {"event_type":"step.start","index":0,"step":{"type":"function_call","id":"call","name":"convert","arguments":{}}}\n\n',
    'event: step.delta\ndata: {"event_type":"step.delta","index":0,"delta":{"type":"arguments_delta","arguments":"{\\"from_\\":\\"value\\"}"}}\n\n',
    'event: step.stop\ndata: {"event_type":"step.stop","index":0}\n\n',
    'event: interaction.completed\ndata: {"event_type":"interaction.completed","interaction":{"status":"completed","usage":{"total_tokens":1}}}\n\n',
  ].join("");
  const context: Context = {
    messages: [],
    tools: [{ name: "convert", description: "", parameters: {
      type: "object", properties: { from: { type: "string" } }, required: ["from"],
    } }] as never,
  };
  const stream = streamOpenClawInteractions(model, context, {
    apiKey: "omp-db-access-token",
    fetch: async () => new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } }),
  } as never);
  const output = await stream.result();
  expect(output.content).toHaveLength(1);
  expect(output.content[0]).toMatchObject({ type: "toolCall", id: "call", name: "convert", arguments: { from: "value" } });
});

test("OpenClaw trims tool call ids before pairing their results", () => {
  const context: Context = {
    messages: [
      {
        role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
        model: "gemini-4-hydrogen", usage, stopReason: "toolUse", timestamp: 1,
        content: [{ type: "toolCall", id: " c ", name: "read", arguments: {} }],
      },
      { role: "toolResult", toolCallId: "c", toolName: "read", isError: false, timestamp: 2, content: [] },
    ],
  };
  expect(buildOpenClawInteractionsRequest(model, context, {}).input).toEqual([
    { type: "function_call", id: "c", name: "read", arguments: {} },
    { type: "function_result", call_id: "c", name: "read", result: [], is_error: false },
  ]);
});

test("OpenClaw replaces a partial aborted text turn with its failure marker", () => {
  const context: Context = {
    messages: [{
      role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
      model: "gemini-4-hydrogen", usage, stopReason: "aborted", timestamp: 1,
      content: [{ type: "text", text: "partial" }],
    }],
  };
  expect(buildOpenClawInteractionsRequest(model, context, {}).input).toEqual([
    { type: "model_output", content: [{ type: "text", text: "[This turn failed before it completed. Do not redo its work without confirming with the user first.]" }] },
  ]);
});

test("OpenClaw drops an aborted foreign thinking turn without visible text", () => {
  const context: Context = {
    messages: [{
      role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
      model: "gemini-4-neon", usage, stopReason: "aborted", timestamp: 1,
      content: [{ type: "thinking", thinking: "incomplete reasoning", thinkingSignature: "old-signature" }],
    }],
  };
  expect(buildOpenClawInteractionsRequest(model, context, {}).input).toEqual([]);
});

test("an errored assistant turn is not replayed", () => {
  const context: Context = {
    messages: [
      { role: "user", content: "hi", timestamp: 1 },
      {
        role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
        model: "gemini-4-hydrogen", usage, stopReason: "error", timestamp: 2,
        content: [{ type: "text", text: "partial" }],
      },
    ],
  };
  expect(buildOpenClawInteractionsRequest(model, context, {}).input).toEqual([
    { type: "user_input", content: [{ type: "text", text: "hi" }] },
  ]);
});

test("OpenClaw preserves duplicate tool declarations in their original order", () => {
  const context: Context = {
    messages: [],
    tools: [
      { name: "a", description: "first", parameters: { type: "object", properties: {} } },
      { name: "b", description: "b", parameters: { type: "object", properties: {} } },
      { name: "a", description: "second", parameters: { type: "object", properties: {} } },
    ] as never,
  };
  expect(buildOpenClawInteractionsRequest(model, context, {}).tools?.map(tool => [tool.name, tool.description]))
    .toEqual([["a", "first"], ["b", "b"], ["a", "second"]]);
});

test("empty user content and empty tool results keep OpenClaw's wire shapes", () => {
  const context: Context = {
    messages: [
      { role: "user", content: [], timestamp: 1 },
      { role: "toolResult", toolCallId: "empty", toolName: "", isError: false, timestamp: 2, content: [] },
    ],
  };
  expect(buildOpenClawInteractionsRequest(model, context, {}).input).toEqual([
    { type: "user_input", content: [{ type: "text", text: " " }] },
    { type: "function_result", call_id: "empty", name: "tool", result: [], is_error: false },
  ]);
});

test("unpaired surrogates are removed, not replaced", () => {
  expect(sanitizeSurrogates("a\uD800b")).toBe("ab");
  expect(sanitizeSurrogates("🙈")).toBe("🙈");
});

const completeSse = [
  'event: step.start\ndata: {"event_type":"step.start","index":0,"step":{"type":"model_output","content":[]}}\n\n',
  'event: step.delta\ndata: {"event_type":"step.delta","index":0,"delta":{"type":"text","text":"Hi"}}\n\n',
  'event: step.stop\ndata: {"event_type":"step.stop","index":0}\n\n',
  'event: interaction.completed\ndata: {"event_type":"interaction.completed","interaction":{"status":"completed","usage":{"total_tokens":12,"total_input_tokens":10,"total_output_tokens":2}}}\n\n',
].join("");

test("the stream sends OpenClaw's URL, exact headers and body exactly once", async () => {
  const captured: { url: string; headers: Record<string, string>; body: unknown }[] = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    captured.push({
      url: String(input), headers: Object.fromEntries(new Headers(init?.headers)), body: JSON.parse(String(init?.body)),
    });
    return new Response(completeSse, { status: 200, headers: { "content-type": "text/event-stream" } });
  }) as never;

  const stream = streamOpenClawInteractions(model, conversation(), {
    apiKey: "omp-db-access-token", thinkingLevel: "HIGH", maxTokens: 2048,
    headers: { Accept: "text/event-stream", "x-goog-api-key": "forbidden", DPoP: "forbidden" },
    fetch: fetchImpl,
  } as never);
  for await (const _ of stream) { /* drain the real SSE parser */ }

  expect(captured).toHaveLength(1);
  expect(captured[0]?.url).toBe("https://generativelanguage.googleapis.com/v1beta/interactions:createPerUserQuota");
  expect(captured[0]?.headers).toEqual({
    authorization: "Bearer omp-db-access-token",
    "content-type": "application/json",
    "user-agent": "openclaw/2026.12.2",
    "x-goog-api-client": "openclaw/2026.12.2",
    "api-revision": "2026-05-20",
  });
  expect(captured[0]?.body).toEqual(expectedBody);
});

test("OMP /login stores OpenClaw's DPoP grant in its SQLite credential DB", async () => {
  const directory = mkdtempSync(join(tmpdir(), "omp-openclaw-auth-"));
  const storage = await AuthStorage.create(join(directory, "agent.db"));
  let authorization: URL | undefined;
  let tokenForm: URLSearchParams | undefined;
  try {
    const login = await storage.oauth.login("google-ai-ultra", {
      fetch: (async (_url: string | URL | Request, init?: RequestInit) => {
        tokenForm = new URLSearchParams(String(init?.body));
        const idToken = `e30.${Buffer.from(JSON.stringify({
          iss: "https://accounts.google.com", aud: OPENCLAW_GOOGLE_AI_ULTRA_CLIENT.clientId,
          sub: "openclaw-account", email: "person@example.com",
          nonce: authorization?.searchParams.get("nonce"), exp: Math.floor(Date.now() / 1000) + 3600,
        })).toString("base64url")}.sig`;
        return Response.json({
          access_token: "omp-db-access-token", refresh_token: "omp-db-refresh-token",
          expires_in: 3600, refresh_token_expires_in: 604800,
          scope: "openid email profile https://www.googleapis.com/auth/generative-language.peruserquota",
          id_token: idToken,
        });
      }) as never,
      onAuth: info => { authorization = new URL(info.url); },
      onPrompt: async () => { throw new Error("Unexpected login prompt"); },
      onManualCodeInput: async () => `http://127.0.0.1:8787/oauth2callback?code=auth-code&state=${authorization?.searchParams.get("state")}`,
    });

    expect(login).toEqual({ type: "oauth", email: "person@example.com", accountId: "openclaw-account" });
    expect(tokenForm?.get("client_id")).toBe(OPENCLAW_GOOGLE_AI_ULTRA_CLIENT.clientId);
    expect(tokenForm?.get("client_secret")).toBe(OPENCLAW_GOOGLE_AI_ULTRA_CLIENT.clientSecret);
    expect(tokenForm?.get("code_verifier")).not.toBeEmpty();
    expect(authorization?.searchParams.get("code_challenge_method")).toBe("S256");
    expect(authorization?.searchParams.get("scope")).toContain("generative-language.peruserquota");

    const stored = storage.credentials.getOAuth("google-ai-ultra");
    expect(stored).toMatchObject({
      type: "oauth", access: "omp-db-access-token", refresh: "omp-db-refresh-token",
      accountId: "openclaw-account", email: "person@example.com",
      dpopKey: { kty: "EC", crv: "P-256" }, refreshExpires: stored?.refreshExpires,
    });
    expect(stored?.refreshExpires).toBeGreaterThan(Date.now());
    expect(await storage.keys.get("google-ai-ultra")).toBe("omp-db-access-token");
  } finally {
    storage.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("OpenClaw refresh retries one nonce challenge and OMP can persist the rotated nonce", async () => {
  const { privateJwk } = await generateDpopKey();
  const requests: { body: URLSearchParams; headers: Headers; redirect: RequestInit["redirect"] }[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    requests.push({ body: new URLSearchParams(String(init?.body)), headers: new Headers(init?.headers), redirect: init?.redirect });
    if (requests.length === 1) {
      return Response.json({ error: "use_dpop_nonce" }, { status: 400, headers: { "DPoP-Nonce": "next-nonce" } });
    }
    return Response.json({ access_token: "refreshed-access", expires_in: 3600 }, { headers: { "DPoP-Nonce": "next-nonce" } });
  }) as typeof fetch;
  try {
    const refreshed = await refreshOpenClawCredential({
      access: "old-access", refresh: "stored-refresh", expires: 0, dpopKey: privateJwk,
    });
    expect(refreshed).toMatchObject({ access: "refreshed-access", refresh: "stored-refresh", dpopNonce: "next-nonce" });
  } finally {
    globalThis.fetch = original;
  }
  expect(requests).toHaveLength(2);
  expect(requests.map(request => request.redirect)).toEqual(["error", "error"]);
  expect(requests[0]?.body.get("client_id")).toBe(OPENCLAW_GOOGLE_AI_ULTRA_CLIENT.clientId);
  expect(requests[0]?.body.get("client_secret")).toBe(OPENCLAW_GOOGLE_AI_ULTRA_CLIENT.clientSecret);
  expect(requests[0]?.headers.get("user-agent")).toBeNull();
  const proof = requests[1]?.headers.get("dpop")?.split(".")[1];
  expect(JSON.parse(Buffer.from(proof ?? "", "base64url").toString()).nonce).toBe("next-nonce");
});

test("OpenClaw rejects a token response without a usable access-token expiry", async () => {
  const { privateJwk } = await generateDpopKey();
  const original = globalThis.fetch;
  globalThis.fetch = (async (_input: string | URL | Request, _init?: RequestInit) =>
    Response.json({ access_token: "missing-expiry" })) as typeof fetch;
  try {
    await expect(refreshOpenClawCredential({
      access: "old-access", refresh: "stored-refresh", expires: 0, dpopKey: privateJwk,
    })).rejects.toThrow("usable expires_in");
  } finally {
    globalThis.fetch = original;
  }
});
