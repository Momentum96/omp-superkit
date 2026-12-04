import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuthStorage } from "@oh-my-pi/pi-ai/auth-storage";
import type { Context, Model } from "@oh-my-pi/pi-ai";
import { Effort } from "@oh-my-pi/pi-catalog/effort";
import { registerOAuthProvider } from "@oh-my-pi/pi-ai/oauth";
import { generateDpopKey } from "@oh-my-pi/pi-ai/oauth/dpop";
import {
  GOOGLE_AI_ULTRA_CLIENT,
  fxGoogleOAuthProvider,
  refreshFxCredential,
} from "../../google-ai-ultra/auth";
import { buildFxInteractionsRequest, sanitizeSurrogates } from "../../google-ai-ultra/request";
import type { FxInteractionsRequest } from "../../google-ai-ultra/request";
import { FX_USER_AGENT, streamFxInteractions } from "../../google-ai-ultra/index";

registerOAuthProvider(fxGoogleOAuthProvider);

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
        content: [{ type: "text", text: "and this" }, { type: "image", mimeType: "image/png", data: "iVBORw0KGgo=" }],
      },
    ],
  };
}

const expectedBody: FxInteractionsRequest = {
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
  generation_config: { thinking_level: "high", thinking_summaries: "auto", tool_choice: "auto" },
  input: [
    { type: "user_input", content: [{ type: "text", text: "hello" }] },
    { type: "thought", signature: "sig-1", summary: [{ type: "text", text: "why" }] },
    { type: "model_output", content: [{ type: "text", text: "firstsecond" }] },
    { type: "function_call", id: "call_1", name: "read", arguments: { path: "x" } },
    {
      type: "function_result", call_id: "call_1", name: "read",
      result: { content: "contents" }, is_error: false,
    },
    {
      type: "user_input",
      content: [{ type: "text", text: "and this" }, { type: "image", mime_type: "image/png", data: "iVBORw0KGgo=" }],
    },
  ],
};

test("the body matches fx's interactions request field for field", () => {
  expect(buildFxInteractionsRequest(model, conversation(), { thinkingLevel: "HIGH", maxTokens: 2048 } as never))
    .toEqual(expectedBody);
});

test("fx sends neither sampling fields nor an output cap on the plan route", () => {
  const body = buildFxInteractionsRequest(model, { messages: [] }, {
    temperature: 0.25, topP: 0.8, topK: 40, seed: 97, stopSequences: ["END"], maxTokens: 100,
    thinkingLevel: "XHIGH", hideThinkingSummary: true,
  } as never);
  expect(body.generation_config).toEqual({ thinking_level: "xhigh", thinking_summaries: "auto" });
});

test("fx omits the thinking level and still asks for summaries when reasoning is disabled", () => {
  const thinkingModel: Model<"google-interactions"> = {
    ...model,
    thinking: { mode: "google-level", efforts: [Effort.Low, Effort.High], requiresEffort: true },
  };
  const body = buildFxInteractionsRequest(thinkingModel, { messages: [] }, { disableReasoning: true } as never);
  expect(body.generation_config).toEqual({ thinking_summaries: "auto" });
});


test("system_instruction drops unpaired surrogates", () => {
  const context: Context = { systemPrompt: ["A\uD800B"], messages: [] };
  expect(buildFxInteractionsRequest(model, context, {}).system_instruction).toBe("AB");
});

test("fx preserves a whitespace-only thought summary", () => {
  const context: Context = {
    messages: [{
      role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
      model: "gemini-4-hydrogen", usage, stopReason: "stop", timestamp: 1,
      content: [{ type: "thinking", thinking: "  ", thinkingSignature: "sig-2" }],
    }],
  };
  expect(buildFxInteractionsRequest(model, context, {}).input).toEqual([
    { type: "thought", signature: "sig-2", summary: [{ type: "text", text: "  " }] },
  ]);
});

test("a signed thought with no text gets fx's empty summary array", () => {
  const context: Context = {
    messages: [{
      role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
      model: "gemini-4-hydrogen", usage, stopReason: "stop", timestamp: 1,
      content: [{ type: "thinking", thinking: "", thinkingSignature: "sig-empty" }],
    }],
  };
  expect(buildFxInteractionsRequest(model, context, {}).input).toEqual([
    { type: "thought", signature: "sig-empty", summary: [] },
  ]);
});

