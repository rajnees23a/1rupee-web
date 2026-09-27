/**
 * SERVER ONLY. Talks to our Supabase database with the secret key.
 * The key comes from `.env.local` (dev) or Cloudflare secrets (prod) — never the browser.
 *
 *   SUPABASE_SECRET_KEY=sb_secret_...      (new-style key)
 *   or SUPABASE_SERVICE_ROLE_KEY=eyJ...    (legacy key — also works)
 */
import { SUPABASE_URL } from "@/lib/google-config";
import { env } from "./env";

export class ConfigError extends Error {}

export function secretKey(): string {
  const key = env("SUPABASE_SECRET_KEY") || env("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!key) throw new ConfigError("SUPABASE_SECRET_KEY missing in .env.local");
  return key;
}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  const key = secretKey();
  const h: Record<string, string> = { apikey: key, "Content-Type": "application/json", ...extra };
  // Legacy JWT keys also go in Authorization; new sb_secret_ keys go in apikey only.
  if (!key.startsWith("sb_")) h["Authorization"] = `Bearer ${key}`;
  return h;
}

export async function rest<T>(path: string, init: RequestInit & { prefer?: string } = {}): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: headers(init.prefer ? { Prefer: init.prefer } : {}),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : null) as T;
}

/** Exact row count for a PostgREST filter, e.g. countRows("dots?note_status=eq.pending"). */
export async function countRows(pathWithFilter: string): Promise<number> {
  const sep = pathWithFilter.includes("?") ? "&" : "?";
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathWithFilter}${sep}select=*&limit=1`, {
    headers: headers({ Prefer: "count=exact" }),
  });
  if (!res.ok) throw new Error(`Supabase count ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const total = /\/(\d+)$/.exec(res.headers.get("content-range") ?? "")?.[1];
  return total ? Number(total) : 0;
}

export type DbUser = {
  id: string;
  display_name: string;
  email: string;
  avatar_url: string | null;
  is_banned: boolean;
  /** their own uploaded photo, used instead of the Google one */
  custom_avatar_url: string | null;
  /** they deleted their photo — show a letter everywhere */
  photo_removed: boolean;
  /** keep the photo, but not on the public dot card */
  hide_photo: boolean;
  /** hide their note on the public dot card */
  hide_note: boolean;
  is_admin: boolean;
};

const USER_COLS =
  "id,display_name,email,avatar_url,is_banned,custom_avatar_url,photo_removed,hide_photo,hide_note,is_admin";

/** The photo this person has chosen to show (null = show their initial). */
export function photoOf(u: Pick<DbUser, "avatar_url" | "custom_avatar_url" | "photo_removed">): string | null {
  if (u.photo_removed) return null;
  return u.custom_avatar_url || u.avatar_url || null;
}

/** Create the user on first login, refresh name/photo on later logins. Returns the row. */
export async function upsertGoogleUser(p: {
  sub: string;
  email: string;
  name: string;
  givenName: string;
  picture: string | null;
}): Promise<DbUser> {
  const rows = await rest<DbUser[]>(`users?on_conflict=google_sub&select=${USER_COLS}`, {
    method: "POST",
    prefer: "resolution=merge-duplicates,return=representation",
    body: JSON.stringify({
      google_sub: p.sub,
      email: p.email,
      full_name: p.name.slice(0, 120),
      display_name: p.givenName.trim().slice(0, 40) || "Friend",
      avatar_url: p.picture,
    }),
  });
  const row = rows[0];
  if (!row) throw new Error("User upsert returned nothing");
  return row;
}

export async function getUserById(id: string): Promise<DbUser | null> {
  const rows = await rest<DbUser[]>(
    `users?id=eq.${encodeURIComponent(id)}&select=${USER_COLS}&limit=1`,
  );
  return rows[0] ?? null;
}

// ── Orders & dots ─────────────────────────────────────────────────────────────

