/**
 * Google AI Ultra through OpenClaw PR #208947's transport and OAuth client.
 * OMP owns the credential DB: `/login` stores the custom OAuth provider's
 * grant, and AuthStorage supplies its fresh access token as `options.apiKey`.
 * Only the OpenClaw payload and transport identity are specialized here; OMP's
 * Interactions stream remains responsible for SSE parsing and error handling.
 */
import { AssistantMessageEventStream } from "@oh-my-pi/pi-ai/utils/event-stream";
import type { AssistantMessage, Context, Model, OptionsForApi, StreamOptions, Tool } from "@oh-my-pi/pi-ai";
import type { OAuthProviderInterface } from "@oh-my-pi/pi-ai/oauth/types";
import { streamGoogleInteractions } from "@oh-my-pi/pi-ai/providers/register-builtins";
import {
  OPENCLAW_GOOGLE_AI_ULTRA_CLIENT,
  OPENCLAW_VERSION,
  openClawGoogleOAuthProvider,
  openClawUserAgent,
} from "./auth";
import { buildOpenClawInteractionsRequest } from "./request";
import { mapGoogleToolArguments } from "./tool-parameters";

export const PROVIDER_ID = "google-ai-ultra";
const BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

type GoogleModel = Model<"google-interactions">;
type GoogleOptions = OptionsForApi<"google-interactions">;

const MODELS = [
  { id: "gemini-4-hydrogen", name: "Gemini 4 Hydrogen", thinking: { mode: "google-level", efforts: ["low", "medium", "high", "xhigh"], requiresEffort: true } },
  { id: "gemini-4-neon", name: "Gemini 4 Neon", thinking: { mode: "google-level", efforts: ["low", "medium", "high", "xhigh"], requiresEffort: true } },
  { id: "gemini-4-carbon", name: "Gemini 4 Carbon", thinking: { mode: "google-level", efforts: ["low", "medium", "high"], requiresEffort: true } },
  { id: "gemini-3.5-flash-lite", name: "Gemini 3.5 Flash-Lite", thinking: { mode: "google-level", efforts: ["minimal", "low", "medium", "high"], requiresEffort: true } },
  { id: "gemini-flash-lite-latest", name: "Gemini Flash-Lite Latest", thinking: { mode: "google-level", efforts: ["minimal", "low", "medium", "high"], requiresEffort: true } },
] as const;

export interface GoogleAiUltraProviderConfig {
  api: "google-interactions";
  baseUrl: string;
  oauth: OAuthProviderInterface;
  stream(model: GoogleModel, context: Context, options: StreamOptions): AssistantMessageEventStream;
  models: Array<{
    id: string;
    name: string;
    reasoning: true;
    thinking: { mode: "google-level"; efforts: readonly string[]; requiresEffort: true };
    input: ("text" | "image")[];
    cost: { input: number; output: number; cacheRead: number; cacheWrite: number };
    contextWindow: number;
    maxTokens: number;
  }>;
}

/** OpenClaw's per-user-quota request, with every conflicting header removed. */
function openClawFetch(
  base: NonNullable<StreamOptions["fetch"]>,
  request: { accessToken: string; body: Promise<unknown>; signal?: AbortSignal },
): NonNullable<StreamOptions["fetch"]> {
  const fetchImpl: NonNullable<StreamOptions["fetch"]> = async (input, init) => {
    const payload = await request.body;
    request.signal?.throwIfAborted();
    const headers = new Headers(init?.headers);
    for (const name of [...headers.keys()]) {
      if (["accept", "x-goog-api-key", "x-goog-user-project", "dpop", "authorization", "content-type", "user-agent"].includes(name.toLowerCase())) {
        headers.delete(name);
      }
    }
    headers.set("Authorization", `Bearer ${request.accessToken}`);
    headers.set("Content-Type", "application/json");
    headers.set("User-Agent", openClawUserAgent());
    headers.set("x-goog-api-client", openClawUserAgent());
    headers.set("Api-Revision", "2026-05-20");
    return base(input, { ...init, headers, body: JSON.stringify(payload) });
  };
  if (base.preconnect) fetchImpl.preconnect = base.preconnect;
  return fetchImpl;
}

function decodeResponseAliases(message: AssistantMessage, tools: readonly Tool[] | undefined): AssistantMessage {
  return {
    ...message,
    content: message.content.map(block => block.type === "toolCall"
      ? { ...block, arguments: mapGoogleToolArguments(tools, block.name, block.arguments, "decode") }
      : block),
  };
}

function forwardResponseAliases(upstream: AssistantMessageEventStream, tools: readonly Tool[] | undefined): AssistantMessageEventStream {
  const downstream = new AssistantMessageEventStream();
  downstream.forwardLocalWorkFrom(upstream);
  void (async () => {
    try {
      for await (const event of upstream) {
        if (event.type === "done" || event.type === "error") {
          const message = decodeResponseAliases(event.type === "done" ? event.message : event.error, tools);
          downstream.push(event.type === "done" ? { ...event, message } : { ...event, error: message });
        } else if (event.type === "toolcall_end") {
          downstream.push({
            ...event,
            toolCall: { ...event.toolCall, arguments: mapGoogleToolArguments(tools, event.toolCall.name, event.toolCall.arguments, "decode") },
            partial: decodeResponseAliases(event.partial, tools),
          });
        } else {
          downstream.push(event);
        }
      }
    // Stream error event is the response at this boundary; propagate every cause.
    } catch (cause) { // no-excuse-ok: catch
      downstream.fail(cause);
    }
  })();
  return downstream;
}

export function streamOpenClawInteractions(
  model: GoogleModel,
  context: Context,
  options: GoogleOptions,
): AssistantMessageEventStream {
  const requested = options.onPayload;
  // Build and run the hook once, sharing its payload with transport replays.
  const body = (async () => {
    const built = buildOpenClawInteractionsRequest(model, context, options);
    const replacement = await requested?.(built, model);
    return replacement === undefined ? built : replacement;
  })();
  return forwardResponseAliases(streamGoogleInteractions(model, context, {
    ...options,
    onPayload: async () => body,
    acceptEmptyResponse: true,
    fetch: openClawFetch(options.fetch ?? globalThis.fetch, {
      accessToken: options.apiKey ?? "",
      body,
      ...(options.signal ? { signal: options.signal } : {}),
    }),
  }), context.tools);
}

export function googleAiUltraProviderConfig(): GoogleAiUltraProviderConfig {
  return {
    api: "google-interactions",
    baseUrl: BASE_URL,
    oauth: openClawGoogleOAuthProvider,
    stream: (model, context, options) => streamOpenClawInteractions(model, context, options as GoogleOptions),
    models: MODELS.map(({ id, name, thinking }) => ({
      id, name, reasoning: true, thinking, input: ["text", "image"],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 1_048_576, maxTokens: 65_536,
    })),
  };
}

export default function registerGoogleAiUltra(pi: {
  registerProvider?(name: string, config: GoogleAiUltraProviderConfig): void;
}): void {
  pi.registerProvider?.(PROVIDER_ID, googleAiUltraProviderConfig());
}

export { OPENCLAW_GOOGLE_AI_ULTRA_CLIENT, OPENCLAW_VERSION, openClawUserAgent, buildOpenClawInteractionsRequest };