test("fx inserts its unsigned-call thought before a call without a signed thought", () => {
  const context: Context = {
    messages: [{
      role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
      model: "gemini-4-hydrogen", usage, stopReason: "toolUse", timestamp: 1,
      content: [
        { type: "thinking", thinking: "" },
        { type: "toolCall", id: "call_2", name: "read", arguments: {} },
      ],
    }, { role: "toolResult", toolCallId: "call_2", toolName: "read", isError: false, timestamp: 2, content: [{ type: "text", text: "x" }] }],
  };
  expect(buildFxInteractionsRequest(model, context, {}).input).toEqual([
    { type: "thought", signature: "skip_thought_signature_validator" },
    { type: "function_call", id: "call_2", name: "read", arguments: {} },
    { type: "function_result", call_id: "call_2", name: "read", result: { content: "x" }, is_error: false },
  ]);
});

test("fx uses its unsigned-call placeholder when the turn has no signed thought", () => {
  const context: Context = {
    messages: [{
      role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
      model: "gemini-4-hydrogen", usage, stopReason: "toolUse", timestamp: 1,
      content: [{ type: "toolCall", id: "call_3", name: "read", arguments: {}, thoughtSignature: "sig-call" }],
    }, { role: "toolResult", toolCallId: "call_3", toolName: "read", isError: false, timestamp: 2, content: [] }],
  };
  expect(buildFxInteractionsRequest(model, context, {}).input[0]).toEqual({ type: "thought", signature: "skip_thought_signature_validator" });
});

test("OMP demotes another model's thinking to fenced text", () => {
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
  expect(buildFxInteractionsRequest(model, context, {}).input).toEqual([
    { type: "model_output", content: [{ type: "text", text: "```thinking\nforeign reasoning\n```answer" }] },
  ]);
});

test("keyword-shaped parameter names stay literal, without aliases", () => {
  const keywordTool = {
    name: "convert", description: "Convert",
    parameters: {
      type: "object",
      properties: { from: { type: "string" } },
      required: ["from"],
    },
  };
  const context: Context = {
    messages: [{
      role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
      model: "gemini-4-hydrogen", usage, stopReason: "toolUse", timestamp: 1,
      content: [{ type: "toolCall", id: "call", name: "convert", arguments: { from: "original" } }],
    }, { role: "toolResult", toolCallId: "call", toolName: "convert", isError: false, timestamp: 2, content: [] }],
    tools: [keywordTool] as never,
  };
  const body = buildFxInteractionsRequest(model, context, {});
  expect(body.tools?.[0]?.parameters).toEqual(keywordTool.parameters);
  expect(body.input[1]).toEqual({ type: "function_call", id: "call", name: "convert", arguments: { from: "original" } });
});

test("fx caps a function description at 1,024 UTF-8 bytes", () => {
  const context: Context = {
    messages: [],
    tools: [{ name: "read", description: "x".repeat(2_000), parameters: readTool.parameters }] as never,
  };
  const description = buildFxInteractionsRequest(model, context, {}).tools?.[0]?.description ?? "";
  expect(description).toHaveLength(1_024);
  expect(description.endsWith("... [truncated]")).toBe(true);
});




test("tool_choice none drops tools and any choice, like fx's empty selection", () => {
  const context: Context = { messages: [], tools: [readTool] as never };
  const body = buildFxInteractionsRequest(model, context, { toolChoice: "none" } as never);
  expect(body.tools).toBeUndefined();
  expect(body.generation_config.tool_choice).toBeUndefined();
});

test("tool_choice any keeps tools and sends any", () => {
  const context: Context = { messages: [], tools: [readTool] as never };
  const body = buildFxInteractionsRequest(model, context, { toolChoice: "any" } as never);
  expect(body.tools).toHaveLength(1);
  expect(body.generation_config.tool_choice).toBe("any");
});

