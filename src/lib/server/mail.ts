/**
 * SERVER ONLY. Sends plain transactional email through Resend (free: 3,000 mails a month).
 *
 * Setup (once):
 *   1. resend.com → sign up → Domains → add ekdiya.in → add the DNS records it shows
 *      in Cloudflare → Verify.
 *   2. API Keys → create → put it in .env.local (dev) and Cloudflare secrets (live):
 *        RESEND_API_KEY=re_...
 *        MAIL_FROM=Ek Diya <hello@ekdiya.in>
 *
 * With no key set, nothing is sent and callers are told so — the delete itself still
 * happens, it just isn't announced by email.
 */
import { env } from "./env";

export type MailResult = { sent: boolean; error?: string };

export function mailConfigured(): boolean {
  return !!env("RESEND_API_KEY");
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function sendMail(to: string, subject: string, lines: string[]): Promise<MailResult> {
  const key = env("RESEND_API_KEY");
  if (!key) return { sent: false, error: "not_configured" };
  const from = env("MAIL_FROM") || "Ek Diya <hello@ekdiya.in>";
  const html =
    `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;font-size:15px;line-height:1.55;color:#111">` +
    lines.map((l) => `<p style="margin:0 0 12px">${esc(l)}</p>`).join("") +
    `</div>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, html, text: lines.join("\n\n") }),
    });
    if (!res.ok) return { sent: false, error: `resend_${res.status}` };
    return { sent: true };
  } catch (err) {
    return { sent: false, error: err instanceof Error ? err.message : "network" };
  }
}
