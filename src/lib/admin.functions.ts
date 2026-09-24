/**
 * Admin + moderation server functions. Every admin call checks, on the server, that the
 * logged-in user has users.is_admin = true (set by hand in the database). The /admin page
 * is only a view — hiding it would not be security; this check is.
 *
 * Public: reportDot() — anyone (logged in or not) can report a dot/note.
 */
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { readSession, SESSION_COOKIE } from "@/lib/server/session";
import { ConfigError, countRows, rest } from "@/lib/server/supabase-admin";

// ── helpers ────────────────────────────────────────────────────────────────────────────

class Forbidden extends Error {}

async function requireAdmin(): Promise<string> {
  const uid = await readSession(getCookie(SESSION_COOKIE));
  if (!uid) throw new Forbidden("login");
  const rows = await rest<{ is_admin: boolean; is_banned: boolean }[]>(
    `users?id=eq.${encodeURIComponent(uid)}&select=is_admin,is_banned&limit=1`,
  );
  const u = rows[0];
  if (!u || !u.is_admin || u.is_banned) throw new Forbidden("not_admin");
  return uid;
}

type Denied = { ok: false; reason: "login" | "not_admin" | "not_configured" | "server" };

function denied(err: unknown): Denied {
  if (err instanceof Forbidden) return { ok: false, reason: err.message as "login" | "not_admin" };
  if (err instanceof ConfigError) return { ok: false, reason: "not_configured" };
  console.error("[admin]", err);
  return { ok: false, reason: "server" };
}

const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : 0);

// ── overview ───────────────────────────────────────────────────────────────────────────

export type AdminOverview = {
  dots: number;
  hiddenDots: number;
  users: number;
  pendingNotes: number;
  openReports: number;
  paidToday: number;
  paidTotal: number;
};

export const adminOverview = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ ok: true; data: AdminOverview } | Denied> => {
    try {
      await requireAdmin();
      // today's midnight in India (UTC+5:30)
      const istOffset = 5.5 * 3600_000;
      const since = new Date(
        Math.floor((Date.now() + istOffset) / 86_400_000) * 86_400_000 - istOffset,
      ).toISOString();
      const [dots, hiddenDots, users, pendingNotes, openReports, paidToday, paidTotal] = await Promise.all([
        countRows("dots"),
        countRows("dots?is_hidden=eq.true"),
        countRows("users"),
        countRows("dots?note_status=eq.pending&note=not.is.null&is_hidden=eq.false"),
        countRows("reports?status=eq.open"),
        countRows(`orders?status=eq.paid&paid_at=gte.${encodeURIComponent(since)}`),
        countRows("orders?status=eq.paid"),
      ]);
      return { ok: true, data: { dots, hiddenDots, users, pendingNotes, openReports, paidToday, paidTotal } };
    } catch (err) {
      return denied(err);
    }
  },
);

// ── notes waiting for review ───────────────────────────────────────────────────────────

export type AdminDot = {
  id: number;
  display_name: string;
  city: string;
  state: string;
  note: string | null;
  note_status: "pending" | "approved" | "rejected";
  is_hidden: boolean;
  created_at: string;
};
const ADMIN_DOT_COLS = "id,display_name,city,state,note,note_status,is_hidden,created_at";

export const adminPendingNotes = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ ok: true; data: AdminDot[] } | Denied> => {
    try {
      await requireAdmin();
      const data = await rest<AdminDot[]>(
        `dots?note_status=eq.pending&note=not.is.null&is_hidden=eq.false&select=${ADMIN_DOT_COLS}&order=id.asc&limit=100`,
      );
      return { ok: true, data };
    } catch (err) {
      return denied(err);
    }
  },
);

export const adminFindDot = createServerFn({ method: "POST" })
  .validator((i: unknown) => ({ id: int((i as { id?: unknown } | null)?.id) }))
  .handler(async ({ data }): Promise<{ ok: true; data: AdminDot | null } | Denied> => {
    try {
      await requireAdmin();
      if (!data.id) return { ok: true, data: null };
      const rows = await rest<AdminDot[]>(`dots?id=eq.${data.id}&select=${ADMIN_DOT_COLS}&limit=1`);
      return { ok: true, data: rows[0] ?? null };
    } catch (err) {
      return denied(err);
    }
  });

