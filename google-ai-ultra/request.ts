/**
 * fx's Google Interactions request body
 * (`vercel-labs/fx`, `src/gateway/gemini_interactions_protocol.zig`).
 *
 * OMP normalizes the transcript first (`transformMessages`), then this writes
 * fx's wire: one text block before images in a user turn, signed thoughts then
 * one model output then calls in an assistant turn, tool results as
 * `{content}`, valid request-local tool-call ids, and a generation config that
 * always asks for thought summaries and never carries sampling or output-cap
 * fields on this route.
 */
import { createHash } from "node:crypto";
import type { AssistantMessage, Context, ImageContent, Message, Model, SimpleStreamOptions, TextContent, ThinkingContent, Tool } from "@oh-my-pi/pi-ai";
import type { GoogleInteractionsOptions } from "@oh-my-pi/pi-ai/providers/google-interactions";
import { transformMessages } from "@oh-my-pi/pi-ai/providers/transform-messages";
import { arkToWireSchema, isArkSchema } from "@oh-my-pi/pi-ai/utils/schema";

export const SKIP_THOUGHT_SIGNATURE = "skip_thought_signature_validator";

const DESCRIPTION_MAX_BYTES = 1024;
const DESCRIPTION_TRUNCATION = "... [truncated]";

type WireText = { type: "text"; text: string };
type WireImage = { type: "image"; mime_type: string; data: string };
type ToolResultValue = { content: string };
export type FxInteractionStep =
  | { type: "user_input"; content: (WireText | WireImage)[] }
  | { type: "thought"; signature?: string; summary?: WireText[] }
  | { type: "function_call"; id: string; name: string; arguments: Record<string, unknown> }
  | {
      type: "function_result";
      call_id: string;
      name: string;
      result: ToolResultValue;
      is_error: boolean;
    }
  | { type: "model_output"; content: WireText[] };

export interface FxInteractionsRequest {
  model: string;
  store: false;
  stream: true;
  system_instruction?: string;
  input: FxInteractionStep[];
  tools?: { type: "function"; name: string; description: string; parameters: unknown }[];
  generation_config: {
    thinking_level?: string;
    thinking_summaries: "auto";
    tool_choice?: "auto" | "any" | "none";
  };
}

type ToolChoice = NonNullable<GoogleInteractionsOptions["toolChoice"]>;

/** fx caps every function description at 1,024 UTF-8 bytes. */
export function cappedDescription(description: string): string {
  if (Buffer.byteLength(description, "utf8") <= DESCRIPTION_MAX_BYTES) return description;
  const limit = DESCRIPTION_MAX_BYTES - DESCRIPTION_TRUNCATION.length;
  let bytes = 0;
  let end = 0;
  for (const character of description) {
    bytes += Buffer.byteLength(character, "utf8");
    if (bytes > limit) break;
    end += character.length;
  }
  return description.slice(0, end) + DESCRIPTION_TRUNCATION;
}

export function sanitizeSurrogates(text: string): string {
  return text.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");
}

/**
 * fx keeps a signed turn's id verbatim and hashes other nonportable ids once.
 */
function projectToolCallIds(messages: Message[]): Map<string, string> {
  const ids = new Map<string, string>();
  const protectedIds = new Set<string>();
  for (const message of messages) {
    if (message.role === "assistant") {
      const signed = message.content.some(block => block.type === "thinking" && block.thinkingSignature !== undefined);
      for (const block of message.content) {
        if (block.type !== "toolCall") continue;
        if (block.id.length === 0) throw new Error("Invalid tool call id");
        if (!ids.has(block.id)) ids.set(block.id, block.id);
        if (signed) protectedIds.add(block.id);
      }
    } else if (message.role === "toolResult") {
      if (message.toolCallId.length === 0) throw new Error("Invalid tool call id");
      if (!ids.has(message.toolCallId)) ids.set(message.toolCallId, message.toolCallId);
    }
  }
  const used = new Set(ids.values());
  for (const source of [...ids.keys()]) {
    if (/^[A-Za-z0-9_-]{1,64}$/.test(source)) continue;
    if (protectedIds.has(source)) continue;
    const digest = createHash("sha256").update(source).digest("hex").slice(0, 40);
    for (let attempt = 0; attempt <= ids.size; attempt++) {
      const candidate = `fx_${digest}_${attempt}`;
      if (used.has(candidate)) continue;
      ids.set(source, candidate);
      used.add(candidate);
      break;
    }
    if (ids.get(source) === source) throw new Error("Tool call id mapping exhausted");
  }
  return ids;
}

function wireImage(image: ImageContent): WireImage {
  // Keep the bytes fx verified, normalized to standard padded base64.
  return { type: "image", mime_type: image.mimeType, data: Buffer.from(image.data, "base64").toString("base64") };
}

function userTurn(content: string | (TextContent | ImageContent)[]): FxInteractionStep {
  const parts = typeof content === "string" ? [{ type: "text" as const, text: content }] : content;
  const text = parts
    .filter((item): item is { type: "text"; text: string } => item.type === "text")
    .map(item => sanitizeSurrogates(item.text))
    .join("\n\n");
  const images = parts
    .filter((item): item is ImageContent => item.type === "image")
    .map(wireImage);
  // fx writes the text block first, and keeps it (empty) when there are no images.
  const blocks: (WireText | WireImage)[] = text.length > 0 || images.length === 0 ? [{ type: "text", text }] : [];
  return { type: "user_input", content: [...blocks, ...images] };
}