test("an allowed-tools selection filters declarations and asks for any", () => {
  const otherTool = { ...readTool, name: "write", description: "Write" };
  const context: Context = { messages: [], tools: [readTool, otherTool] as never };
  const body = buildFxInteractionsRequest(model, context, {
    toolChoice: { mode: "ANY", allowedFunctionNames: ["read"] },
  } as never);
  expect(body.tools?.map(tool => tool.name)).toEqual(["read"]);
  expect(body.generation_config.tool_choice).toBe("any");
});

test("fx projects nonportable tool call ids for the wire", () => {
  const context: Context = {
    messages: [
      {
        role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
        model: "gemini-4-hydrogen", usage, stopReason: "toolUse", timestamp: 1,
        content: [{ type: "toolCall", id: " c ", name: "read", arguments: {} }],
      },
      { role: "toolResult", toolCallId: " c ", toolName: "read", isError: false, timestamp: 2, content: [] },
    ],
  };
  const steps = buildFxInteractionsRequest(model, context, {}).input;
  const call = steps.find(step => step.type === "function_call");
  const result = steps.find(step => step.type === "function_result");
  expect(call).toMatchObject({ type: "function_call", name: "read" });
  expect((call as { id: string }).id).toMatch(/^fx_[0-9a-f]{40}_0$/);
  expect((result as { call_id: string }).call_id).toBe((call as { id: string }).id);
});

test("OMP's repair supplies fx a result for a call that has none", () => {
  const context: Context = {
    messages: [{
      role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
      model: "gemini-4-hydrogen", usage, stopReason: "toolUse", timestamp: 1,
      content: [{ type: "toolCall", id: "call", name: "read", arguments: {} }],
    }],
  };
  expect(buildFxInteractionsRequest(model, context, {}).input).toEqual([
    { type: "thought", signature: "skip_thought_signature_validator" },
    { type: "function_call", id: "call", name: "read", arguments: {} },
    { type: "function_result", call_id: "call", name: "read", result: { content: "No result provided" }, is_error: true },
  ]);
});


test("OMP keeps an aborted text turn's partial output", () => {
  const context: Context = {
    messages: [{
      role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
      model: "gemini-4-hydrogen", usage, stopReason: "aborted", timestamp: 1,
      content: [{ type: "text", text: "partial" }],
    }],
  };
  expect(buildFxInteractionsRequest(model, context, {}).input).toEqual([
    { type: "model_output", content: [{ type: "text", text: "partial" }] },
  ]);
});

test("fx drops an aborted foreign thinking turn without visible text", () => {
  const context: Context = {
    messages: [{
      role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
      model: "gemini-4-neon", usage, stopReason: "aborted", timestamp: 1,
      content: [{ type: "thinking", thinking: "incomplete reasoning", thinkingSignature: "old-signature" }],
    }],
  };
  expect(buildFxInteractionsRequest(model, context, {}).input).toEqual([]);
});

test("an errored turn's call and its result stay paired", () => {
  const context: Context = {
    messages: [
      {
        role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
        model: "gemini-4-hydrogen", usage, stopReason: "error", timestamp: 1,
        content: [{ type: "toolCall", id: "call-e", name: "read", arguments: {} }],
      },
      { role: "toolResult", toolCallId: "call-e", toolName: "read", isError: false, timestamp: 2, content: [] },
    ],
  };
  const steps = buildFxInteractionsRequest(model, context, {}).input;
  expect(steps.find(step => step.type === "function_call")).toMatchObject({ id: "call-e" });
  expect(steps.find(step => step.type === "function_result")).toMatchObject({ call_id: "call-e" });
});

test("an errored assistant turn's visible text is replayed", () => {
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
  expect(buildFxInteractionsRequest(model, context, {}).input).toEqual([
    { type: "user_input", content: [{ type: "text", text: "hi" }] },
    { type: "model_output", content: [{ type: "text", text: "partial" }] },
  ]);
});