/** approve / reject a note, or hide / unhide a whole dot */
export const adminModerateDot = createServerFn({ method: "POST" })
  .validator((i: unknown) => {
    const o = (i ?? {}) as Record<string, unknown>;
    const id = int(o["id"]);
    const action = o["action"];
    if (!id || !["approve", "reject", "hide", "unhide"].includes(String(action))) throw new Error("Bad request");
    return { id, action: action as "approve" | "reject" | "hide" | "unhide" };
  })
  .handler(async ({ data }): Promise<{ ok: true } | Denied> => {
    try {
      await requireAdmin();
      const patch =
        data.action === "approve"
          ? { note_status: "approved" }
          : data.action === "reject"
            ? { note_status: "rejected" }
            : { is_hidden: data.action === "hide" };
      await rest(`dots?id=eq.${data.id}`, {
        method: "PATCH",
        body: JSON.stringify({ ...patch, moderated_at: new Date().toISOString() }),
      });
      return { ok: true };
    } catch (err) {
      return denied(err);
    }
  });

// ── reports ────────────────────────────────────────────────────────────────────────────

export type AdminReport = {
  id: number;
  reason: string;
  created_at: string;
  dot_id: number | null;
  dot: AdminDot | null;
};

export const adminReports = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ ok: true; data: AdminReport[] } | Denied> => {
    try {
      await requireAdmin();
      const data = await rest<AdminReport[]>(
        `reports?status=eq.open&select=id,reason,created_at,dot_id,dot:dots(${ADMIN_DOT_COLS})&order=id.asc&limit=100`,
      );
      return { ok: true, data };
    } catch (err) {
      return denied(err);
    }
  },
);

export const adminResolveReport = createServerFn({ method: "POST" })
  .validator((i: unknown) => {
    const o = (i ?? {}) as Record<string, unknown>;
    const id = int(o["id"]);
    const outcome = o["outcome"];
    if (!id || !["dismissed", "actioned"].includes(String(outcome))) throw new Error("Bad request");
    return { id, outcome: outcome as "dismissed" | "actioned" };
  })
  .handler(async ({ data }): Promise<{ ok: true } | Denied> => {
    try {
      await requireAdmin();
      await rest(`reports?id=eq.${data.id}`, { method: "PATCH", body: JSON.stringify({ status: data.outcome }) });
      return { ok: true };
    } catch (err) {
      return denied(err);
    }
  });

// ── payments ───────────────────────────────────────────────────────────────────────────

export type AdminPayment = {
  razorpay_order_id: string | null;
  paid_at: string | null;
  city: string;
  state: string;
  dot: { id: number; display_name: string }[] | { id: number; display_name: string } | null;
};

export const adminPayments = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ ok: true; data: AdminPayment[] } | Denied> => {
    try {
      await requireAdmin();
      const data = await rest<AdminPayment[]>(
        "orders?status=eq.paid&select=razorpay_order_id,paid_at,city,state,dot:dots(id,display_name)&order=paid_at.desc&limit=50",
      );
      return { ok: true, data };
    } catch (err) {
      return denied(err);
    }
  },
);

// ── public: report a dot ───────────────────────────────────────────────────────────────

export const REPORT_REASONS = [
  "Abusive or hateful note",
  "Shares someone's private details",
  "Spam or advertising",
  "Something else",
] as const;

export const reportDot = createServerFn({ method: "POST" })
  .validator((i: unknown) => {
    const o = (i ?? {}) as Record<string, unknown>;
    const dotId = int(o["dotId"]);
    const reason = String(o["reason"] ?? "");
    const details = typeof o["details"] === "string" ? o["details"].trim().slice(0, 300) : "";
    if (!dotId || !(REPORT_REASONS as readonly string[]).includes(reason)) throw new Error("Bad request");
    return { dotId, text: details ? `${reason}: ${details}` : reason };
  })
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    try {
      const uid = await readSession(getCookie(SESSION_COOKIE)).catch(() => null);
      // cap anonymous noise: at most 25 open reports per dot
      if ((await countRows(`reports?dot_id=eq.${data.dotId}&status=eq.open`)) >= 25) return { ok: true };
      await rest("reports", {
        method: "POST",
        prefer: "return=minimal",
        body: JSON.stringify({ dot_id: data.dotId, reporter_id: uid, reason: data.text }),
      }).catch((err: unknown) => {
        // same person reporting the same dot twice → already recorded, that's fine
        if (!String(err).includes("23505")) throw err;
      });
      return { ok: true };
    } catch (err) {
      console.error("[report]", err);
      return { ok: false };
    }
  });