function assistantTurn(
  message: AssistantMessage,
  wireIds: Map<string, string>,
  original?: AssistantMessage,
): FxInteractionStep[] {
  const steps: FxInteractionStep[] = [];
  // A native turn's own thoughts include blank summaries the transform drops;
  // foreign turns still use the transform's demoted/paired blocks.
  const source = original ?? message;
  const thoughts = source.content.filter(
    (block): block is ThinkingContent => block.type === "thinking" && block.thinkingSignature !== undefined,
  );
  const thoughtSteps: FxInteractionStep[] = [];
  for (const block of thoughts) {
    const summary = block.thinking.length > 0 ? sanitizeSurrogates(block.thinking) : "";
    thoughtSteps.push({
      type: "thought",
      signature: block.thinkingSignature,
      summary: summary.length > 0 ? [{ type: "text", text: summary }] : [],
    });
  }
  steps.push(...thoughtSteps);
  const text = message.content
    .filter((block): block is { type: "text"; text: string } => block.type === "text" && block.text.length > 0)
    .map(block => sanitizeSurrogates(block.text))
    .join("");
  if (text) steps.push({ type: "model_output", content: [{ type: "text", text }] });

  const calls = message.content.filter(block => block.type === "toolCall");
  if (calls.length > 0) {
    // fx emits the documented placeholder when the turn carries no stored
    // thought replay, and Gemini rejects an unsigned call outright.
    if (thoughts.length === 0) steps.push({ type: "thought", signature: SKIP_THOUGHT_SIGNATURE });
    for (const call of calls) {
      steps.push({
        type: "function_call",
        id: wireIds.get(call.id) ?? call.id,
        name: call.name,
        arguments: call.arguments,
      });
    }
  }
  return steps;
}

function toolResult(
  message: Extract<Message, { role: "toolResult" }>,
  name: string,
  callId: string,
): FxInteractionStep {
  const text = message.content
    .filter((block): block is { type: "text"; text: string } => block.type === "text")
    .map(block => sanitizeSurrogates(block.text))
    .join("\n");
  const result: ToolResultValue = { content: text };
  return {
    type: "function_result",
    call_id: callId,
    name,
    result,
    is_error: message.isError,
  };
}

function convertMessages(model: Model<"google-interactions">, context: Context): FxInteractionStep[] {
  // Keep foreign ids for fx's alias hash; the transform still repairs pairing.
  const messages = transformMessages(context.messages, model, id => id);
  const wireIds = projectToolCallIds(messages);
  const callNames = new Map<string, string>();
  const originals = new Map<number, AssistantMessage>();
  for (const message of context.messages) {
    if (message.role === "assistant") originals.set(message.timestamp, message);
  }
  const steps: FxInteractionStep[] = [];

  for (const message of messages) {
    if (message.role === "user" || message.role === "developer") {
      steps.push(userTurn(message.content));
      continue;
    }
    if (message.role === "toolResult") {
      steps.push(toolResult(
        message,
        message.toolName || callNames.get(message.toolCallId) || "",
        wireIds.get(message.toolCallId) ?? message.toolCallId,
      ));
      continue;
    }
    if (message.role !== "assistant") continue;
    for (const block of message.content) {
      if (block.type === "toolCall") callNames.set(block.id, block.name);
    }
    const original = originals.get(message.timestamp);
    const sameModel = original !== undefined &&
      original.model === model.id &&
      original.provider === model.provider &&
      original.api === model.api;
    steps.push(...assistantTurn(message, wireIds, sameModel ? original : undefined));
  }
  return steps;
}

function selectTools(
  tools: readonly Tool[] | undefined,
  choice: ToolChoice | undefined,
): { declarations: FxInteractionsRequest["tools"]; toolChoice?: "auto" | "any" | "none" } {
  if (!tools || tools.length === 0 || choice === "none") return { declarations: undefined };
  let selected = tools;
  let mode: "auto" | "any" = "auto";
  if (choice === "any") mode = "any";
  if (choice && typeof choice === "object") {
    const allowed = new Set(choice.allowedFunctionNames);
    selected = tools.filter(tool => allowed.has(tool.name));
    mode = "any";
  }
  const declarations = selected.map(tool => {
    const parameters = isArkSchema(tool.parameters) ? arkToWireSchema(tool.parameters) : tool.parameters;
    return {
      type: "function" as const,
      name: tool.name,
      description: cappedDescription(tool.description || ""),
      parameters,
    };
  });
  if (declarations.length === 0) return { declarations: undefined };
  return { declarations, toolChoice: mode };
}

type BuilderOptions = GoogleInteractionsOptions & Pick<SimpleStreamOptions, "disableReasoning" | "reasoning" | "stopSequences"> & { seed?: number };

function thinkingLevel(model: Model<"google-interactions">, options: BuilderOptions): string | undefined {
  if (!model.reasoning || options.disableReasoning === true) return undefined;
  const selected = (options.reasoning ?? options.thinkingLevel)?.toLowerCase();
  if (!selected || selected === "auto") return undefined;
  return selected;
}

export function buildFxInteractionsRequest(
  model: Model<"google-interactions">,
  context: Context,
  options: BuilderOptions = {},
): FxInteractionsRequest {
  const { declarations, toolChoice } = selectTools(context.tools, options.toolChoice);
  const level = thinkingLevel(model, options);
  const systemInstruction = (context.systemPrompt ?? []).filter(part => part.length > 0).join("\n\n");
  return {
    model: model.id,
    store: false,
    stream: true,
    ...(systemInstruction ? { system_instruction: sanitizeSurrogates(systemInstruction) } : {}),
    input: convertMessages(model, context),
    ...(declarations ? { tools: declarations } : {}),
    generation_config: {
      ...(level ? { thinking_level: level } : {}),
      thinking_summaries: "auto",
      ...(toolChoice ? { tool_choice: toolChoice } : {}),
    },
  };
}
