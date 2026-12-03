/**
 * pi's own Google AI Ultra credential, used as-is.
 *
 * No sign-in runs here: the credential pi stored for the `google-ai-ultra`
 * provider is read from pi's `auth.json` and its access token is sent. When the
 * token has expired, it is renewed with pi's refresh token and DPoP key
 * (RFC 9449), exactly as pi renews it; the renewed token stays in memory and
 * pi's file is left untouched.
 *
 * The credential is read from pi's own locations: `PI_AUTH_JSON`,
 * `$PI_CONFIG_DIR/agent/auth.json`, or `~/.pi/agent/auth.json`.
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  importDpopKey,
  parseDpopPrivateJwk,
  randomDpopJti,
  signDpopProof,
  type DpopPrivateJwk,
  type DpopProofClaims,
} from "@oh-my-pi/pi-ai/oauth/dpop";
import { isRecord } from "@oh-my-pi/pi-utils";

/** pi's Google `Desktop app` client for the AI Ultra plan, approved by Google for pi only. */
export const PI_GOOGLE_AI_ULTRA_CLIENT = {
  clientId: "1023131902207-qip7ip8p3hl0hi4cptjkv2dkigkt03om.apps.googleusercontent.com",
  clientSecret: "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",
} as const;

/** The pi release whose identity and client this extension reuses. */
export const PI_VERSION = "1.8.0";

const PROVIDER_ID = "google-ai-ultra";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const QUOTA_SCOPE = "https://www.googleapis.com/auth/generative-language.peruserquota";
const SIGN_IN_AGAIN = "Your Google AI Ultra plan sign-in is no longer valid. Run `pi` to sign in again.";

/** pi's stored OAuth credential, as `auth.json` holds it. */
export interface PiCredential {
  access: string;
  refresh: string;
  expires: number;
  dpopKey?: DpopPrivateJwk;
  dpopNonce?: string;
  scope?: string;
}

/** The `User-Agent` pi sends: `pi/<version> (<platform>; <runtime>; <arch>)`. */
export function piUserAgent(): string {
  const bun = typeof process !== "undefined" ? process.versions?.bun : undefined;
  const product = `pi/${PI_VERSION}`;
  return bun ? `${product} (${process.platform}; bun/${bun}; ${process.arch})` : `${product} (browser)`;
}

function piAuthPath(): string {
  const explicit = process.env.PI_AUTH_JSON?.trim();
  if (explicit) return explicit;
  const configDir = process.env.PI_CONFIG_DIR?.trim();
  return configDir ? join(configDir, "agent", "auth.json") : join(homedir(), ".pi", "agent", "auth.json");
}

/** pi's stored `google-ai-ultra` credential, or undefined when pi has none. */
export function readPiCredential(): PiCredential | undefined {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(piAuthPath(), "utf8").replace(/^\uFEFF/, ""));
  } catch {
    return undefined;
  }
  if (!isRecord(data)) return undefined;
  const credential = data[PROVIDER_ID];
  if (!isRecord(credential) || credential.type !== "oauth") return undefined;
  const access = typeof credential.access === "string" ? credential.access : "";
  const refresh = typeof credential.refresh === "string" ? credential.refresh : "";
  const expires = typeof credential.expires === "number" ? credential.expires : 0;
  if (!access || !refresh) return undefined;
  const dpopKey = parseDpopPrivateJwk(credential.dpopKey);
  const dpopNonce = typeof credential.dpopNonce === "string" ? credential.dpopNonce : undefined;
  const scope = typeof credential.scope === "string" ? credential.scope : undefined;
  return {
    access,
    refresh,
    expires,
    ...(dpopKey && { dpopKey }),
    ...(dpopNonce && { dpopNonce }),
    ...(scope && { scope }),
  };
}

function accessExpiry(expiresIn: unknown): number {
  const seconds = typeof expiresIn === "number" && expiresIn > 0 ? expiresIn : 3599;
  return Date.now() + seconds * 1000;
}

function quotaScope(value: unknown): string {
  if (typeof value !== "string" || !value.split(/\s+/).includes(QUOTA_SCOPE)) {
    throw new Error("Google did not grant AI Ultra plan access to this credential. Sign in with `pi` again.");
  }
  return value;
}

interface TokenResponse {
  response: Response;
  body: Record<string, unknown>;
  nonce: string | undefined;
  serverTime: number;
}

