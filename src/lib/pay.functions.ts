/**
 * Dot creation on the server.
 *
 * RIGHT NOW the site is free: the browser calls claimFreeDot (bottom of this file) and no
 * money is involved. The ₹1 Razorpay flow below is kept intact but unused, so charging can
 * be switched back on without rebuilding it.
 *
 * The ₹1 flow, for when it returns:
 *
 *   1. startDotPayment  → (logged-in user) saves an order in our DB + creates a Razorpay order
 *   2. browser opens Razorpay Checkout with that order
 *   3. confirmDotPayment → checks Razorpay's signature AND asks Razorpay directly that ₹1 was
 *                          paid for this order, then calls create_dot_for_payment (idempotent).
 *
 * A click in the browser can never create a dot by itself — only a payment Razorpay confirms.
 * (A Razorpay webhook will do the same step 3 as a safety net once the site is deployed.)
 */
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { DOT_PRICE_PAISE, RAZORPAY_KEY_ID } from "@/lib/google-config";
import { capturePayment, createOrder, fetchPayment, verifyCheckoutSignature } from "@/lib/server/razorpay";
import {
  ConfigError,
  createDotForPayment,
  createFreeDot,
  getDot,
  getLatestDotForUser,
  getOrderByRazorpayId,
  getUserById,
  insertOrder,
  markOrderFailed,
  recentOrderCount,
  setOrderRazorpayId,
} from "@/lib/server/supabase-admin";
import { readSession, SESSION_COOKIE } from "@/lib/server/session";

export type PublicDot = {
  number: number;
  name: string;
  city: string;
  state: string;
  lon: number;
  lat: number;
  note: string | null;
  at: number;
};

type Fail = { ok: false; reason: "login" | "banned" | "too_many" | "not_configured" | "not_paid" | "server" };

export type StartResult =
  | { ok: true; keyId: string; razorpayOrderId: string; amount: number; name: string }
  | Fail;

export type ConfirmResult = { ok: true; dot: PublicDot } | Fail;

function toPublic(d: {
  id: number;
  display_name: string;
  city: string;
  state: string;
  lon: number;
  lat: number;
  note: string | null;
  created_at: string;
}): PublicDot {
  return {
    number: d.id,
    name: d.display_name,
    city: d.city,
    state: d.state,
    lon: d.lon,
    lat: d.lat,
    note: d.note,
    at: Date.parse(d.created_at),
  };
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : NaN);

function fail(err: unknown, where: string): Fail {
  if (err instanceof ConfigError) {
    console.warn(`[pay] ${err.message}`);
    return { ok: false, reason: "not_configured" };
  }
  console.error(`[pay] ${where} failed`, err);
  return { ok: false, reason: "server" };
}

// ── 1. Start ────────────────────────────────────────────────────────────────────────────

export const startDotPayment = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const i = (input ?? {}) as Record<string, unknown>;
    const city = str(i["city"], 60);
    const state = str(i["state"], 60);
    const lon = num(i["lon"]);
    const lat = num(i["lat"]);
    const ref = num(i["ref"]);
    if (!city || !state) throw new Error("Bad request");
    // must be inside India's bounding box
    if (!(lon >= 68 && lon <= 98 && lat >= 6 && lat <= 37.5)) throw new Error("Bad request");
    return {
      city,
      state,
      lon: Math.round(lon * 1e4) / 1e4,
      lat: Math.round(lat * 1e4) / 1e4,
      note: str(i["note"], 140) || null,
      ref: Number.isInteger(ref) && ref > 0 ? ref : null,
    };
  })
  .handler(async ({ data }): Promise<StartResult> => {
    try {
      const uid = await readSession(getCookie(SESSION_COOKIE));
      if (!uid) return { ok: false, reason: "login" };
      const user = await getUserById(uid);
      if (!user) return { ok: false, reason: "login" };
      if (user.is_banned) return { ok: false, reason: "banned" };
      if ((await recentOrderCount(uid, 10)) >= 5) return { ok: false, reason: "too_many" };

      const order = await insertOrder({
        user_id: uid,
        city: data.city,
        state: data.state,
        lon: data.lon,
        lat: data.lat,
        note: data.note,
        referred_by: data.ref,
      });
      try {
        const rzp = await createOrder(DOT_PRICE_PAISE, order.id, { order_id: order.id, kind: "dot" });
        await setOrderRazorpayId(order.id, rzp.id);
        return { ok: true, keyId: RAZORPAY_KEY_ID, razorpayOrderId: rzp.id, amount: DOT_PRICE_PAISE, name: user.display_name };
      } catch (err) {
        await markOrderFailed(order.id).catch(() => undefined);
        throw err;
      }
    } catch (err) {
      return fail(err, "start");
    }
  });