test("fx resolves a result's name from its call when the result omits it", () => {
  const context: Context = {
    messages: [
      {
        role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
        model: "gemini-4-hydrogen", usage, stopReason: "toolUse", timestamp: 1,
        content: [{ type: "toolCall", id: "call-9", name: "read", arguments: {} }],
      },
      { role: "toolResult", toolCallId: "call-9", toolName: "", isError: false, timestamp: 2, content: [] },
    ],
  };
  const result = buildFxInteractionsRequest(model, context, {}).input.find(step => step.type === "function_result");
  expect(result).toMatchObject({ name: "read", result: { content: "" } });
});

test("empty user content keeps fx's empty text block", () => {
  const context: Context = { messages: [{ role: "user", content: [], timestamp: 1 }] };
  expect(buildFxInteractionsRequest(model, context, {}).input).toEqual([
    { type: "user_input", content: [{ type: "text", text: "" }] },
  ]);
});

test("OMP drops a tool result that has no call", () => {
  const context: Context = {
    messages: [{ role: "toolResult", toolCallId: "empty", toolName: "", isError: false, timestamp: 1, content: [] }],
  };
  expect(buildFxInteractionsRequest(model, context, {}).input).toEqual([]);
});

test("an empty tool result becomes an empty content string", () => {
  const context: Context = {
    messages: [
      {
        role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
        model: "gemini-4-hydrogen", usage, stopReason: "toolUse", timestamp: 1,
        content: [{ type: "toolCall", id: "empty", name: "read", arguments: {} }],
      },
      { role: "toolResult", toolCallId: "empty", toolName: "", isError: false, timestamp: 2, content: [] },
    ],
  };
  expect(buildFxInteractionsRequest(model, context, {}).input.find(step => step.type === "function_result"))
    .toMatchObject({ name: "read", result: { content: "" } });
});









test("an empty-signature thought with a summary is replayed", () => {
  const context: Context = {
    messages: [{
      role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
      model: "gemini-4-hydrogen", usage, stopReason: "stop", timestamp: 1,
      content: [{ type: "thinking", thinking: "why", thinkingSignature: "" }],
    }],
  };
  expect(buildFxInteractionsRequest(model, context, {}).input).toEqual([
    { type: "thought", signature: "", summary: [{ type: "text", text: "why" }] },
  ]);
});

test("a blank native thought is replayed with an empty signature", () => {
  const context: Context = {
    messages: [{
      role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
      model: "gemini-4-hydrogen", usage, stopReason: "stop", timestamp: 1,
      content: [{ type: "thinking", thinking: "", thinkingSignature: "" }],
    }],
  };
  expect(buildFxInteractionsRequest(model, context, {}).input).toEqual([
    { type: "thought", signature: "", summary: [] },
  ]);
});







test("a foreign nonportable id is hashed before normalization", () => {
  const source = "call:0";
  const digest = createHash("sha256").update(source).digest("hex").slice(0, 40);
  const context: Context = {
    messages: [
      {
        role: "assistant", api: "openai-completions", provider: "openai",
        model: "gpt-5", usage, stopReason: "toolUse", timestamp: 1,
        content: [{ type: "toolCall", id: source, name: "read", arguments: {} }],
      },
      {
        role: "toolResult", toolCallId: source, toolName: "read", isError: false, timestamp: 2,
        content: [{ type: "text", text: "ok" }],
      },
    ],
  } as Context;
  expect(buildFxInteractionsRequest(model, context, {}).input.find(step => step.type === "function_call"))
    .toMatchObject({ id: `fx_${digest}_0` });
});

test("an image-bearing tool result sends its text", () => {
  const context: Context = {
    messages: [
      {
        role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
        model: "gemini-4-hydrogen", usage, stopReason: "toolUse", timestamp: 1,
        content: [{ type: "toolCall", id: "call-img", name: "read", arguments: {} }],
      },
      {
        role: "toolResult", toolCallId: "call-img", toolName: "read", isError: false, timestamp: 2,
        content: [{ type: "text", text: "shot" }, { type: "image", mimeType: "image/png", data: "iVBORw0KGgo=" }],
      },
    ],
  };
  expect(buildFxInteractionsRequest(model, context, {}).input.find(step => step.type === "function_result"))
    .toMatchObject({ result: { content: "shot" } });
});

