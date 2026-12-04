import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Context, Model } from "@oh-my-pi/pi-ai";
import { Effort } from "@oh-my-pi/pi-catalog/effort";
import { generateDpopKey } from "@oh-my-pi/pi-ai/oauth/dpop";
import { piUserAgent, refreshPiCredential, resetPiCredentialCache } from "../../google-ai-ultra/auth";
import { buildPiInteractionsRequest, sanitizeSurrogates, SKIP_THOUGHT_SIGNATURE } from "../../google-ai-ultra/request";
import type { PiInteractionsRequest } from "../../google-ai-ultra/request";
import { streamPiInteractions } from "../../google-ai-ultra/index";

const model = {
  id: "gemini-4-hydrogen",
  name: "Gemini 4 Hydrogen",
  provider: "google-ai-ultra",
  api: "google-interactions",
  baseUrl: "https://generativelanguage.googleapis.com/v1beta",
  reasoning: true,
  input: ["text", "image"],
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  contextWindow: 1_048_576,
  maxTokens: 65_536,
} as unknown as Model<"google-interactions">;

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
    systemPrompt: ["You are a test."],
    tools: [readTool] as never,
    messages: [
      { role: "user", content: "hello", timestamp: 1 },
      {
        role: "assistant",
        api: "google-interactions",
        provider: "google-ai-ultra",
        model: "gemini-4-hydrogen",
        usage,
        stopReason: "toolUse",
        timestamp: 2,
        content: [
          { type: "thinking", thinking: "why", thinkingSignature: "sig-1" },
          { type: "text", text: "first" },
          { type: "text", text: "second" },
          { type: "toolCall", id: "call_1", name: "read", arguments: { path: "x" } },
        ],
      },
      {
        role: "toolResult",
        toolCallId: "call_1",
        toolName: "read",
        isError: false,
        timestamp: 3,
        content: [{ type: "text", text: "contents" }],
      },
      {
        role: "user",
        timestamp: 4,
        content: [{ type: "text", text: "and this" }, { type: "image", mimeType: "image/png", data: "AAA" }],
      },
    ],
  };
}

/** The body pi's `buildRequest` produces for `conversation()`. */
const expectedBody: PiInteractionsRequest = {
  model: "gemini-4-hydrogen",
  store: false,
  stream: true,
  system_instruction: "You are a test.",
  tools: [
    {
      type: "function",
      name: "read",
      description: "Read a file",
      parameters: {
        type: "object",
        properties: { path: { type: "string" } },
        required: ["path"],
        additionalProperties: false,
      },
    },
  ],
  generation_config: { thinking_level: "high", thinking_summaries: "auto", max_output_tokens: 2048 },
  input: [
    { type: "user_input", content: [{ type: "text", text: "hello" }] },
    { type: "thought", signature: "sig-1", summary: [{ type: "text", text: "why" }] },
    { type: "model_output", content: [{ type: "text", text: "first" }, { type: "text", text: "second" }] },
    { type: "function_call", id: "call_1", name: "read", arguments: { path: "x" } },
    { type: "function_result", call_id: "call_1", name: "read", result: "contents" },
    {
      type: "user_input",
      content: [{ type: "text", text: "and this" }, { type: "image", mime_type: "image/png", data: "AAA" }],
    },
  ],
};

test("the body is pi's buildRequest, field for field", () => {
  expect(buildPiInteractionsRequest(model, conversation(), { thinkingLevel: "HIGH", maxTokens: 2048 } as never))
    .toEqual(expectedBody);
});

test("a turn with no caller cap still sends the model's cap, as pi's simple options do", () => {
  const body = buildPiInteractionsRequest(model, conversation(), {});
  expect(body.generation_config?.max_output_tokens).toBe(65_536);
});

test("system_instruction drops unpaired surrogates, as pi's buildRequest does", () => {
  const context: Context = { systemPrompt: ["A\uD800B"], messages: [] };
  expect(buildPiInteractionsRequest(model, context, {}).system_instruction).toBe("AB");
});

test("a signed thought with empty text replays as a bare signed thought", () => {
  const context: Context = {
    messages: [{
      role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
      model: "gemini-4-hydrogen", usage, stopReason: "stop", timestamp: 1,
      content: [{ type: "thinking", thinking: "  ", thinkingSignature: "sig-2" }],
    }],
  };
  expect(buildPiInteractionsRequest(model, context, {}).input).toEqual([
    { type: "thought", signature: "sig-2" },
  ]);
});

