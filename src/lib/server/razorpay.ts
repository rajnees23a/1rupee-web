/**
 * SERVER ONLY. Razorpay REST calls + signature checks. No SDK needed (plain fetch + Web Crypto),
 * so this runs in Node (dev) and Cloudflare Workers (prod).
 *
 *   .env.local →  RAZORPAY_KEY_SECRET=...
 */
import { RAZORPAY_KEY_ID } from "@/lib/google-config";
import { env } from "./env";
import { ConfigError } from "./supabase-admin";

const API = "https://api.razorpay.com/v1";
const enc = new TextEncoder();

function keySecret(): string {
  const s = env("RAZORPAY_KEY_SECRET");
  if (!s) throw new ConfigError("RAZORPAY_KEY_SECRET missing in .env.local");
  return s;
}

async function rzp<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Basic ${btoa(`${RAZORPAY_KEY_ID}:${keySecret()}`)}`,
      "Content-Type": "application/json",
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Razorpay ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text) as T;
}

export type RzpOrder = { id: string; amount: number; currency: string; status: string };
export type RzpPayment = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
};

export function createOrder(amountPaise: number, receipt: string, notes: Record<string, string>) {
  return rzp<RzpOrder>("/orders", {
    method: "POST",
    body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt, notes, payment_capture: 1 }),
  });
}

export function fetchPayment(paymentId: string) {
  return rzp<RzpPayment>(`/payments/${encodeURIComponent(paymentId)}`);
}

export function capturePayment(paymentId: string, amountPaise: number) {
  return rzp<RzpPayment>(`/payments/${encodeURIComponent(paymentId)}/capture`, {
    method: "POST",
    body: JSON.stringify({ amount: amountPaise, currency: "INR" }),
  });
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Checkout success signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export async function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string) {
  return safeEqual(await hmacHex(keySecret(), `${orderId}|${paymentId}`), signature);
}

/** Webhook signature: HMAC_SHA256(raw body, webhook_secret). Used by the webhook route later. */
export async function verifyWebhookSignature(rawBody: string, signature: string) {
  const secret = env("RAZORPAY_WEBHOOK_SECRET");
  if (!secret) throw new ConfigError("RAZORPAY_WEBHOOK_SECRET missing");
  return safeEqual(await hmacHex(secret, rawBody), signature);
}