test("user image data is sent as canonical base64", () => {
  const context = {
    messages: [{ role: "user", timestamp: 1, content: [{ type: "image", mimeType: "image/png", data: "iVBORw0KGgo= " }] }],
  } as Context;
  expect(buildFxInteractionsRequest(model, context, {}).input).toEqual([
    { type: "user_input", content: [{ type: "image", mime_type: "image/png", data: "iVBORw0KGgo=" }] },
  ]);
});

test("a developer message becomes a user input", () => {
  const context = { messages: [{ role: "developer", content: "policy", timestamp: 1 }] } as Context;
  expect(buildFxInteractionsRequest(model, context, {}).input).toEqual([
    { type: "user_input", content: [{ type: "text", text: "policy" }] },
  ]);
});






test("fx keeps a signed turn's nonportable tool call id verbatim", () => {
  const context: Context = {
    messages: [
      {
        role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
        model: "gemini-4-hydrogen", usage, stopReason: "toolUse", timestamp: 1,
        content: [
          { type: "thinking", thinking: "why", thinkingSignature: "sig-turn" },
          { type: "toolCall", id: "call:0", name: "read", arguments: {} },
        ],
      },
      { role: "toolResult", toolCallId: "call:0", toolName: "read", isError: false, timestamp: 2, content: [] },
    ],
  };
  const steps = buildFxInteractionsRequest(model, context, {}).input;
  expect(steps.find(step => step.type === "function_call")).toMatchObject({ id: "call:0" });
  expect(steps.find(step => step.type === "function_result")).toMatchObject({ call_id: "call:0" });
});

test("each call keeps one alias across its own turn", () => {
  const call = (timestamp: number) => ({
    role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
    model: "gemini-4-hydrogen", usage, stopReason: "toolUse", timestamp,
    content: [{ type: "toolCall", id: "call:0", name: "read", arguments: {} }],
  });
  const result = (timestamp: number) => ({
    role: "toolResult", toolCallId: "call:0", toolName: "read", isError: false, timestamp, content: [],
  });
  const steps = buildFxInteractionsRequest(model, { messages: [call(1), result(2), call(3), result(4)] } as never, {}).input;
  const ids = steps.filter(step => step.type === "function_call").map(step => (step as { id: string }).id);
  expect(ids).toHaveLength(2);
  for (const [index, step] of steps.filter(step => step.type === "function_result").entries()) {
    expect((step as { call_id: string }).call_id).toBe(ids[index]);
  }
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

test("the stream sends fx's URL, exact headers and body exactly once", async () => {
  const captured: { url: string; headers: Record<string, string>; body: unknown; decompress?: boolean; redirect?: RequestInit["redirect"] }[] = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    captured.push({
      url: String(input), headers: Object.fromEntries(new Headers(init?.headers)), body: JSON.parse(String(init?.body)),
      decompress: (init as { decompress?: boolean } | undefined)?.decompress,
      redirect: init?.redirect,
    });
    return new Response(completeSse, { status: 200, headers: { "content-type": "text/event-stream" } });
  }) as never;

  const stream = streamFxInteractions(model, conversation(), {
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
    "user-agent": FX_USER_AGENT,
    accept: "text/event-stream",
    connection: "close",
  });
  expect(captured[0]?.decompress).toBe(false);
  expect(captured[0]?.redirect).toBe("manual");
  expect(captured[0]?.body).toEqual(expectedBody);
});

test("the stream restores fragmented thought signatures", async () => {
  const sse = [
    'event: step.start\ndata: {"event_type":"step.start","index":0,"step":{"type":"thought","signature":"A","summary":[{"text":"why"}]}}\n\n',
    'event: step.delta\ndata: {"event_type":"step.delta","index":0,"delta":{"type":"thought_signature","signature":"B"}}\n\n',
    'event: step.stop\ndata: {"event_type":"step.stop","index":0}\n\n',
    'event: interaction.completed\ndata: {"event_type":"interaction.completed","interaction":{"status":"completed","usage":{"total_tokens":3}}}\n\n',
  ].join("");
  const fetchImpl = (async () =>
    new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } })) as never;
  const stream = streamFxInteractions(
    model,
    { messages: [{ role: "user", content: "hi", timestamp: 1 }] },
    { apiKey: "token", fetch: fetchImpl } as never,
  );
  const events = [];
  for await (const event of stream) events.push(event);
  const done = events.find(event => event.type === "done");
  expect(done?.type).toBe("done");
  if (done?.type === "done") {
    expect(done.message.content[0]).toMatchObject({ type: "thinking", thinkingSignature: "AB" });
  }
});

