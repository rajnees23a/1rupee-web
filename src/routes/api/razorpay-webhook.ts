import { createFileRoute } from "@tanstack/react-router";
import { DOT_PRICE_PAISE } from "@/lib/google-config";
import { verifyWebhookSignature } from "@/lib/server/razorpay";
import {
  createDotForPayment,
  finishPaymentEvent,
  forgetPaymentEvent,
  getOrderByRazorpayId,
  recordPaymentEvent,
} from "@/lib/server/supabase-admin";

/**
 * POST /api/razorpay-webhook — Razorpay calls this when a payment is captured.
 *
 * Safety net for the normal flow: if the visitor closes the browser right after paying,
 * confirmDotPayment never runs — this still lights their dot. Both paths call the same
 * idempotent create_dot_for_payment, so a dot is never created twice.
 *
 * Only trusted if the X-Razorpay-Signature matches HMAC(body, RAZORPAY_WEBHOOK_SECRET).
 */
type RzpWebhook = {
  event?: string;
  payload?: {
    payment?: { entity?: { id?: string; order_id?: string; amount?: number; currency?: string; status?: string } };
  };
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export const Route = createFileRoute("/api/razorpay-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        const signature = request.headers.get("x-razorpay-signature") ?? "";
        const eventId = request.headers.get("x-razorpay-event-id") ?? "";

        try {
          if (!signature || !(await verifyWebhookSignature(raw, signature))) {
            return json(400, { ok: false, error: "bad signature" });
          }
        } catch (err) {
          console.error("[webhook] cannot verify", err);
          return json(500, { ok: false, error: "not configured" }); // Razorpay will retry later
        }

        let body: RzpWebhook;
        try {
          body = JSON.parse(raw) as RzpWebhook;
        } catch {
          return json(400, { ok: false, error: "bad json" });
        }

        const type = body.event ?? "unknown";
        const p = body.payload?.payment?.entity;
        const id = eventId || `${type}:${p?.id ?? "?"}`;

        try {
          const isNew = await recordPaymentEvent({
            event_id: id,
            event_type: type,
            razorpay_order_id: p?.order_id ?? null,
            razorpay_payment_id: p?.id ?? null,
            payload: body,
          });
          if (!isNew) return json(200, { ok: true, duplicate: true });

          let error: string | null = null;
          if ((type === "payment.captured" || type === "order.paid") && p?.id && p.order_id) {
            if (p.currency !== "INR" || p.amount !== DOT_PRICE_PAISE) {
              error = `ignored: amount ${p.amount} ${p.currency}`;
            } else if (!(await getOrderByRazorpayId(p.order_id))) {
              error = "ignored: not a dot order";
            } else {
              await createDotForPayment(p.order_id, p.id, p.amount); // idempotent
            }
          }
          await finishPaymentEvent(id, error);
          return json(200, { ok: true });
        } catch (err) {
          console.error("[webhook] failed", err);
          // forget it so Razorpay's retry is processed from scratch (dot creation is idempotent)
          await forgetPaymentEvent(id).catch(() => undefined);
          return json(500, { ok: false }); // non-2xx → Razorpay retries
        }
      },
    },
  },
});