async function postToken(
  credential: PiCredential,
  params: Record<string, string>,
  claims: Omit<DpopProofClaims, "htm" | "htu">,
  signal?: AbortSignal,
): Promise<TokenResponse> {
  const storedKey = parseDpopPrivateJwk(credential.dpopKey);
  if (!storedKey) throw new Error(SIGN_IN_AGAIN);
  const proof = await signDpopProof(await importDpopKey(storedKey), { htm: "POST", htu: TOKEN_URL, ...claims });
  const timeout = AbortSignal.timeout(30_000);
  const bounded = signal ? AbortSignal.any([signal, timeout]) : timeout;
  bounded.throwIfAborted();
  // pi's token request: no explicit User-Agent, fetch's default redirect
  // policy, and the client fields after the grant parameters.
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", DPoP: proof },
    body: new URLSearchParams({
      ...params,
      client_id: PI_GOOGLE_AI_ULTRA_CLIENT.clientId,
      client_secret: PI_GOOGLE_AI_ULTRA_CLIENT.clientSecret,
    }),
    signal: bounded,
  });
  let body: Record<string, unknown> = {};
  try {
    const payload: unknown = await response.json();
    if (isRecord(payload)) body = payload;
  } catch (cause) {
    if (!(cause instanceof SyntaxError)) throw cause;
  }
  bounded.throwIfAborted();
  if (response.ok && Object.keys(body).length === 0) {
    throw new Error("Google returned a malformed token response.");
  }
  return {
    response,
    body,
    nonce: response.headers.get("DPoP-Nonce")?.trim() || undefined,
    serverTime: Math.floor(Date.parse(response.headers.get("Date") ?? "") / 1000),
  };
}

/** Renew pi's grant with its DPoP key, retrying the two rejections Google documents. */
export async function refreshPiCredential(credential: PiCredential, signal?: AbortSignal): Promise<PiCredential> {
  // pi's two-retry budget: a stale nonce and a skewed clock are each fixed by
  // one retry, in either order, never an uncertain network error.
  const proof: { nonce?: string; iat?: number } = {
    ...(typeof credential.dpopNonce === "string" && { nonce: credential.dpopNonce }),
  };
  const postRefresh = () =>
    postToken(
      credential,
      { grant_type: "refresh_token", refresh_token: credential.refresh },
      { jti: randomDpopJti(), ...proof },
      signal,
    );
  let result = await postRefresh();
  for (let retry = 0; retry < 2; retry++) {
    if (result.body.error === "use_dpop_nonce" && result.nonce && proof.nonce !== result.nonce) {
      proof.nonce = result.nonce;
    } else if (result.body.error === "invalid_dpop_proof" && proof.iat === undefined && Number.isFinite(result.serverTime)) {
      proof.iat = result.serverTime;
    } else {
      break;
    }
    result = await postRefresh();
  }
  const { response, body } = result;
  const access = typeof body.access_token === "string" ? body.access_token : "";
  if (!response.ok || !access) {
    if (body.error === "invalid_grant" || body.error === "unauthorized_client") throw new Error(SIGN_IN_AGAIN);
    throw new Error(`Google token refresh failed (HTTP ${response.status}).`);
  }
  const dpopNonce = result.nonce ?? proof.nonce;
  return {
    ...credential,
    access,
    refresh: typeof body.refresh_token === "string" ? body.refresh_token : credential.refresh,
    expires: accessExpiry(body.expires_in),
    ...(body.scope !== undefined && { scope: quotaScope(body.scope) }),
    ...(dpopNonce && { dpopNonce }),
  };
}

let renewal: { grant: string; credential: Promise<PiCredential> } | undefined;

/**
 * A valid access token for pi's credential.
 *
 * pi's file is read on every call, so signing out or switching accounts in pi
 * takes effect here too. Only a renewal made from the same stored grant is
 * reused, and concurrent callers share one refresh, as pi's credential store
 * serializes its own.
 */
export async function piAccessToken(signal?: AbortSignal): Promise<string> {
  const stored = readPiCredential();
  if (!stored) {
    renewal = undefined;
    throw new Error(
      `No Google AI Ultra credential. Sign in with \`pi\` (it stores ${PROVIDER_ID} in ${piAuthPath()}).`,
    );
  }
  if (stored.expires - Date.now() > 5 * 60_000) return stored.access;
  if (renewal?.grant === stored.refresh) {
    const renewed = await renewal.credential;
    if (renewed.expires - Date.now() > 60_000) return renewed.access;
  }
  const pending = refreshPiCredential(stored, signal);
  renewal = { grant: stored.refresh, credential: pending };
  try {
    return (await pending).access;
  } catch (cause) {
    if (renewal?.credential === pending) renewal = undefined;
    throw cause;
  }
}

/** Exported for tests: forget the in-memory renewal. */
export function resetPiCredentialCache(): void {
  renewal = undefined;
}