const QUOTA_SCOPE = "https://www.googleapis.com/auth/generative-language.peruserquota";
const FULL_SCOPE = `openid email profile ${QUOTA_SCOPE}`;

interface LoginHarnessOptions {
  respond?: (attempt: number, nonce: string | null) => Record<string, unknown>;
  answer?: string;
  claims?: (nonce: string | null) => Record<string, unknown>;
}

async function loginHarness(options: LoginHarnessOptions = {}) {
  const directory = mkdtempSync(join(tmpdir(), "omp-fx-auth-"));
  const storage = await AuthStorage.create(join(directory, "agent.db"));
  const urls: URL[] = [];
  const forms: URLSearchParams[] = [];
  const prompts: string[] = [];
  const close = () => {
    storage.close();
    rmSync(directory, { recursive: true, force: true });
  };
  const claims = options.claims ?? (nonce => ({
    iss: "https://accounts.google.com", aud: GOOGLE_AI_ULTRA_CLIENT.clientId,
    sub: "fx-account", email: "person@example.com", nonce, exp: Math.floor(Date.now() / 1000) + 3600,
  }));
  try {
    const login = await storage.oauth.login("google-ai-ultra", {
      fetch: (async (_url: string | URL | Request, init?: RequestInit) => {
        const form = new URLSearchParams(String(init?.body));
        forms.push(form);
        const nonce = urls.at(-1)?.searchParams.get("nonce") ?? null;
        const idToken = `e30.${Buffer.from(JSON.stringify(claims(nonce))).toString("base64url")}.sig`;
        const override = options.respond?.(forms.length, nonce) ?? {};
        return Response.json({
          token_type: "Bearer", access_token: "fx-access", refresh_token: "fx-refresh",
          expires_in: 3600, scope: FULL_SCOPE, id_token: idToken, ...override,
        });
      }) as never,
      onAuth: info => { urls.push(new URL(info.url)); },
      onPrompt: async prompt => { prompts.push(prompt.message); return options.answer ?? "yes"; },
      onManualCodeInput: async () => {
        const state = urls.at(-1)?.searchParams.get("state");
        return `http://127.0.0.1:8787/oauth2callback?code=code-${forms.length + 1}&state=${state}`;
      },
    });
    return { login, storage, urls, forms, prompts, close };
  } catch (error) {
    close();
    throw error;
  }
}

test("OMP /login runs fx's loopback PKCE flow with fx's client and stores the DPoP grant", async () => {
  const run = await loginHarness({ respond: () => ({ refresh_token_expires_in: 604800 }) });
  try {
    expect(run.login).toEqual({ type: "oauth", email: "person@example.com", accountId: "fx-account" });
    expect(run.urls).toHaveLength(1);
    const authorization = run.urls[0]!;
    expect(authorization.origin).toBe("https://accounts.google.com");
    expect(authorization.searchParams.get("code_challenge_method")).toBe("S256");
    expect(authorization.searchParams.get("scope")).toBe(FULL_SCOPE);
    expect(authorization.searchParams.get("prompt")).toBeNull();
    expect(authorization.searchParams.get("client_id")).toBe(GOOGLE_AI_ULTRA_CLIENT.clientId);
    expect(authorization.searchParams.get("redirect_uri")).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/oauth2callback$/);

    const tokenForm = run.forms[0]!;
    expect(tokenForm.get("grant_type")).toBe("authorization_code");
    expect(tokenForm.get("client_id")).toBe(GOOGLE_AI_ULTRA_CLIENT.clientId);
    expect(tokenForm.get("client_secret")).toBe(GOOGLE_AI_ULTRA_CLIENT.clientSecret);
    expect(tokenForm.get("code_verifier")).toBeTruthy();
    expect(tokenForm.get("code")).toBe("code-1");

    const stored = run.storage.credentials.getOAuth("google-ai-ultra");
    expect(stored).toMatchObject({
      type: "oauth", access: "fx-access", refresh: "fx-refresh",
      accountId: "fx-account", email: "person@example.com",
      dpopKey: { kty: "EC", crv: "P-256" }, scope: FULL_SCOPE,
    });
    expect(stored?.refreshExpires).toBeGreaterThan(Date.now());
    expect(await run.storage.keys.get("google-ai-ultra")).toBe("fx-access");
  } finally {
    run.close();
  }
});