// ── 3. Confirm ──────────────────────────────────────────────────────────────────────────

export const confirmDotPayment = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const i = (input ?? {}) as Record<string, unknown>;
    const orderId = str(i["razorpay_order_id"], 64);
    const paymentId = str(i["razorpay_payment_id"], 64);
    const signature = str(i["razorpay_signature"], 128);
    if (!orderId || !paymentId || !signature) throw new Error("Bad request");
    return { orderId, paymentId, signature };
  })
  .handler(async ({ data }): Promise<ConfirmResult> => {
    try {
      const uid = await readSession(getCookie(SESSION_COOKIE));
      if (!uid) return { ok: false, reason: "login" };

      // a) the checkout response really came from Razorpay
      if (!(await verifyCheckoutSignature(data.orderId, data.paymentId, data.signature))) {
        return { ok: false, reason: "not_paid" };
      }
      // b) the order is ours and belongs to this user
      const order = await getOrderByRazorpayId(data.orderId);
      if (!order || order.user_id !== uid) return { ok: false, reason: "not_paid" };

      // c) ask Razorpay directly: was exactly ₹1 paid for this order?
      let payment = await fetchPayment(data.paymentId);
      if (payment.order_id !== data.orderId || payment.amount !== DOT_PRICE_PAISE || payment.currency !== "INR") {
        return { ok: false, reason: "not_paid" };
      }
      if (payment.status === "authorized") payment = await capturePayment(payment.id, DOT_PRICE_PAISE);
      if (payment.status !== "captured") return { ok: false, reason: "not_paid" };

      // d) light the dot (idempotent — safe if the webhook also does it)
      const dotId = await createDotForPayment(data.orderId, payment.id, payment.amount);
      const dot = await getDot(dotId);
      if (!dot) throw new Error(`dot ${dotId} not found after creation`);
      return { ok: true, dot: toPublic(dot) };
    } catch (err) {
      return fail(err, "confirm");
    }
  });

// ── Claim a free dot ────────────────────────────────────────────────────────────────────
//
// What the site uses right now. Lighting a dot costs nothing, so there is no order to pay
// for and no Razorpay round trip — but a dot is still created only here, on the server, for
// a signed-in user. A click in the browser still cannot invent one.
//
// The guard that ₹1 used to provide (you can't flood the map for free) is now "one dot per
// Google account", checked below.

export type ClaimResult = { ok: true; dot: PublicDot } | { ok: false; reason: Fail["reason"] | "already" };

export const claimFreeDot = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const i = (input ?? {}) as Record<string, unknown>;
    const city = str(i["city"], 60);
    const state = str(i["state"], 60);
    const lon = num(i["lon"]);
    const lat = num(i["lat"]);
    const ref = num(i["ref"]);
    if (!city || !state) throw new Error("Bad request");
    // must be inside India's bounding box
    if (!(lon >= 68 && lon <= 98 && lat >= 6 && lat <= 37.5)) throw new Error("Bad request");
    return {
      city,
      state,
      lon: Math.round(lon * 1e4) / 1e4,
      lat: Math.round(lat * 1e4) / 1e4,
      note: str(i["note"], 140) || null,
      ref: Number.isInteger(ref) && ref > 0 ? ref : null,
    };
  })
  .handler(async ({ data }): Promise<ClaimResult> => {
    try {
      const uid = await readSession(getCookie(SESSION_COOKIE));
      if (!uid) return { ok: false, reason: "login" };
      const user = await getUserById(uid);
      if (!user) return { ok: false, reason: "login" };
      if (user.is_banned) return { ok: false, reason: "banned" };

      // One dot per account. If they already have one, hand back the same dot
      // rather than making a second — refreshing or double-tapping is harmless.
      const existing = await getLatestDotForUser(uid);
      if (existing) return { ok: false, reason: "already" };

      const order = await insertOrder({
        user_id: uid,
        city: data.city,
        state: data.state,
        lon: data.lon,
        lat: data.lat,
        note: data.note,
        referred_by: data.ref,
        amount_paise: 0,
      });
      const dotId = await createFreeDot(order.id);
      const dot = await getDot(dotId);
      if (!dot) throw new Error(`dot ${dotId} not found after creation`);
      return { ok: true, dot: toPublic(dot) };
    } catch (err) {
      return fail(err, "claim");
    }
  });

// ── The logged-in user's own dot (e.g. after logging in on another device) ────────────────

export const getMyDot = createServerFn({ method: "GET" }).handler(async (): Promise<PublicDot | null> => {
  try {
    const uid = await readSession(getCookie(SESSION_COOKIE));
    if (!uid) return null;
    const dot = await getLatestDotForUser(uid);
    return dot ? toPublic(dot) : null;
  } catch {
    return null;
  }
});
