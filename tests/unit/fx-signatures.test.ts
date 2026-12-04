import { expect, test } from "bun:test";
import type { AssistantMessage } from "@oh-my-pi/pi-ai";
import { ThoughtSignatureAccumulator } from "../../google-ai-ultra/signatures";

const usage = {
  input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

function message(content: AssistantMessage["content"]): AssistantMessage {
  return {
    role: "assistant", api: "google-interactions", provider: "google-ai-ultra",
    model: "gemini-4-hydrogen", usage, stopReason: "stop", timestamp: 1, content,
  };
}

function event(payload: unknown): { data: string } {
  return { data: JSON.stringify(payload) };
}

test("fragmented thought signatures are replayed whole", () => {
  const signatures = new ThoughtSignatureAccumulator();
  signatures.observe(event({ event_type: "step.start", index: 0, step: { type: "thought", signature: "A" } }));
  signatures.observe(event({ event_type: "step.delta", index: 0, delta: { type: "thought_signature", signature: "B" } }));
  signatures.observe(event({ event_type: "step.delta", index: 0, delta: { type: "thought_signature", signature: "C" } }));
  const assistant = message([{ type: "thinking", thinking: "why", thinkingSignature: "C" }]);
  signatures.repair(assistant);
  expect(assistant.content[0]).toMatchObject({ thinkingSignature: "ABC" });
});

test("call signatures are restored in step order", () => {
  const signatures = new ThoughtSignatureAccumulator();
  signatures.observe(event({ event_type: "step.start", index: 0, step: { type: "function_call", signature: "call-a" } }));
  signatures.observe(event({ event_type: "step.start", index: 1, step: { type: "function_call", signature: "call-b" } }));
  const assistant = message([
    { type: "toolCall", id: "one", name: "read", arguments: {}, thoughtSignature: "b" },
    { type: "toolCall", id: "two", name: "read", arguments: {}, thoughtSignature: "b" },
  ] as AssistantMessage["content"]);
  signatures.repair(assistant);
  expect(assistant.content).toMatchObject([
    { thoughtSignature: "call-a" },
    { thoughtSignature: "call-b" },
  ]);
});

test("an empty thought signature is restored, not left undefined", () => {
  const signatures = new ThoughtSignatureAccumulator();
  signatures.observe(event({ event_type: "step.start", index: 0, step: { type: "thought", summary: [{ text: "why" }] } }));
  const assistant = message([{ type: "thinking", thinking: "why", thinkingSignature: undefined }]);
  signatures.repair(assistant);
  expect(assistant.content[0]).toMatchObject({ thinkingSignature: "" });
});

test("overlapping output text is replayed in arrival order", () => {
  const signatures = new ThoughtSignatureAccumulator();
  signatures.observe(event({ event_type: "step.start", index: 0, step: { type: "model_output" } }));
  signatures.observe(event({ event_type: "step.start", index: 1, step: { type: "model_output" } }));
  signatures.observe(event({ event_type: "step.delta", index: 0, delta: { type: "text", text: "A" } }));
  signatures.observe(event({ event_type: "step.delta", index: 1, delta: { type: "text", text: "B" } }));
  signatures.observe(event({ event_type: "step.delta", index: 0, delta: { type: "text", text: "C" } }));
  const assistant = message([{ type: "text", text: "AC" }, { type: "text", text: "B" }]);
  signatures.repair(assistant);
  expect(assistant.content).toEqual([{ type: "text", text: "ABC" }]);
});

test("non-text output parts and ignored text deltas are skipped", () => {
  const signatures = new ThoughtSignatureAccumulator();
  signatures.observe(event({
    event_type: "step.start", index: 0,
    step: { type: "model_output", content: [{ type: "metadata", text: "metadata" }, { type: "text", text: "answer" }] },
  }));
  signatures.observe(event({ event_type: "step.start", index: 1, step: { type: "thought" } }));
  signatures.observe(event({ event_type: "step.delta", index: 1, delta: { type: "text", text: "ignored" } }));
  const assistant = message([{ type: "text", text: "metadataanswerignored" }]);
  signatures.repair(assistant);
  expect(assistant.content).toEqual([{ type: "text", text: "answer" }]);
});

test("streamed call arguments replace the starting object", () => {
  const signatures = new ThoughtSignatureAccumulator();
  signatures.observe(event({
    event_type: "step.start", index: 0,
    step: { type: "function_call", arguments: { x: 1 } },
  }));
  signatures.observe(event({
    event_type: "step.delta", index: 0,
    delta: { type: "arguments_delta", arguments: '{"x":' },
  }));
  signatures.observe(event({
    event_type: "step.delta", index: 0,
    delta: { type: "arguments_delta", arguments: "2}" },
  }));
  const assistant = message([{ type: "toolCall", id: "one", name: "read", arguments: { error: "parse" } }]);
  signatures.repair(assistant);
  expect(assistant.content[0]).toMatchObject({ arguments: { x: 2 } });
});

test("malformed and unrelated events are ignored", () => {
  const signatures = new ThoughtSignatureAccumulator();
  signatures.observe({ data: "not json" });
  signatures.observe(event({ event_type: "step.delta", index: 0, delta: { type: "text", text: "x" } }));
  const assistant = message([{ type: "thinking", thinking: "why", thinkingSignature: "kept" }]);
  signatures.repair(assistant);
  expect(assistant.content[0]).toMatchObject({ thinkingSignature: "kept" });
});
