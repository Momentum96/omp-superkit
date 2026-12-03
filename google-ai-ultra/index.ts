/**
 * Google AI Ultra plan as an OMP provider that reaches Google exactly as pi does.
 *
 * earendil-works/pi#12614 talks to `POST <base>/interactions:createPerUserQuota`
 * with pi's Google `Desktop app` client, pi's `User-Agent` and pi's own
 * request body. This extension reuses all three: the credential pi stored is
 * read from pi's `auth.json` (no sign-in here), the `User-Agent` is pi's, and
 * the body comes from `google-ai-ultra-request.ts`, which reproduces pi's
 * `buildRequest` field for field.
 *
 * The transport is OMP's own `google-interactions` stream, kept for SSE
 * parsing and error classification; the payload it would build is replaced
 * through `onPayload` before the request leaves.
 */
import type { AssistantMessageEventStream, Context, Model, OptionsForApi, StreamOptions } from "@oh-my-pi/pi-ai";
import { streamGoogleInteractions } from "@oh-my-pi/pi-ai/providers/register-builtins";
import { PI_GOOGLE_AI_ULTRA_CLIENT, PI_VERSION, piAccessToken, piUserAgent } from "./auth";
import { buildPiInteractionsRequest } from "./request";

export const PROVIDER_ID = "google-ai-ultra";
const BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

/**
 * Placeholder the host stores as the provider's key; every request's
 * `Authorization` is replaced with pi's live access token before it is sent.
 */
const CREDENTIAL_PLACEHOLDER = "pi-google-ai-ultra";

type GoogleModel = Model<"google-interactions">;
type GoogleOptions = OptionsForApi<"google-interactions">;

const MODELS = [
  {
    id: "gemini-4-hydrogen",
    name: "Gemini 4 Hydrogen",
    thinking: { mode: "google-level", efforts: ["low", "medium", "high", "xhigh"], requiresEffort: true },
  },
  {
    id: "gemini-4-neon",
    name: "Gemini 4 Neon",
    thinking: { mode: "google-level", efforts: ["low", "medium", "high", "xhigh"], requiresEffort: true },
  },
  {
    id: "gemini-4-carbon",
    name: "Gemini 4 Carbon",
    thinking: { mode: "google-level", efforts: ["low", "medium", "high"], requiresEffort: true },
  },
  {
    id: "gemini-3.5-flash-lite",
    name: "Gemini 3.5 Flash-Lite",
    thinking: { mode: "google-level", efforts: ["minimal", "low", "medium", "high"], requiresEffort: true },
  },
] as const;

export interface GoogleAiUltraProviderConfig {
  api: "google-interactions";
  baseUrl: string;
  apiKey: string;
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

/**
 * Sends pi's bytes: pi's `User-Agent` and access token in the headers, and the
 * serialized body pi's `buildRequest` produced.
 *
 * The body is serialized here rather than left to the transport because the
 * transport falls back to its own request when a payload hook returns `null`,
 * while pi sends the four bytes `null`. Serializing here keeps every
 * replacement — `null` included — exactly as pi sends it.
 */
function piFetch(
  base: NonNullable<StreamOptions["fetch"]>,
  body: Promise<unknown>,
  signal?: AbortSignal,
): NonNullable<StreamOptions["fetch"]> {
  const fetchImpl: NonNullable<StreamOptions["fetch"]> = async (input, init) => {
    const [token, payload] = await Promise.all([piAccessToken(signal), body]);
    const headers = new Headers(init?.headers);
    headers.set("User-Agent", piUserAgent());
    headers.set("Authorization", `Bearer ${token}`);
    return base(input, { ...init, headers, body: JSON.stringify(payload) });
  };
  if (base.preconnect) fetchImpl.preconnect = base.preconnect;
  return fetchImpl;
}

/** Streams one turn with pi's body and identity. */
export function streamPiInteractions(
  model: GoogleModel,
  context: Context,
  options: GoogleOptions,
): AssistantMessageEventStream {
  const requested = options.onPayload;
  // pi builds the body and runs the hook once, before its retry loop, so every
  // attempt sends the same bytes.
  const body = (async () => {
    const built = buildPiInteractionsRequest(model, context, options);
    const replacement = await requested?.(built, model);
    return replacement === undefined ? built : replacement;
  })();
  return streamGoogleInteractions(model, context, {
    ...options,
    // A hook replacement may be `null`, which the transport would discard; the
    // fetch wrapper serializes the real body, so the transport's own copy is
    // only what its request dump records.
    onPayload: async () => body,
    // pi accepts a completed response as final; OMP would otherwise re-POST an
    // empty completion.
    acceptEmptyResponse: true,
    fetch: piFetch(options.fetch ?? globalThis.fetch, body, options.signal),
  });
}

export function googleAiUltraProviderConfig(): GoogleAiUltraProviderConfig {
  return {
    api: "google-interactions",
    baseUrl: BASE_URL,
    apiKey: CREDENTIAL_PLACEHOLDER,
    stream: (model, context, options) => streamPiInteractions(model, context, options as GoogleOptions),
    // The plan endpoint has no model list; pi ships this fixed roster.
    models: MODELS.map(({ id, name, thinking }) => ({
      id,
      name,
      reasoning: true,
      thinking,
      input: ["text", "image"],
      // Covered by the plan.
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 1_048_576,
      maxTokens: 65_536,
    })),
  };
}

export default function registerGoogleAiUltra(pi: {
  registerProvider?(name: string, config: GoogleAiUltraProviderConfig): void;
}): void {
  pi.registerProvider?.(PROVIDER_ID, googleAiUltraProviderConfig());
}

export { PI_GOOGLE_AI_ULTRA_CLIENT, PI_VERSION, piUserAgent, buildPiInteractionsRequest };