export type DbOrder = {
  id: string;
  user_id: string;
  razorpay_order_id: string | null;
  status: "created" | "paid" | "failed" | "expired";
};

export type DbDot = {
  id: number;
  display_name: string;
  city: string;
  state: string;
  lon: number;
  lat: number;
  note: string | null;
  created_at: string;
};

const DOT_COLUMNS = "id,display_name,city,state,lon,lat,note,created_at";

/** How many orders this user started in the last `minutes` (simple abuse brake). */
export async function recentOrderCount(userId: string, minutes: number): Promise<number> {
  const since = new Date(Date.now() - minutes * 60_000).toISOString();
  const rows = await rest<{ id: string }[]>(
    `orders?user_id=eq.${encodeURIComponent(userId)}&created_at=gte.${encodeURIComponent(since)}&select=id&limit=50`,
  );
  return rows.length;
}

export async function insertOrder(o: {
  user_id: string;
  city: string;
  state: string;
  lon: number;
  lat: number;
  note: string | null;
  referred_by: number | null;
  /** 0 for a free dot; 100 when the ₹1 flow is switched back on. */
  amount_paise?: number;
}): Promise<DbOrder> {
  const rows = await rest<DbOrder[]>("orders?select=id,user_id,razorpay_order_id,status", {
    method: "POST",
    prefer: "return=representation",
    body: JSON.stringify(o),
  });
  const row = rows[0];
  if (!row) throw new Error("Order insert returned nothing");
  return row;
}

export async function setOrderRazorpayId(orderId: string, razorpayOrderId: string): Promise<void> {
  await rest(`orders?id=eq.${encodeURIComponent(orderId)}`, {
    method: "PATCH",
    body: JSON.stringify({ razorpay_order_id: razorpayOrderId }),
  });
}

export async function markOrderFailed(orderId: string): Promise<void> {
  await rest(`orders?id=eq.${encodeURIComponent(orderId)}&status=eq.created`, {
    method: "PATCH",
    body: JSON.stringify({ status: "failed" }),
  });
}

export async function getOrderByRazorpayId(razorpayOrderId: string): Promise<DbOrder | null> {
  const rows = await rest<DbOrder[]>(
    `orders?razorpay_order_id=eq.${encodeURIComponent(razorpayOrderId)}&select=id,user_id,razorpay_order_id,status&limit=1`,
  );
  return rows[0] ?? null;
}

/** The ONLY way a dot is born — idempotent database function (see migration 0001). */
export async function createDotForPayment(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  amountPaise: number,
): Promise<number> {
  const id = await rest<number>("rpc/create_dot_for_payment", {
    method: "POST",
    body: JSON.stringify({
      p_razorpay_order_id: razorpayOrderId,
      p_razorpay_payment_id: razorpayPaymentId,
      p_amount_paise: amountPaise,
    }),
  });
  return Number(id);
}

/**
 * The free twin of createDotForPayment, for while the ₹1 flow is switched off.
 * Idempotent: the same order always yields the same Dot number.
 */
export async function createFreeDot(orderId: string): Promise<number> {
  const id = await rest<number>("rpc/create_free_dot", {
    method: "POST",
    body: JSON.stringify({ p_order_id: orderId }),
  });
  return Number(id);
}

export async function getDot(id: number): Promise<DbDot | null> {
  const rows = await rest<DbDot[]>(`dots?id=eq.${id}&select=${DOT_COLUMNS}&limit=1`);
  const d = rows[0];
  return d ? { ...d, lon: Number(d.lon), lat: Number(d.lat) } : null;
}

/** The user's most recent visible dot (for "View my dot" after login on another device). */
export async function getLatestDotForUser(userId: string): Promise<DbDot | null> {
  const rows = await rest<DbDot[]>(
    `dots?user_id=eq.${encodeURIComponent(userId)}&is_hidden=eq.false&select=${DOT_COLUMNS}&order=id.desc&limit=1`,
  );
  const d = rows[0];
  return d ? { ...d, lon: Number(d.lon), lat: Number(d.lat) } : null;
}

