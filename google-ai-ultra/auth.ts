/**
 * OpenClaw's Google AI Ultra sign-in, hosted by OMP's `/login` and credential DB.
 *
 * Returning credentials from `login` and implementing `refreshToken` lets OMP's
 * AuthStorage own persistence, refresh leases and rotated-token writes. This
 * module never opens a second credential file or database.
 */
import { createHash } from "node:crypto";
import { OAuthError } from "@oh-my-pi/pi-ai/error";
import { OAuthCallbackFlow } from "@oh-my-pi/pi-ai/oauth/callback-server";
import {
  generateDpopKey,
  importDpopKey,
  parseDpopPrivateJwk,
  randomDpopJti,
  signDpopProof,
  type DpopKey,
  type DpopPrivateJwk,
} from "@oh-my-pi/pi-ai/oauth/dpop";
import { generatePKCE } from "@oh-my-pi/pi-ai/oauth/pkce";
import type { OAuthCredentials, OAuthLoginCallbacks, OAuthProviderInterface } from "@oh-my-pi/pi-ai/oauth/types";
import { isRecord } from "@oh-my-pi/pi-utils";

export const OPENCLAW_GOOGLE_AI_ULTRA_CLIENT = {
  clientId: "627614795142-8cahe9iqbo1i08bqtjap2dap8gtd1p2f.apps.googleusercontent.com",
  clientSecret: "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",
} as const;
export const OPENCLAW_VERSION = "2026.12.2";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const QUOTA_SCOPE = "https://www.googleapis.com/auth/generative-language.peruserquota";
const SIGN_IN_AGAIN = "Your Google AI Ultra plan sign-in is no longer valid. Run `/login` to sign in again.";
const PROVIDER_ID = "google-ai-ultra";

export function openClawUserAgent(): string {
  return `openclaw/${OPENCLAW_VERSION}`;
}

function accessExpiry(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new OAuthError("Google token response omitted a usable expires_in.", { kind: "validation", provider: PROVIDER_ID });
  }
  return Date.now() + value * 1000;
}

function stringField(body: Record<string, unknown>, name: string): string | undefined {
  const value = body[name];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function requirePlanScope(body: Record<string, unknown>): void {
  const scope = stringField(body, "scope");
  if (scope !== undefined && !scope.split(/\s+/).includes(QUOTA_SCOPE)) {
    throw new OAuthError("Google sign-in no longer grants Gemini access. Run `/login` and keep the Gemini permission enabled.", {
      kind: "token-refresh", provider: PROVIDER_ID, code: "invalid_scope", definitive: true,
    });
  }
}

interface TokenGrant {
  readonly form: Record<string, string>;
  readonly key: DpopKey;
  readonly nonce?: string;
  readonly fetchImpl: NonNullable<OAuthLoginCallbacks["fetch"]>;
}
interface TokenResult {
  readonly response: Response;
  readonly body: Record<string, unknown>;
  readonly nonce?: string;
  readonly serverTime: number;
}

async function postToken(grant: TokenGrant, correction: { nonce?: string; skewMs: number }, signal?: AbortSignal): Promise<TokenResult> {
  const refreshing = grant.form.grant_type === "refresh_token";
  const jti = refreshing
    ? randomDpopJti()
    : createHash("sha256").update(grant.form.code ?? "").digest("base64url");
  const nonce = refreshing ? correction.nonce : undefined;
  const proof = await signDpopProof(grant.key, {
    htm: "POST", htu: TOKEN_URL, jti,
    ...(nonce === undefined ? {} : { nonce }),
    ...(correction.skewMs === 0 ? {} : { iat: Math.floor((Date.now() + correction.skewMs) / 1000) }),
  });
  const timeout = AbortSignal.timeout(30_000);
  const bounded = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const response = await grant.fetchImpl(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", DPoP: proof },
    body: new URLSearchParams(grant.form), signal: bounded, redirect: "error",
  });
  let body: Record<string, unknown> = {};
  try {
    const payload: unknown = await response.json();
    if (isRecord(payload)) body = payload;
  } catch (cause) {
    if (!(cause instanceof SyntaxError)) throw cause;
  }
  bounded.throwIfAborted();
  const responseNonce = response.headers.get("DPoP-Nonce")?.trim();
  return {
    response, body,
    ...(responseNonce ? { nonce: responseNonce } : {}),
    serverTime: Date.parse(response.headers.get("Date") ?? ""),
  };
}

