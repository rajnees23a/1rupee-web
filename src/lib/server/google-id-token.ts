/**
 * SERVER ONLY. Verifies a Google Sign-In ID token (JWT) ourselves — no Supabase Auth,
 * no extra npm package. Uses Web Crypto, so it runs in Node (dev) and Cloudflare Workers (prod).
 *
 * Checks: RS256 signature against Google's current public keys, issuer, audience
 * (our Client ID), expiry, and that Google has verified the email.
 */

const GOOGLE_CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"]);

type GoogleJwk = { kid: string; kty: string; n: string; e: string; alg?: string };

export type GoogleProfile = {
  sub: string;
  email: string;
  name: string;
  givenName: string;
  picture: string | null;
};

let keyCache: { keys: GoogleJwk[]; expiresAt: number } | null = null;

async function googleKeys(forceRefresh = false): Promise<GoogleJwk[]> {
  if (!forceRefresh && keyCache && keyCache.expiresAt > Date.now()) return keyCache.keys;
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) throw new Error(`Could not fetch Google keys (${res.status})`);
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get("cache-control") ?? "")?.[1] ?? 3600);
  const body = (await res.json()) as { keys: GoogleJwk[] };
  keyCache = { keys: body.keys, expiresAt: Date.now() + maxAge * 1000 };
  return body.keys;
}

function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function decodeJson<T>(segment: string): T {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(segment))) as T;
}

export class AuthError extends Error {}

export async function verifyGoogleIdToken(token: string, clientId: string): Promise<GoogleProfile> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new AuthError("Malformed token");
  const [headerSeg, payloadSeg, sigSeg] = parts as [string, string, string];

  const header = decodeJson<{ alg?: string; kid?: string }>(headerSeg);
  if (header.alg !== "RS256" || !header.kid) throw new AuthError("Unexpected token header");

  let jwk = (await googleKeys()).find((k) => k.kid === header.kid);
  if (!jwk) jwk = (await googleKeys(true)).find((k) => k.kid === header.kid); // keys rotated
  if (!jwk) throw new AuthError("Unknown signing key");

  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    b64urlToBytes(sigSeg),
    new TextEncoder().encode(`${headerSeg}.${payloadSeg}`),
  );
  if (!valid) throw new AuthError("Bad signature");

  const p = decodeJson<Record<string, unknown>>(payloadSeg);
  const now = Math.floor(Date.now() / 1000);
  if (!ISSUERS.has(String(p["iss"]))) throw new AuthError("Wrong issuer");
  if (p["aud"] !== clientId) throw new AuthError("Wrong audience");
  if (typeof p["exp"] !== "number" || p["exp"] < now - 60) throw new AuthError("Token expired");
  if (typeof p["iat"] === "number" && p["iat"] > now + 300) throw new AuthError("Token from the future");
  if (typeof p["sub"] !== "string" || !p["sub"]) throw new AuthError("No subject");
  if (typeof p["email"] !== "string" || p["email_verified"] !== true) {
    throw new AuthError("Google email not verified");
  }

  const name = typeof p["name"] === "string" && p["name"] ? p["name"] : String(p["email"]).split("@")[0]!;
  const givenName =
    typeof p["given_name"] === "string" && p["given_name"] ? p["given_name"] : name.split(" ")[0]!;
  return {
    sub: p["sub"],
    email: p["email"],
    name,
    givenName,
    picture: typeof p["picture"] === "string" ? p["picture"] : null,
  };
}