test("a short grant caps the access token at the grant's end", async () => {
  const run = await loginHarness({ respond: () => ({ refresh_token_expires_in: 1 }) });
  try {
    const stored = run.storage.credentials.getOAuth("google-ai-ultra");
    const remaining = (stored?.expires ?? 0) - Date.now();
    expect(remaining).toBeGreaterThan(0);
    expect(remaining).toBeLessThanOrEqual(1_100);
  } finally {
    run.close();
  }
});

test("fx requires token_type Bearer at code exchange", async () => {
  await expect(loginHarness({ respond: () => ({ token_type: undefined }) })).rejects.toThrow("omitted token_type");
});

test("fx requires an email claim in the ID token", async () => {
  await expect(loginHarness({
    claims: nonce => ({
      iss: "https://accounts.google.com", aud: GOOGLE_AI_ULTRA_CLIENT.clientId,
      sub: "fx-account", nonce, exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  })).rejects.toThrow("ID token");
});

test("a withheld Gemini scope asks, then retries with prompt=consent", async () => {
  const run = await loginHarness({
    respond: attempt => ({ scope: attempt === 1 ? "openid email profile" : FULL_SCOPE }),
  });
  try {
    expect(run.login).toMatchObject({ type: "oauth", accountId: "fx-account" });
    expect(run.prompts).toHaveLength(1);
    expect(run.urls).toHaveLength(2);
    expect(run.urls[0]?.searchParams.get("prompt")).toBeNull();
    expect(run.urls[1]?.searchParams.get("prompt")).toBe("consent");
    expect(run.urls[1]?.searchParams.get("nonce")).not.toBe(run.urls[0]?.searchParams.get("nonce"));
    expect(run.forms[1]?.get("code")).toBe("code-2");
  } finally {
    run.close();
  }
});

test("a scope miss with no refresh token still reaches the consent retry", async () => {
  const run = await loginHarness({
    respond: attempt => attempt === 1 ? { scope: undefined, refresh_token: undefined } : {},
  });
  try {
    expect(run.prompts).toHaveLength(1);
    expect(run.urls).toHaveLength(2);
    expect(run.urls[1]?.searchParams.get("prompt")).toBe("consent");
    expect(run.login).toMatchObject({ type: "oauth", accountId: "fx-account" });
  } finally {
    run.close();
  }
});

test("declining the consent retry keeps the scope failure", async () => {
  await expect(loginHarness({ respond: () => ({ scope: "openid email profile" }), answer: "no" }))
    .rejects.toThrow("did not grant the Gemini permission");
});

test("fx refresh retries one nonce challenge and one clock correction", async () => {
  const { privateJwk } = await generateDpopKey();
  const requests: { body: URLSearchParams; headers: Headers; redirect: RequestInit["redirect"] }[] = [];
  const serverSeconds = Math.floor(Date.now() / 1000) - 5;
  const serverDate = new Date(serverSeconds * 1000).toUTCString();
  const original = globalThis.fetch;
  globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    requests.push({ body: new URLSearchParams(String(init?.body)), headers: new Headers(init?.headers), redirect: init?.redirect });
    if (requests.length === 1) {
      return Response.json({ error: "use_dpop_nonce" }, { status: 400, headers: { "DPoP-Nonce": "next-nonce" } });
    }
    if (requests.length === 2) {
      return Response.json({ error: "invalid_dpop_proof" }, { status: 400, headers: { Date: serverDate } });
    }
    return Response.json({ access_token: "refreshed-access", expires_in: 3600 }, { headers: { "DPoP-Nonce": "next-nonce" } });
  }) as typeof fetch;
  try {
    const refreshed = await refreshFxCredential({
      access: "old-access", refresh: "stored-refresh", expires: 0, dpopKey: privateJwk,
    });
    expect(refreshed).toMatchObject({ access: "refreshed-access", refresh: "stored-refresh", dpopNonce: "next-nonce" });
  } finally {
    globalThis.fetch = original;
  }
  expect(requests).toHaveLength(3);
  expect(requests.map(request => request.redirect)).toEqual(["error", "error", "error"]);
  expect(requests[0]?.body.get("client_id")).toBe(GOOGLE_AI_ULTRA_CLIENT.clientId);
  expect(requests[0]?.body.get("client_secret")).toBe(GOOGLE_AI_ULTRA_CLIENT.clientSecret);
  expect(requests[0]?.headers.get("user-agent")).toBeNull();
  const nonceProof = JSON.parse(Buffer.from(requests[1]?.headers.get("dpop")?.split(".")[1] ?? "", "base64url").toString());
  expect(nonceProof.nonce).toBe("next-nonce");
  const clockProof = JSON.parse(Buffer.from(requests[2]?.headers.get("dpop")?.split(".")[1] ?? "", "base64url").toString());
  expect(clockProof.nonce).toBe("next-nonce");
  expect(Math.abs(clockProof.iat - serverSeconds)).toBeLessThanOrEqual(2);
});

