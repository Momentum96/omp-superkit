/**
 * Transcript normalization before OpenClaw's Interactions message conversion.
 *
 * Tool call ids are trimmed for result pairing, missing calls receive OpenClaw's
 * error result, and failed turns follow OpenClaw's drop-or-marker classification.
 */
const MISSING_TOOL_RESULT = "Tool call interrupted before a result was recorded; its outcome is unknown. Retry only if the operation is read-only or safe to repeat. If it may have had side effects, verify the current state first instead of repeating it.";
const FAILED_ASSISTANT_REPLAY = "[This turn failed before it completed. Do not redo its work without confirming with the user first.]";
const STREAM_ERROR_FALLBACK = "[assistant turn failed before producing content]";

import type { AssistantMessage, ImageContent, Message, Model, TextContent, ToolCall, ToolResultMessage } from "@oh-my-pi/pi-ai";

const NON_VISION_USER_IMAGE_PLACEHOLDER = "(image omitted: model does not support images)";
const NON_VISION_TOOL_IMAGE_PLACEHOLDER = "(tool image omitted: model does not support images)";

function replaceImagesWithPlaceholder(content: (TextContent | ImageContent)[], placeholder: string): TextContent[] {
  const result: TextContent[] = [];
  let previousWasPlaceholder = false;
  for (const block of content) {
    if (block.type === "image") {
      if (!previousWasPlaceholder) result.push({ type: "text", text: placeholder });
      previousWasPlaceholder = true;
      continue;
    }
    result.push(block);
    previousWasPlaceholder = block.text === placeholder;
  }
  return result;
}

function downgradeUnsupportedImages(messages: Message[], model: Model): Message[] {
  if (model.input.includes("image")) return messages;
  return messages.map(message => {
    if (message.role === "user" || message.role === "developer") {
      // A string prompt carries no image to replace.
      if (typeof message.content === "string") return message;
      return { ...message, content: replaceImagesWithPlaceholder(message.content, NON_VISION_USER_IMAGE_PLACEHOLDER) };
    }
    if (message.role === "toolResult") {
      return { ...message, content: replaceImagesWithPlaceholder(message.content, NON_VISION_TOOL_IMAGE_PLACEHOLDER) };
    }
    return message;
  });
}

/** Normalize one transcript without rewriting tool call ids. */
export function transformOpenClawMessages(messages: Message[], model: Model): Message[] {
  const normalizedMessages = messages.map(message =>
    message.content == null ? ({ ...message, content: [] } as Message) : message,
  );
  const imageAwareMessages = downgradeUnsupportedImages(normalizedMessages, model);

  const transformed = imageAwareMessages.map(message => {
    if (message.role !== "assistant") return message;
    if ((message.stopReason === "error" || message.stopReason === "aborted") &&
        !message.content.some(block => block.type === "toolCall") &&
        !message.content.some(block => block.type === "text" && block.text.trim() && block.text.trim() !== STREAM_ERROR_FALLBACK)) {
      return { ...message, content: [] };
    }
    const isSameModel =
      message.provider === model.provider && message.api === model.api && message.model === model.id;
    const content = message.content.flatMap(block => {
      if (block.type === "thinking") {
        if (!isSameModel && message.api === "anthropic-messages") return [];
        if (isSameModel && block.thinkingSignature) return block;
        if (!block.thinking.trim()) return [];
        return isSameModel ? block : { type: "text" as const, text: block.thinking };
      }
      if (block.type === "text") return isSameModel ? block : { type: "text" as const, text: block.text };
      if (block.type === "toolCall") {
        const { thoughtSignature: _dropped, ...unsigned } = block;
        return { ...(isSameModel ? block : unsigned), id: block.id.trim() };
      }
      return block;
    });
    return { ...message, content };
  });

  // Second pass: synthetic results for orphaned tool calls, in transcript order.
  const result: Message[] = [];
  let pendingToolCalls: ToolCall[] = [];
  let existingToolResultIds = new Set<string>();
  const closePendingToolCalls = () => {
    for (const call of pendingToolCalls) {
      if (existingToolResultIds.has(call.id)) continue;
      result.push({
        role: "toolResult",
        toolCallId: call.id,
        toolName: call.name,
        content: [{ type: "text", text: MISSING_TOOL_RESULT }],
        isError: true,
        timestamp: Date.now(),
      } as ToolResultMessage);
    }
    pendingToolCalls = [];
    existingToolResultIds = new Set();
  };

  for (const message of transformed) {
    if (message.role === "assistant") {
      closePendingToolCalls();
      if (message.stopReason === "error" || message.stopReason === "aborted") {
        const hasCalls = message.content.some(block => block.type === "toolCall");
        const hasVisibleText = message.content.some(block =>
          block.type === "text" && block.text.trim() && block.text.trim() !== STREAM_ERROR_FALLBACK,
        );
        if (hasCalls || !hasVisibleText) continue;
        result.push({ ...message, content: [{ type: "text", text: FAILED_ASSISTANT_REPLAY }] });
        continue;
      }
      const calls = message.content.filter((block): block is ToolCall => block.type === "toolCall");
      if (calls.length > 0) {
        pendingToolCalls = calls;
        existingToolResultIds = new Set();
      }
      result.push(message);
    } else if (message.role === "toolResult") {
      const toolCallId = message.toolCallId.trim();
      existingToolResultIds.add(toolCallId);
      result.push(toolCallId === message.toolCallId ? message : { ...message, toolCallId });
    } else if (message.role === "user") {
      // A new user turn interrupts tool flow.
      closePendingToolCalls();
      result.push(message);
    } else {
      result.push(message);
    }
  }

  closePendingToolCalls();
  return result;
}

export type { AssistantMessage };
