/**
 * Google AI Ultra through fx's transport and sign-in
 * (`vercel-labs/fx`, `src/gateway/google_gemini.zig`).
 * OMP owns the credential DB: `/login` stores the custom OAuth provider's
 * grant, and AuthStorage supplies its fresh access token as `options.apiKey`.
 * fx's request body (`request.ts`) and identity headers are specialized here;
 * OMP's Interactions stream remains responsible for SSE parsing and errors.
 */
import { AssistantMessageEventStream } from "@oh-my-pi/pi-ai/utils/event-stream";
import type { Context, Model, OptionsForApi, StreamOptions } from "@oh-my-pi/pi-ai";
import type { OAuthProviderInterface } from "@oh-my-pi/pi-ai/oauth/types";
import { streamGoogleInteractions } from "@oh-my-pi/pi-ai/providers/register-builtins";
import { GOOGLE_AI_ULTRA_CLIENT, fxGoogleOAuthProvider } from "./auth";
import { buildFxInteractionsRequest } from "./request";
import { ThoughtSignatureAccumulator } from "./signatures";

export const PROVIDER_ID = "google-ai-ultra";
/** fx's release version, which its user agent names. */
export const FX_VERSION = "0.0.18";
export const FX_USER_AGENT = `fx/${FX_VERSION}`;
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

/** fx's plan request sends exactly its own headers, no compression, no keep-alive, no redirects. */
function fxFetch(
  base: NonNullable<StreamOptions["fetch"]>,
  request: { accessToken: string; body: Promise<unknown>; signal?: AbortSignal },
): NonNullable<StreamOptions["fetch"]> {
  const fetchImpl: NonNullable<StreamOptions["fetch"]> = async (input, init) => {
    const payload = await request.body;
    request.signal?.throwIfAborted();
    const headers = new Headers();
    headers.set("Authorization", `Bearer ${request.accessToken}`);
    headers.set("Content-Type", "application/json");
    headers.set("User-Agent", FX_USER_AGENT);
    headers.set("Accept", "text/event-stream");
    headers.set("Connection", "close");
    return base(input, {
      ...init,
      headers,
      body: JSON.stringify(payload),
      decompress: false,
      redirect: "manual",
    } as RequestInit);
  };
  if (base.preconnect) fetchImpl.preconnect = base.preconnect;
  return fetchImpl;
}

export function streamFxInteractions(
  model: GoogleModel,
  context: Context,
  options: GoogleOptions,
): AssistantMessageEventStream {
  const requested = options.onPayload;
  // Build and run the hook once, sharing its payload with transport replays.
  const body = (async () => {
    const built = buildFxInteractionsRequest(model, context, options);
    const replacement = await requested?.(built, model);
    return replacement === undefined ? built : replacement;
  })();
  const signatures = new ThoughtSignatureAccumulator();
  const upstream = streamGoogleInteractions(model, context, {
    ...options,
    onPayload: async () => body,
    acceptEmptyResponse: true,
    onSseEvent: (event, observedModel) => {
      signatures.observe(event);
      options.onSseEvent?.(event, observedModel);
    },
    fetch: fxFetch(options.fetch ?? globalThis.fetch, {
      accessToken: options.apiKey ?? "",
      body,
      ...(options.signal ? { signal: options.signal } : {}),
    }),
  });
  const out = new AssistantMessageEventStream();
  void (async () => {
    try {
      for await (const event of upstream) {
        if (event.type === "done") signatures.repair(event.message);
        out.push(event);
      }
      out.end();
    } catch (error) {
      out.fail(error);
    }
  })();
  return out;
}

export function googleAiUltraProviderConfig(): GoogleAiUltraProviderConfig {
  return {
    api: "google-interactions",
    baseUrl: BASE_URL,
    oauth: fxGoogleOAuthProvider,
    stream: (model, context, options) => streamFxInteractions(model, context, options as GoogleOptions),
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

export { GOOGLE_AI_ULTRA_CLIENT, buildFxInteractionsRequest };
