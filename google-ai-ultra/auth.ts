/**
 * Google AI Ultra sign-in: fx's Google OAuth flow
 * (`vercel-labs/fx`, `src/core/auth/google_oauth.zig`), hosted by OMP's
 * `/login` and credential DB.
 *
 * This uses fx's own Google Desktop OAuth client: the id from
 * `google_oauth.zig` and the secret fx embeds into its published dev build
 * (`build.zig` reads `FX_GOOGLE_OAUTH_CLIENT_SECRET`; release binaries built
 * without it cannot sign in). The flow follows fx: loopback + PKCE,
 * DPoP-bound code exchange and refreshes, strict token/ID-token checks, and a
 * consent retry when Google withholds the Gemini quota scope.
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

/** fx's Google Desktop OAuth client (`google_oauth.zig`); its grant stays in OMP's DB. */
export const GOOGLE_AI_ULTRA_CLIENT = {
  clientId: "4117256784-doof8aerdr54fofhim6jcsajalvrp9gf.apps.googleusercontent.com",
  clientSecret: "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",
} as const;
/** fx's endpoints, scope and loopback callback (`google_oauth.zig`). */
const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REQUIRED_SCOPE = "https://www.googleapis.com/auth/generative-language.peruserquota";
const BROWSER_SCOPE = `openid email profile ${REQUIRED_SCOPE}`;
const REDIRECT_PATH = "/oauth2callback";
const BROWSER_LOGIN_TIMEOUT_MS = 10 * 60_000;
const ACCEPTED_ISSUERS: readonly string[] = ["https://accounts.google.com", "accounts.google.com"];
const ID_TOKEN_CLOCK_SKEW_MS = 60_000;
/** fx's `default_access_token_ttl_s` for a refresh response that omits `expires_in`. */
const DEFAULT_ACCESS_TOKEN_TTL_S = 3599;
const SIGN_IN_AGAIN = "Your Google AI Ultra plan sign-in is no longer valid. Run `/login` to sign in again.";
const PROVIDER_ID = "google-ai-ultra";

function invalidResponse(message: string): OAuthError {
  return new OAuthError(message, { kind: "validation", provider: PROVIDER_ID });
}

/** fx's `GoogleScopeMissing`: the grant did not include the Gemini quota scope. */
class GooglePlanScopeMissing extends OAuthError {
  constructor() {
    super("Google sign-in did not grant the Gemini permission for Google AI Ultra.", {
      kind: "device-auth",
      provider: PROVIDER_ID,
      code: "invalid_scope",
    });
  }
}

function stringField(body: Record<string, unknown>, name: string): string | undefined {
  const value = body[name];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/**
 * fx's `optionalPositiveInt`: absent stays undefined, but a present non-integer
 * or non-positive value is a malformed token response.
 */
function positiveIntField(body: Record<string, unknown>, name: string): number | undefined {
  const value = body[name];
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw invalidResponse(`Google token response had an invalid ${name}.`);
  }
  return value;
}

/** fx requires `token_type: "Bearer"` at code exchange and checks it when a refresh reports one. */
function requireBearerTokenType(body: Record<string, unknown>, required: boolean): void {
  const value = body.token_type;
  if (value === undefined) {
    if (required) throw invalidResponse("Google token response omitted token_type.");
    return;
  }
  if (typeof value !== "string" || value.toLowerCase() !== "bearer") {
    throw invalidResponse("Google token response was not a Bearer token.");
  }
}

