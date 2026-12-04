/**
 * OpenClaw PR #208947's Google Interactions request body.
 * The message conversion preserves OpenClaw's ordered thought, output and tool
 * steps; Pi-only signatures, output caps and result coercions are not applied.
 */
import type { Context, ImageContent, Model, SimpleStreamOptions, Tool } from "@oh-my-pi/pi-ai";
import type { GoogleInteractionsOptions } from "@oh-my-pi/pi-ai/providers/google-interactions";
import { googleToolParameters, mapGoogleToolArguments } from "./tool-parameters";
import { transformOpenClawMessages } from "./transform";

export const SKIP_THOUGHT_SIGNATURE = "skip_thought_signature_validator";

type WireText = { type: "text"; text: string };
type WireImage = { type: "image"; mime_type: string; data: string };
export type OpenClawInteractionStep =
  | { type: "user_input"; content: (WireText | WireImage)[] }
  | { type: "thought"; signature?: string; summary?: WireText[] }
  | { type: "function_call"; id: string; name: string; arguments: Record<string, unknown> }
  | { type: "function_result"; call_id: string; name: string; result: unknown; is_error: boolean }
  | { type: "model_output"; content: WireText[] };

export interface OpenClawInteractionsRequest {
  model: string;
  input: OpenClawInteractionStep[];
  system_instruction?: string;
  tools?: { type: "function"; name: string; description: string; parameters: unknown }[];
  generation_config?: {
    temperature?: number;
    top_p?: number;
    seed?: number;
    max_output_tokens?: number;
    stop_sequences?: string[];
    thinking_level?: string;
    thinking_summaries?: "auto" | "none";
    tool_choice?: unknown;
  };
  store: false;
  stream: true;
}

function openClawToolDeclaration(tool: Tool) {
  return {
    type: "function" as const,
    name: tool.name,
    description: tool.description || "",
    parameters: googleToolParameters(tool.parameters),
  };
}

function openClawToolChoice(choice: NonNullable<GoogleInteractionsOptions["toolChoice"]>): unknown {
  if (typeof choice === "string") return choice;
  return { allowed_tools: { mode: "any", tools: [...choice.allowedFunctionNames] } };
}

export function sanitizeSurrogates(text: string): string {
  return text.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");
}

function convertText(text: string): WireText {
  return { type: "text", text: sanitizeSurrogates(text) || " " };
}

function convertImage(content: ImageContent): WireImage {
  return { type: "image", mime_type: content.mimeType, data: content.data };
}

function convertMessages(model: Model<"google-interactions">, context: Context): OpenClawInteractionStep[] {
  const steps: OpenClawInteractionStep[] = [];
  for (const message of transformOpenClawMessages(context.messages, model)) {
    if (message.role === "user") {
      const parts = typeof message.content === "string" ? [{ type: "text" as const, text: message.content }] : message.content;
      const content = parts.map(item => item.type === "text" ? convertText(item.text) : convertImage(item));
      steps.push({ type: "user_input", content: content.length > 0 ? content : [{ type: "text", text: " " }] });
      continue;
    }
    if (message.role === "toolResult") {
      steps.push({
        type: "function_result",
        call_id: message.toolCallId,
        name: message.toolName || "tool",
        result: message.content.map((item): WireText | WireImage => item.type === "image"
          ? convertImage(item)
          : { type: "text", text: sanitizeSurrogates(item.text) }),
        is_error: message.isError,
      });
      continue;
    }
    if (message.role !== "assistant" || message.stopReason === "error") continue;
    if (message.content.length === 1 && message.content[0]?.type === "text" &&
        message.content[0].text.includes("[assistant turn failed before producing content]")) continue;

    let pendingText: string[] = [];
    const flushText = () => {
      if (pendingText.length === 0) return;
      steps.push({ type: "model_output", content: [{ type: "text", text: pendingText.join("\n\n") }] });
      pendingText = [];
    };
    for (const block of message.content) {
      if (block.type === "thinking") {
        flushText();
        if (block.thinkingSignature) {
          steps.push({
            type: "thought", signature: block.thinkingSignature,
            ...(block.thinking.trim() ? { summary: [{ type: "text", text: sanitizeSurrogates(block.thinking) }] } : {}),
          });
        }
      } else if (block.type === "text") {
        if (block.text.trim()) pendingText.push(sanitizeSurrogates(block.text));
      } else if (block.type === "toolCall") {
        flushText();
        if (block.thoughtSignature && block.thoughtSignature !== SKIP_THOUGHT_SIGNATURE &&
            !message.content.some(candidate => candidate.type === "thinking")) {
          steps.push({ type: "thought", signature: block.thoughtSignature });
        }
        steps.push({
          type: "function_call", id: block.id, name: block.name,
          arguments: mapGoogleToolArguments(context.tools, block.name, block.arguments, "encode"),
        });
      }
    }
    flushText();
  }
  return steps;
}

export function buildOpenClawInteractionsRequest(
  model: Model<"google-interactions">,
  context: Context,
  options: GoogleInteractionsOptions & Pick<SimpleStreamOptions, "disableReasoning" | "reasoning" | "stopSequences"> & { seed?: number } = {},
): OpenClawInteractionsRequest {
  const generationConfig: NonNullable<OpenClawInteractionsRequest["generation_config"]> = {};
  if (options.temperature !== undefined) generationConfig.temperature = options.temperature;
  if (options.topP !== undefined) generationConfig.top_p = options.topP;
  if (options.seed !== undefined) generationConfig.seed = options.seed;
  if (options.maxTokens !== undefined) generationConfig.max_output_tokens = options.maxTokens;
  if (options.stopSequences && options.stopSequences.length > 0) generationConfig.stop_sequences = options.stopSequences;
  if (model.reasoning) {
    const selected = options.reasoning ?? options.thinkingLevel;
    const disabled = options.disableReasoning === true || selected === undefined;
    const normalized = selected?.toLowerCase();
    const level = disabled
      ? model.thinking?.efforts[0]
      : normalized === "xhigh" || normalized === "max" ? "high" : normalized;
    generationConfig.thinking_summaries = disabled || options.hideThinkingSummary ? "none" : "auto";
    if (level) generationConfig.thinking_level = level;
  }
  if (options.toolChoice) generationConfig.tool_choice = openClawToolChoice(options.toolChoice);

  const systemInstruction = (context.systemPrompt ?? []).filter(part => part.length > 0).join("\n\n");
  const tools = context.tools?.map(openClawToolDeclaration);
  return {
    model: model.id,
    input: convertMessages(model, context),
    ...(systemInstruction ? { system_instruction: sanitizeSurrogates(systemInstruction) } : {}),
    ...(tools && tools.length > 0 ? { tools } : {}),
    ...(Object.keys(generationConfig).length > 0 ? { generation_config: generationConfig } : {}),
    store: false,
    stream: true,
  };
}