function tokenCredentials(body: Record<string, unknown>, credential?: OAuthCredentials): OAuthCredentials & { idToken?: string } {
  const access = stringField(body, "access_token");
  if (!access) throw new OAuthError("Google token response omitted access_token.", { kind: "validation", provider: PROVIDER_ID });
  const refresh = stringField(body, "refresh_token") ?? credential?.refresh;
  if (!refresh) throw new OAuthError("Google did not return a refresh token.", { kind: "token-exchange", provider: PROVIDER_ID });
  requirePlanScope(body);
  return {
    ...credential, access, refresh, expires: accessExpiry(body.expires_in),
    ...(stringField(body, "scope") ? { scope: stringField(body, "scope") } : {}),
    ...(typeof body.refresh_token_expires_in === "number" ? { refreshExpires: Date.now() + body.refresh_token_expires_in * 1000 } : {}),
    ...(stringField(body, "id_token") ? { idToken: stringField(body, "id_token") } : {}),
  };
}

async function requestToken(grant: TokenGrant, previous: OAuthCredentials | undefined, signal?: AbortSignal): Promise<OAuthCredentials & { idToken?: string }> {
  const refreshing = grant.form.grant_type === "refresh_token";
  let correction = { nonce: grant.nonce, skewMs: 0 };
  let result = await postToken(grant, correction, signal);
  if (refreshing && result.response.status === 400) {
    const retryNonce = result.nonce;
    if (result.body.error === "use_dpop_nonce" && retryNonce) {
      correction = { ...correction, nonce: retryNonce };
      result = await postToken(grant, correction, signal);
    } else if (result.body.error === "invalid_dpop_proof" && Number.isFinite(result.serverTime)) {
      correction = { ...correction, skewMs: result.serverTime - Date.now() };
      result = await postToken(grant, correction, signal);
    }
  }
  if (!result.response.ok || Object.keys(result.body).length === 0) {
    const code = stringField(result.body, "error");
    throw new OAuthError(`Google token request failed (HTTP ${result.response.status}). Run \`/login\` if the grant was rejected.`, {
      kind: refreshing ? "token-refresh" : "token-exchange", provider: PROVIDER_ID,
      status: result.response.status, ...(code ? { code } : {}),
      definitive: code === "invalid_grant" || code === "unauthorized_client" || code === "invalid_scope",
    });
  }
  return {
    ...tokenCredentials(result.body, previous),
    ...(result.nonce ? { dpopNonce: result.nonce } : correction.nonce ? { dpopNonce: correction.nonce } : {}),
  };
}

function identity(idToken: string | undefined, nonce: string): { accountId: string; email?: string } {
  let claims: unknown;
  try { claims = JSON.parse(Buffer.from(idToken?.split(".")[1] ?? "", "base64url").toString("utf8")); } catch { claims = undefined; }
  if (!isRecord(claims)) throw new OAuthError("Google returned an invalid ID token.", { kind: "validation", provider: PROVIDER_ID });
  const accountId = stringField(claims, "sub");
  if (!accountId || !["https://accounts.google.com", "accounts.google.com"].includes(String(claims.iss)) ||
      claims.aud !== OPENCLAW_GOOGLE_AI_ULTRA_CLIENT.clientId || claims.nonce !== nonce ||
      typeof claims.exp !== "number" || claims.exp * 1000 < Date.now() - 60_000) {
    throw new OAuthError("Google returned an ID token that does not match this sign-in.", { kind: "validation", provider: PROVIDER_ID });
  }
  return { accountId, ...(stringField(claims, "email") ? { email: stringField(claims, "email") } : {}) };
}