function accessExpiry(body: Record<string, unknown>, exchange: boolean): number {
  const expiresIn = positiveIntField(body, "expires_in");
  if (expiresIn !== undefined) return Date.now() + expiresIn * 1000;
  if (exchange) throw invalidResponse("Google token response omitted a usable expires_in.");
  return Date.now() + DEFAULT_ACCESS_TOKEN_TTL_S * 1000;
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
  // Google rejects a random jti on code exchange, so it hashes the code (fx's `codeExchangeJtiAlloc`).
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

function tokenCredentials(
  body: Record<string, unknown>,
  previous: OAuthCredentials | undefined,
  exchange: boolean,
): OAuthCredentials & { idToken?: string } {
  requireBearerTokenType(body, exchange);
  const access = stringField(body, "access_token");
  if (!access) throw invalidResponse("Google token response omitted access_token.");

  // Only the code exchange must carry the Gemini quota scope; fx keeps the
  // login's granted scopes across refreshes instead of re-reading `scope`.
  // The scope is checked before the refresh token so a response lacking both
  // still reaches fx's consent retry.
  const scope = exchange ? stringField(body, "scope") : undefined;
  if (exchange && (!scope || !scope.split(/\s+/).includes(REQUIRED_SCOPE))) throw new GooglePlanScopeMissing();

  let refresh = previous?.refresh;
  if (exchange) {
    refresh = stringField(body, "refresh_token");
  } else if (body.refresh_token !== undefined) {
    refresh = stringField(body, "refresh_token");
    if (!refresh) throw invalidResponse("Google refresh response had an invalid refresh_token.");
  }
  if (!refresh) {
    throw new OAuthError("Google did not return a refresh token.", { kind: "token-exchange", provider: PROVIDER_ID });
  }

  // OMP can only shorten a stored refreshExpires, so a default estimate would
  // outlive a later server TTL and falsely read as revoked. Use only the end
  // this response states, and cap the access token at it.
  const refreshTtl = positiveIntField(body, "refresh_token_expires_in");
  const grantExpires = refreshTtl === undefined ? undefined : Date.now() + refreshTtl * 1000;
  const accessExpires = accessExpiry(body, exchange);
  return {
    ...previous,
    access,
    refresh,
    expires: grantExpires !== undefined && grantExpires > Date.now()
      ? Math.min(accessExpires, grantExpires)
      : accessExpires,
    ...(scope ? { scope } : {}),
    ...(grantExpires === undefined ? {} : { refreshExpires: grantExpires }),
    ...(stringField(body, "id_token") ? { idToken: stringField(body, "id_token") } : {}),
  };
}

async function requestToken(grant: TokenGrant, previous: OAuthCredentials | undefined, signal?: AbortSignal): Promise<OAuthCredentials & { idToken?: string }> {
  const refreshing = grant.form.grant_type === "refresh_token";
  let correction = { nonce: grant.nonce, skewMs: 0 };
  let result = await postToken(grant, correction, signal);
  // fx allows one nonce challenge and one clock correction per refresh.
  let nonceRetries = 0;
  let clockRetries = 0;
  while (refreshing && result.response.status === 400) {
    if (result.body.error === "use_dpop_nonce" && result.nonce && nonceRetries === 0) {
      nonceRetries += 1;
      correction = { ...correction, nonce: result.nonce };
    } else if (result.body.error === "invalid_dpop_proof" && Number.isFinite(result.serverTime) && clockRetries === 0) {
      clockRetries += 1;
      correction = { ...correction, skewMs: result.serverTime - Date.now() };
    } else {
      break;
    }
    result = await postToken(grant, correction, signal);
  }
  if (!result.response.ok || Object.keys(result.body).length === 0) {
    const code = stringField(result.body, "error");
    throw new OAuthError(`Google token request failed (HTTP ${result.response.status}). Run \`/login\` if the grant was rejected.`, {
      kind: refreshing ? "token-refresh" : "token-exchange", provider: PROVIDER_ID,
      status: result.response.status, ...(code ? { code } : {}),
      // fx clears a saved login only on a 400 grant or client revocation.
      definitive: result.response.status === 400 && (code === "invalid_grant" || code === "unauthorized_client"),
    });
  }
  return {
    ...tokenCredentials(result.body, previous, !refreshing),
    ...(result.nonce ? { dpopNonce: result.nonce } : correction.nonce ? { dpopNonce: correction.nonce } : {}),
  };
}

function identity(idToken: string | undefined, nonce: string): { accountId: string; email: string } {
  let claims: unknown;
  try { claims = JSON.parse(Buffer.from(idToken?.split(".")[1] ?? "", "base64url").toString("utf8")); } catch { claims = undefined; }
  if (!isRecord(claims)) throw invalidResponse("Google returned an invalid ID token.");
  const accountId = stringField(claims, "sub");
  const email = stringField(claims, "email");
  if (!accountId || !email || typeof claims.iss !== "string" ||
      !ACCEPTED_ISSUERS.includes(claims.iss) ||
      claims.aud !== GOOGLE_AI_ULTRA_CLIENT.clientId || claims.nonce !== nonce ||
      typeof claims.exp !== "number" || claims.exp * 1000 + ID_TOKEN_CLOCK_SKEW_MS <= Date.now()) {
    throw invalidResponse("Google returned an ID token that does not match this sign-in.");
  }
  return { accountId, email };
}

class FxGoogleOAuthFlow extends OAuthCallbackFlow {
  constructor(
    ctrl: OAuthLoginCallbacks,
    private readonly pkce: { verifier: string; challenge: string },
    private readonly dpop: { key: DpopKey; privateJwk: DpopPrivateJwk },
    private readonly nonce: string,
    private readonly forceConsent: boolean,
  ) {
    // fx binds an ephemeral loopback port and waits up to ten minutes.
    super(ctrl, { preferredPort: 0, callbackHostname: "127.0.0.1", callbackPath: REDIRECT_PATH, timeoutMs: BROWSER_LOGIN_TIMEOUT_MS });
  }

  async generateAuthUrl(state: string, redirectUri: string): Promise<{ url: string; instructions: string }> {
    const params = new URLSearchParams({
      client_id: GOOGLE_AI_ULTRA_CLIENT.clientId, redirect_uri: redirectUri, response_type: "code",
      scope: BROWSER_SCOPE, code_challenge: this.pkce.challenge,
      code_challenge_method: "S256", state, nonce: this.nonce,
    });
    // fx asks for consent again only on the user-approved retry.
    if (this.forceConsent) params.set("prompt", "consent");
    return {
      url: `${AUTHORIZE_URL}?${params.toString()}`,
      instructions: "Keep the Gemini permission enabled.",
    };
  }

  async exchangeToken(code: string, _state: string, redirectUri: string): Promise<OAuthCredentials> {
    const token = await requestToken({
      form: {
        grant_type: "authorization_code", code, code_verifier: this.pkce.verifier, redirect_uri: redirectUri,
        client_id: GOOGLE_AI_ULTRA_CLIENT.clientId, client_secret: GOOGLE_AI_ULTRA_CLIENT.clientSecret,
      },
      key: this.dpop.key, fetchImpl: this.ctrl.fetch ?? globalThis.fetch,
    }, undefined, this.ctrl.signal);
    const { idToken: jwt, ...credential } = token;
    return { ...credential, ...identity(jwt, this.nonce), dpopKey: this.dpop.privateJwk };
  }
}

export async function refreshFxCredential(credential: OAuthCredentials, signal?: AbortSignal): Promise<OAuthCredentials> {
  const stored = parseDpopPrivateJwk(credential.dpopKey);
  if (!stored) throw new OAuthError(SIGN_IN_AGAIN, { kind: "token-refresh", provider: PROVIDER_ID, code: "invalid_grant", definitive: true });
  const key = await importDpopKey(stored);
  const grant: TokenGrant = {
    form: {
      grant_type: "refresh_token", refresh_token: credential.refresh,
      client_id: GOOGLE_AI_ULTRA_CLIENT.clientId, client_secret: GOOGLE_AI_ULTRA_CLIENT.clientSecret,
    },
    key, ...(credential.dpopNonce ? { nonce: credential.dpopNonce } : {}), fetchImpl: globalThis.fetch,
  };
  const { idToken: _ignored, ...next } = await requestToken(grant, credential, signal);
  return { ...credential, ...next, dpopKey: stored };
}

export const fxGoogleOAuthProvider: OAuthProviderInterface = {
  id: PROVIDER_ID,
  name: "Google AI Ultra (fx)",
  sourceId: "omp-superkit",
  login: async callbacks => {
    const start = async (forceConsent: boolean) => {
      const [pkce, dpop] = await Promise.all([generatePKCE(), generateDpopKey()]);
      const nonce = randomDpopJti();
      return new FxGoogleOAuthFlow(callbacks, pkce, dpop, nonce, forceConsent).login();
    };
    try {
      return await start(false);
    } catch (error) {
      if (!(error instanceof GooglePlanScopeMissing)) throw error;
      // fx asks before a second consent screen; anything but yes keeps the failure.
      const answer = await callbacks.onPrompt({
        message: "Google did not grant the Gemini permission for Google AI Ultra. Retry sign-in and ask for the permission again?",
        placeholder: "yes",
      });
      if (!["y", "yes"].includes(answer.trim().toLowerCase())) throw error;
      return start(true);
    }
  },
  refreshToken: refreshFxCredential,
};