test("an unsigned empty thought is dropped and its call gets pi's skip sentinel", () => {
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
  // pi's transformMessages drops the empty unsigned thought and synthesizes the
  // missing result; convertMessages then signs the call with the skip sentinel.
  expect(buildPiInteractionsRequest(model, context, {}).input).toEqual([
    { type: "thought", signature: SKIP_THOUGHT_SIGNATURE },
    { type: "function_call", id: "call_2", name: "read", arguments: {} },
    {
      type: "function_result",
      call_id: "call_2",
      name: "read",
      result: "No result provided",
      is_error: true,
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
  expect(buildPiInteractionsRequest(model, context, {}).input).toEqual([
    { type: "model_output", content: [{ type: "text", text: "answer" }] },
  ]);
});

test("an errored turn is not replayed, as in pi", () => {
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
  expect(buildPiInteractionsRequest(model, context, {}).input).toEqual([
    { type: "user_input", content: [{ type: "text", text: "hi" }] },
  ]);
});

test("a usage anchor already covers the prompt, so the cap is not counted twice", () => {
  // pi: usage 1,020,000 with a 1,048,576 window and a 4,096/15% margin leaves 24,480.
  const context: Context = {
    systemPrompt: ["abc"],
    messages: [
      { role: "user", content: "hi", timestamp: 1 },
      {
        role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
        model: "gemini-4-hydrogen", stopReason: "stop", timestamp: 2,
        usage: { input: 1_020_000, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 1_020_000,
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
        content: [{ type: "text", text: "ok" }],
      },
    ],
  };
  const body = buildPiInteractionsRequest(model, context, {});
  expect(body.generation_config?.max_output_tokens).toBe(24_480);
});

test("a later declaration of a tool replaces the earlier one in its position", () => {
  const context: Context = {
    messages: [],
    tools: [
      { name: "a", description: "first", parameters: { type: "object", properties: {} } },
      { name: "b", description: "b", parameters: { type: "object", properties: {} } },
      { name: "a", description: "second", parameters: { type: "object", properties: {} } },
    ] as never,
  };
  expect(buildPiInteractionsRequest(model, context, {}).tools?.map(tool => [tool.name, tool.description]))
    .toEqual([["a", "second"], ["b", "b"]]);
});

test("a declared JSON Schema is sent untouched, as pi passes it through", () => {
  const context: Context = {
    messages: [],
    tools: [{
      name: "raw",
      description: "",
      parameters: { type: "object", properties: { value: {} }, additionalProperties: false },
    }] as never,
  };
  expect(buildPiInteractionsRequest(model, context, {}).tools).toEqual([
    {
      type: "function",
      name: "raw",
      description: "",
      parameters: { type: "object", properties: { value: {} }, additionalProperties: false },
    },
  ]);
});

test("unpaired surrogates are removed, not replaced", () => {
  expect(sanitizeSurrogates("a\uD800b")).toBe("ab");
  expect(sanitizeSurrogates("🙈")).toBe("🙈");
});

test("pi's User-Agent names pi and its version", () => {
  expect(piUserAgent()).toMatch(/^pi\/1\.8\.0 \(.+; bun\/.+; .+\)$/);
});

test("the stream sends pi's body, User-Agent and stored access token, exactly once", async () => {
  // pi's own auth.json shape, with a token that is not near expiry.
  const authPath = join(mkdtempSync(join(tmpdir(), "pi-auth-")), "auth.json");
  writeFileSync(authPath, JSON.stringify({
    "google-ai-ultra": {
      type: "oauth",
      access: "pi-access-token",
      refresh: "pi-refresh-token",
      expires: Date.now() + 3_600_000,
    },
  }));
  const previousAuthPath = process.env.PI_AUTH_JSON;
  process.env.PI_AUTH_JSON = authPath;
  resetPiCredentialCache();
  try {
    const captured: { url: string; headers: Record<string, string>; body: unknown }[] = [];
    // A complete turn: text output plus usage, so no empty-completion replay applies.
    const sse = [
      'event: step.start\ndata: {"event_type":"step.start","index":0,"step":{"type":"model_output","content":[]}}\n\n',
      'event: step.delta\ndata: {"event_type":"step.delta","index":0,"delta":{"type":"text","text":"Hi"}}\n\n',
      'event: step.stop\ndata: {"event_type":"step.stop","index":0}\n\n',
      'event: interaction.completed\ndata: {"event_type":"interaction.completed","interaction":{"status":"completed","usage":{"total_tokens":12,"total_input_tokens":10,"total_output_tokens":2}}}\n\n',
    ].join("");
    const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
      captured.push({
        url: String(input),
        headers: Object.fromEntries(new Headers(init?.headers)),
        body: JSON.parse(String(init?.body)),
      });
      return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
    }) as never;

    const stream = streamPiInteractions(model, conversation(), {
      apiKey: "placeholder",
      thinkingLevel: "HIGH",
      maxTokens: 2048,
      fetch: fetchImpl,
    } as never);
    for await (const _ of stream) {
      // drain
    }

    expect(captured).toHaveLength(1);
    const request = captured[0];
    expect(request?.url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/interactions:createPerUserQuota",
    );
    // Exactly the headers pi's interactions request carries, no model extras.
    expect(request?.headers).toEqual({
      accept: "text/event-stream",
      "content-type": "application/json",
      authorization: "Bearer pi-access-token",
      "user-agent": piUserAgent(),
    });
    // Literal pi body, not this module's own output.
    expect(request?.body).toEqual(expectedBody);
  } finally {
    if (previousAuthPath === undefined) delete process.env.PI_AUTH_JSON;
    else process.env.PI_AUTH_JSON = previousAuthPath;
    resetPiCredentialCache();
    rmSync(dirname(authPath), { recursive: true, force: true });
  }
});

test("a payload hook returning null sends the four bytes null, as pi does", async () => {
  const authPath = join(mkdtempSync(join(tmpdir(), "pi-auth-")), "auth.json");
  writeFileSync(authPath, JSON.stringify({
    "google-ai-ultra": {
      type: "oauth", access: "pi-access-token", refresh: "pi-refresh-token",
      expires: Date.now() + 3_600_000,
    },
  }));
  const previousAuthPath = process.env.PI_AUTH_JSON;
  process.env.PI_AUTH_JSON = authPath;
  resetPiCredentialCache();
  try {
    const bodies: string[] = [];
    const sse = [
      'event: step.start\ndata: {"event_type":"step.start","index":0,"step":{"type":"model_output","content":[]}}\n\n',
      'event: step.delta\ndata: {"event_type":"step.delta","index":0,"delta":{"type":"text","text":"Hi"}}\n\n',
      'event: step.stop\ndata: {"event_type":"step.stop","index":0}\n\n',
      'event: interaction.completed\ndata: {"event_type":"interaction.completed","interaction":{"status":"completed","usage":{"total_tokens":12,"total_input_tokens":10,"total_output_tokens":2}}}\n\n',
    ].join("");
    const fetchImpl = (async (_input: string | URL | Request, init?: RequestInit) => {
      bodies.push(String(init?.body));
      return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
    }) as never;

    const stream = streamPiInteractions(model, conversation(), {
      apiKey: "placeholder",
      maxTokens: 2048,
      onPayload: () => null,
      fetch: fetchImpl,
    } as never);
    for await (const _ of stream) {
      // drain
    }
    expect(bodies).toEqual(["null"]);
  } finally {
    if (previousAuthPath === undefined) delete process.env.PI_AUTH_JSON;
    else process.env.PI_AUTH_JSON = previousAuthPath;
    resetPiCredentialCache();
    rmSync(dirname(authPath), { recursive: true, force: true });
  }
});

test("a refresh sends pi's token request: its client, no explicit User-Agent", async () => {
  const { privateJwk } = await generateDpopKey();
  let body: URLSearchParams | undefined;
  let headers: Headers | undefined;
  const original = globalThis.fetch;
  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    body = new URLSearchParams(String(init?.body));
    headers = new Headers(init?.headers);
    return Response.json({ access_token: "next", expires_in: 3600 });
  }) as typeof fetch;
  try {
    await refreshPiCredential({ access: "a", refresh: "r", expires: 0, dpopKey: privateJwk });
  } finally {
    globalThis.fetch = original;
  }
  expect(body?.get("client_id")).toBe(
    "1023131902207-qip7ip8p3hl0hi4cptjkv2dkigkt03om.apps.googleusercontent.com",
  );
  expect(body?.get("client_secret")).toBe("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");
  // pi's token fetch sets no User-Agent, so fetch's own default stands.
  expect(headers?.get("user-agent")).toBeNull();
  expect(headers?.get("dpop")).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
});

test("Effort values reach the wire in pi's lowercase form", () => {
  const options = { thinkingLevel: "XHIGH" } as unknown as Parameters<typeof buildPiInteractionsRequest>[2];
  const body = buildPiInteractionsRequest(model, conversation(), options);
  expect(body.generation_config).toEqual({
    thinking_level: "xhigh",
    thinking_summaries: "auto",
    max_output_tokens: 65_536,
  });
  expect(String(Effort.High)).toBe("high");
});
