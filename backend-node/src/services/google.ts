import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { config } from "../config/env";

/**
 * Google's side of administrator sign-in (GoogleIdentityVerifier): OAuth 2.0 authorization code flow with PKCE and
 * OpenID Connect. The browser never sees the client secret or the tokens. The ID token is accepted only after checking
 * its RS256 signature against Google's published keys, issuer, audience, authorized party, expiry (60 s leeway),
 * subject and nonce. The email is used only when Google marks it verified.
 */

export type GoogleIdentity = { subject: string; email: string | null; emailVerified: boolean; name: string | null };
export class GoogleSignInError extends Error {}

export const googleConfigured = () => config().google.clientId !== "" && config().google.clientSecret !== "";

export function authorizationUrl(state: string, nonce: string, codeChallenge: string): string {
  const g = config().google;
  const u = new URL(g.authorizationUri);
  const p = { client_id: g.clientId, redirect_uri: g.redirectUri, response_type: "code", scope: "openid email profile", state, nonce,
    code_challenge: codeChallenge, code_challenge_method: "S256", prompt: "select_account" };
  for (const [k, v] of Object.entries(p)) u.searchParams.set(k, v);
  return u.toString();
}

const KEY = Symbol.for("tps.backend.google.jwks");
type G = typeof globalThis & { [KEY]?: { uri: string; set: JWTVerifyGetKey } };

function jwks(): JWTVerifyGetKey {
  const g = globalThis as G;
  const uri = config().google.jwksUri;
  if (!g[KEY] || g[KEY]!.uri !== uri) g[KEY] = { uri, set: createRemoteJWKSet(new URL(uri), { timeoutDuration: 10_000, cacheMaxAge: 6 * 3_600_000 }) };
  return g[KEY]!.set;
}

/** Exchanges the one-time code for tokens and returns the verified identity, or throws GoogleSignInError. */
export async function exchange(code: string, codeVerifier: string, expectedNonce: string | null): Promise<GoogleIdentity> {
  const g = config().google;
  const form = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: g.redirectUri, client_id: g.clientId,
    client_secret: g.clientSecret, code_verifier: codeVerifier });
  let tokens: Record<string, unknown>;
  try {
    const r = await fetch(g.tokenUri, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: form, signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    tokens = (await r.json()) as Record<string, unknown>;
  } catch (e) {
    throw new GoogleSignInError(`token exchange failed: ${(e as Error).name}`);
  }
  const idToken = tokens?.id_token;
  if (typeof idToken !== "string" || idToken.trim() === "") throw new GoogleSignInError("no ID token in the token response");
  let claims: Record<string, unknown>;
  try {
    const { payload } = await jwtVerify(idToken, jwks(), { issuer: g.issuers, audience: g.clientId, clockTolerance: 60, algorithms: ["RS256"] });
    claims = payload as Record<string, unknown>;
  } catch (e) {
    throw new GoogleSignInError(`ID token rejected: ${(e as Error).message}`);
  }
  if (claims.azp !== undefined && claims.azp !== null && claims.azp !== g.clientId) throw new GoogleSignInError("ID token authorized party (azp) is not valid");
  if (typeof claims.sub !== "string" || claims.sub.trim() === "") throw new GoogleSignInError("ID token subject (sub) is not valid");
  if (expectedNonce === null || claims.nonce !== expectedNonce) throw new GoogleSignInError("ID token nonce does not match");
  const verified = claims.email_verified;
  return {
    subject: claims.sub, email: typeof claims.email === "string" ? claims.email : null,
    emailVerified: verified === true || String(verified) === "true", name: typeof claims.name === "string" ? claims.name : null,
  };
}