// ── Public feed (map, counter, leaderboard, ticker) ─────────────────────────────────────────

export type FeedDotRow = {
  id: number;
  display_name: string;
  city: string;
  state: string;
  lon: number | string;
  lat: number | string;
  note: string | null;
  note_status: "pending" | "approved" | "rejected";
  created_at: string;
  /** the owner's display choices (embedded from users) */
  u: Pick<DbUser, "avatar_url" | "custom_avatar_url" | "photo_removed" | "hide_photo" | "hide_note"> | null;
};

export async function latestPublicDots(limit: number): Promise<FeedDotRow[]> {
  return rest<FeedDotRow[]>(
    `dots?is_hidden=eq.false&select=id,display_name,city,state,lon,lat,note,note_status,created_at,` +
      `u:users(avatar_url,custom_avatar_url,photo_removed,hide_photo,hide_note)&order=id.desc&limit=${limit}`,
  );
}

// ── Profile: settings, photo, note ──────────────────────────────────────────────────────

export async function updateUser(
  id: string,
  patch: Partial<Pick<DbUser, "custom_avatar_url" | "photo_removed" | "hide_photo" | "hide_note">>,
): Promise<void> {
  await rest(`users?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    prefer: "return=minimal",
    body: JSON.stringify(patch),
  });
}

/** Edit the note on this user's own dot. Goes back into the moderation queue. */
export async function updateMyNote(userId: string, dotId: number, note: string | null): Promise<boolean> {
  const rows = await rest<{ id: number }[]>(
    `dots?id=eq.${dotId}&user_id=eq.${encodeURIComponent(userId)}&select=id`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: JSON.stringify({ note, note_status: "pending" }),
    },
  );
  return rows.length > 0;
}

/** Upload a profile photo to the public "avatars" bucket; returns its public URL. */
export async function uploadAvatar(userId: string, bytes: Uint8Array, contentType: string): Promise<string> {
  const ext = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
  // a new name each time, so browsers and the CDN never show the old picture
  const path = `${userId}/${Date.now()}.${ext}`;
  const key = secretKey();
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/avatars/${path}`, {
    method: "POST",
    headers: {
      apikey: key,
      ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }),
      "Content-Type": contentType,
      "x-upsert": "true",
      "cache-control": "31536000",
    },
    body: bytes as unknown as BodyInit,
  });
  if (!res.ok) throw new Error(`Storage ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return `${SUPABASE_URL}/storage/v1/object/public/avatars/${path}`;
}

export async function allStateCounts(): Promise<{ state: string; dots: number }[]> {
  return rest<{ state: string; dots: number }[]>("state_counts?select=state,dots&dots=gt.0");
}

// ── Razorpay webhook events (stored once per event id) ──────────────────────────────────

/** Saves the event; returns false if we already have this event id (Razorpay retry). */
export async function recordPaymentEvent(e: {
  event_id: string;
  event_type: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  payload: unknown;
}): Promise<boolean> {
  const rows = await rest<{ event_id: string }[]>("payment_events?on_conflict=event_id&select=event_id", {
    method: "POST",
    prefer: "resolution=ignore-duplicates,return=representation",
    body: JSON.stringify(e),
  });
  return rows.length > 0;
}

export async function finishPaymentEvent(eventId: string, error: string | null): Promise<void> {
  await rest(`payment_events?event_id=eq.${encodeURIComponent(eventId)}`, {
    method: "PATCH",
    body: JSON.stringify({ processed_at: new Date().toISOString(), error }),
  });
}

/** Forget an event whose processing failed, so Razorpay's retry is processed again. */
export async function forgetPaymentEvent(eventId: string): Promise<void> {
  await rest(`payment_events?event_id=eq.${encodeURIComponent(eventId)}`, { method: "DELETE" });
}