test("fx refresh accepts a response without token_type or expires_in and defaults the TTL", async () => {
  const { privateJwk } = await generateDpopKey();
  const original = globalThis.fetch;
  globalThis.fetch = (async (_input: string | URL | Request, _init?: RequestInit) =>
    Response.json({ access_token: "refreshed-access" })) as typeof fetch;
  try {
    const refreshed = await refreshFxCredential({
      access: "old-access", refresh: "stored-refresh", expires: 0, dpopKey: privateJwk,
    });
    expect(refreshed.access).toBe("refreshed-access");
    expect(refreshed.refresh).toBe("stored-refresh");
    const remaining = refreshed.expires - Date.now();
    expect(remaining).toBeGreaterThan(3_590_000);
    expect(remaining).toBeLessThanOrEqual(3_599_000);
  } finally {
    globalThis.fetch = original;
  }
});

test("a stale recorded grant end does not block a refresh the server accepts", async () => {
  const { privateJwk } = await generateDpopKey();
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async (_input: string | URL | Request, _init?: RequestInit) => {
    calls += 1;
    return Response.json({ access_token: "refreshed-access", expires_in: 3600 });
  }) as typeof fetch;
  try {
    const refreshed = await refreshFxCredential({
      access: "old-access", refresh: "stored-refresh", expires: 0, dpopKey: privateJwk,
      refreshExpires: Date.now() - 1,
    });
    expect(refreshed.access).toBe("refreshed-access");
    expect(calls).toBe(1);
  } finally {
    globalThis.fetch = original;
  }
});

test("fx clears the grant only for a 400 invalid_grant or unauthorized_client", async () => {
  const { privateJwk } = await generateDpopKey();
  const original = globalThis.fetch;
  const respond = (status: number, error: string) =>
    (async (_input: string | URL | Request, _init?: RequestInit) =>
      Response.json({ error }, { status })) as typeof fetch;
  const attempt = async () => (await refreshFxCredential({
    access: "old-access", refresh: "stored-refresh", expires: 0, dpopKey: privateJwk,
  }).then(() => undefined, cause => cause)) as { code?: string; definitive?: boolean };
  try {
    globalThis.fetch = respond(400, "invalid_grant");
    expect(await attempt()).toMatchObject({ code: "invalid_grant", definitive: true });
    globalThis.fetch = respond(500, "invalid_grant");
    expect(await attempt()).toMatchObject({ code: "invalid_grant", definitive: false });
    globalThis.fetch = respond(400, "invalid_scope");
    expect(await attempt()).toMatchObject({ code: "invalid_scope", definitive: false });
  } finally {
    globalThis.fetch = original;
  }
});
