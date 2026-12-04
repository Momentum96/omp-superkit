/**
 * fx keeps every `thought_signature` fragment and replays them together, while
 * OMP's step folder stores only the last fragment on the block. The raw SSE
 * observer runs before that folding, so the extension rebuilds the complete
 * signature and restores it on the final message. It also keeps output text in
 * arrival order, which fx appends to one shared buffer even when steps overlap.
 */
import type { AssistantMessage } from "@oh-my-pi/pi-ai";
import { isRecord } from "@oh-my-pi/pi-utils";

interface StreamedSignatureStep {
  index: number;
  kind: "thought" | "function_call";
  signature: string;
}

export class ThoughtSignatureAccumulator {
  readonly #steps: StreamedSignatureStep[] = [];
  readonly #byIndex = new Map<number, StreamedSignatureStep>();
  readonly #stepTypes = new Map<number, string>();
  readonly #callArguments = new Map<number, string>();
  #text = "";
  #sawOutputStep = false;

  /** Observes one raw SSE event before OMP folds its deltas into the message. */
  observe(event: { data: string }): void {
    let payload: unknown;
    try {
      payload = JSON.parse(event.data);
    } catch {
      return;
    }
    if (!isRecord(payload)) return;
    const index = payload.index;
    if (typeof index !== "number" || !Number.isInteger(index)) return;
    if (payload.event_type === "step.start") {
      const step = payload.step;
      if (!isRecord(step)) return;
      if (typeof step.type === "string") this.#stepTypes.set(index, step.type);
      if (step.type === "model_output" || step.type === "text") {
        this.#sawOutputStep = true;
        for (const part of Array.isArray(step.content) ? step.content : []) {
          if (isRecord(part) && part.type === "text" && typeof part.text === "string") this.#text += part.text;
        }
        return;
      }
      if (step.type !== "thought" && step.type !== "function_call") return;
      const signature = typeof step.signature === "string" ? step.signature : "";
      const existing = this.#byIndex.get(index);
      if (existing) {
        existing.kind = step.type;
        if (signature) existing.signature = signature;
        return;
      }
      const entry: StreamedSignatureStep = { index, kind: step.type, signature };
      this.#steps.push(entry);
      this.#byIndex.set(index, entry);
      return;
    }
    if (payload.event_type !== "step.delta") return;
    const delta = payload.delta;
    if (!isRecord(delta)) return;
    if (delta.type === "text") {
      const stepType = this.#stepTypes.get(index);
      if (stepType !== undefined && stepType !== "model_output" && stepType !== "text") return;
      // A text delta on an already-open thought/call step is ignored by the folder.
      if (this.#byIndex.has(index)) return;
      this.#sawOutputStep = true;
      if (typeof delta.text === "string") this.#text += delta.text;
      return;
    }
    if (delta.type === "arguments_delta") {
      if (typeof delta.arguments === "string") {
        this.#callArguments.set(index, (this.#callArguments.get(index) ?? "") + delta.arguments);
      }
      return;
    }
    if (delta.type !== "thought_summary" && delta.type !== "thought_signature") return;
    let entry = this.#byIndex.get(index);
    if (!entry) {
      // A summary delta may open a thought before its start; keep its position.
      entry = { index, kind: "thought", signature: "" };
      this.#steps.push(entry);
      this.#byIndex.set(index, entry);
    }
    if (delta.type === "thought_signature" && typeof delta.signature === "string") {
      entry.signature += delta.signature;
    }
  }

  /** Restores what the last-fragment fold and per-block text split overwrote. */
  repair(message: AssistantMessage): void {
    const thoughts = this.#steps.filter(step => step.kind === "thought");
    const calls = this.#steps.filter(step => step.kind === "function_call");
    let thoughtIndex = 0;
    let callIndex = 0;
    for (const block of message.content) {
      if (block.type === "thinking") {
        const entry = thoughts[thoughtIndex++];
        // An empty signature is meaningful to fx; keep it rather than leaving undefined.
        if (entry) block.thinkingSignature = entry.signature;
      } else if (block.type === "toolCall") {
        const entry = calls[callIndex++];
        if (!entry) continue;
        // fx prefers streamed argument deltas over the step's starting object.
        const streamed = this.#callArguments.get(entry.index);
        if (streamed) {
          try {
            const parsed: unknown = JSON.parse(streamed);
            if (isRecord(parsed)) block.arguments = parsed;
          } catch {
            // A truncated stream keeps OMP's parsed value; the request will reject it.
          }
        }
        if (entry.signature) block.thoughtSignature = entry.signature;
      }
    }
    if (this.#sawOutputStep) {
      const textBlocks = message.content.filter(block => block.type === "text");
      const joined = textBlocks.map(block => block.text).join("");
      if (joined !== this.#text) {
        const first = message.content.findIndex(block => block.type === "text");
        const insertAt = first < 0
          ? message.content.length
          : message.content.slice(0, first).filter(block => block.type !== "text").length;
        message.content = message.content.filter(block => block.type !== "text");
        if (this.#text.length > 0) message.content.splice(insertAt, 0, { type: "text", text: this.#text });
      }
    }
  }
}
