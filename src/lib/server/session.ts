/**
 * SERVER ONLY. Our own login session: a small signed cookie (HMAC-SHA256).
 * No database lookup is needed to know who is logged in — fast and free at any scale.
 *
 * Signing key: SESSION_SECRET if set, otherwise derived from the Supabase secret key,
 * so only ONE secret has to be pasted into .env.local.
 */
import { env } from "./env";
import { secretKey } from "./supabase-admin";

export const SESSION_COOKIE = "1r_session";
export const SESSION_DAYS = 30;

const enc = new TextEncoder();

function toB64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "="));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let keyPromise: Promise<CryptoKey> | null = null;
function signingKey(): Promise<CryptoKey> {
  keyPromise ??= (async () => {
    const material = env("SESSION_SECRET") || `1r-session-v1:${secretKey()}`;
    const raw = await crypto.subtle.digest("SHA-256", enc.encode(material));
    return crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  })();
  return keyPromise;
}

type Payload = { uid: string; exp: number };

export async function createSession(userId: string): Promise<string> {
  const payload: Payload = { uid: userId, exp: Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400 };
  const body = toB64url(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await signingKey(), enc.encode(body)));
  return `${body}.${toB64url(sig)}`;
}

/** Returns the user id, or null if the cookie is missing, tampered with or expired. */
export async function readSession(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await signingKey(), fromB64url(sig), enc.encode(body));
    if (!ok) return null;
    const p = JSON.parse(new TextDecoder().decode(fromB64url(body))) as Payload;
    if (typeof p.uid !== "string" || typeof p.exp !== "number") return null;
    if (p.exp < Math.floor(Date.now() / 1000)) return null;
    return p.uid;
  } catch {
    return null;
  }
}