class OpenClawOAuthFlow extends OAuthCallbackFlow {
  constructor(
    ctrl: OAuthLoginCallbacks,
    private readonly pkce: { verifier: string; challenge: string },
    private readonly dpop: { key: DpopKey; privateJwk: DpopPrivateJwk },
    private readonly nonce: string,
  ) {
    super(ctrl, { preferredPort: 8787, callbackHostname: "127.0.0.1", callbackPath: "/oauth2callback", timeoutMs: 600_000 });
  }

  async generateAuthUrl(state: string, redirectUri: string): Promise<{ url: string; instructions: string }> {
    const url = new URL(AUTH_URL);
    url.search = new URLSearchParams({
      client_id: OPENCLAW_GOOGLE_AI_ULTRA_CLIENT.clientId, redirect_uri: redirectUri, response_type: "code",
      scope: `openid email profile ${QUOTA_SCOPE}`, code_challenge: this.pkce.challenge,
      code_challenge_method: "S256", state, nonce: this.nonce,
    }).toString();
    return { url: url.toString(), instructions: "Keep the Gemini permission enabled. If the loopback page cannot load, paste its full address here." };
  }

  async exchangeToken(code: string, _state: string, redirectUri: string): Promise<OAuthCredentials> {
    const token = await requestToken({
      form: {
        grant_type: "authorization_code", code, code_verifier: this.pkce.verifier, redirect_uri: redirectUri,
        client_id: OPENCLAW_GOOGLE_AI_ULTRA_CLIENT.clientId, client_secret: OPENCLAW_GOOGLE_AI_ULTRA_CLIENT.clientSecret,
      },
      key: this.dpop.key, fetchImpl: this.ctrl.fetch ?? globalThis.fetch,
    }, undefined, this.ctrl.signal);
    if (!token.scope?.split(/\s+/).includes(QUOTA_SCOPE)) {
      throw new OAuthError("Google sign-in finished without the Gemini permission.", { kind: "device-auth", provider: PROVIDER_ID, code: "invalid_scope" });
    }
    const { idToken: jwt, ...credential } = token;
    return { ...credential, ...identity(jwt, this.nonce), dpopKey: this.dpop.privateJwk };
  }
}

export async function refreshOpenClawCredential(credential: OAuthCredentials, signal?: AbortSignal): Promise<OAuthCredentials> {
  const stored = parseDpopPrivateJwk(credential.dpopKey);
  if (!stored) throw new OAuthError(SIGN_IN_AGAIN, { kind: "token-refresh", provider: PROVIDER_ID, code: "invalid_grant", definitive: true });
  const key = await importDpopKey(stored);
  const grant: TokenGrant = {
    form: {
      grant_type: "refresh_token", refresh_token: credential.refresh,
      client_id: OPENCLAW_GOOGLE_AI_ULTRA_CLIENT.clientId, client_secret: OPENCLAW_GOOGLE_AI_ULTRA_CLIENT.clientSecret,
    },
    key, ...(credential.dpopNonce ? { nonce: credential.dpopNonce } : {}), fetchImpl: globalThis.fetch,
  };
  const { idToken: _ignored, ...next } = await requestToken(grant, credential, signal);
  return { ...credential, ...next, dpopKey: stored };
}

export const openClawGoogleOAuthProvider: OAuthProviderInterface = {
  id: PROVIDER_ID,
  name: "Google AI Ultra (OpenClaw)",
  sourceId: "omp-superkit",
  login: async callbacks => {
    const [pkce, dpop] = await Promise.all([generatePKCE(), generateDpopKey()]);
    const nonce = randomDpopJti();
    return new OpenClawOAuthFlow(callbacks, pkce, dpop, nonce).login();
  },
  refreshToken: refreshOpenClawCredential,
};
