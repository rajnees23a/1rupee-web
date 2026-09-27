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
import { mailConfigured, sendMail } from "@/lib/server/mail";
import { SITE } from "@/lib/site-info";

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
  openChatReports: number;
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
      const [dots, hiddenDots, users, pendingNotes, openReports, openChatReports, paidToday, paidTotal] =
        await Promise.all([
        countRows("dots"),
        countRows("dots?is_hidden=eq.true"),
        countRows("users?is_admin=eq.false"),
        countRows("dots?note_status=eq.pending&note=not.is.null&is_hidden=eq.false"),
        countRows("reports?status=eq.open&message_id=is.null"),
        countRows("reports?status=eq.open&message_id=not.is.null"),
        countRows(`orders?status=eq.paid&paid_at=gte.${encodeURIComponent(since)}`),
        countRows("orders?status=eq.paid"),
      ]);
      return {
        ok: true,
        data: { dots, hiddenDots, users, pendingNotes, openReports, openChatReports, paidToday, paidTotal },
      };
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
        `reports?status=eq.open&message_id=is.null&select=id,reason,created_at,dot_id,dot:dots(${ADMIN_DOT_COLS})&order=id.asc&limit=100`,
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

// ── chat reports ───────────────────────────────────────────────────────────────────────
//
// There is no separate chat_reports table: a report with a message_id is a chat report,
// one with a dot_id is a dot report. Both live in public.reports (migration
// 20260924000002), which keeps one moderation queue and one status vocabulary.

export type AdminChatReport = {
  id: number;
  reason: string;
  details: string | null;
  created_at: string;
  reporter_id: string;
  /** The person whose message was reported — the message's sender. */
  reported_id: string;
  conversation_id: string | null;
  /** The reported message itself, so the queue reads without opening the thread. */
  quoted: string;
};

export type AdminChatMessage = { id: number; sender_id: string; body: string; created_at: string; is_hidden: boolean };

type ReportedMessage = { id: number; conversation_id: string; sender_id: string; body: string };
type RawChatReport = {
  id: number;
  reason: string;
  created_at: string;
  reporter_id: string | null;
  message_id: number | null;
  message: ReportedMessage | ReportedMessage[] | null;
};

/** PostgREST returns an embedded to-one row as an object on some versions, an array on others. */
const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

export const adminChatReports = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ ok: true; data: AdminChatReport[] } | Denied> => {
    try {
      await requireAdmin();
      const rows = await rest<RawChatReport[]>(
        "reports?status=eq.open&message_id=not.is.null" +
          "&select=id,reason,created_at,reporter_id,message_id,message:messages(id,conversation_id,sender_id,body)" +
          "&order=id.asc&limit=100",
      );
      const data = rows.map((r): AdminChatReport => {
        const m = one(r.message);
        // reportChat() stores "Reason — free text"; split it back apart for the queue.
        const cut = r.reason.indexOf(" — ");
        return {
          id: r.id,
          reason: cut === -1 ? r.reason : r.reason.slice(0, cut),
          details: cut === -1 ? null : r.reason.slice(cut + 3),
          created_at: r.created_at,
          reporter_id: r.reporter_id ?? "",
          reported_id: m?.sender_id ?? "",
          conversation_id: m?.conversation_id ?? null,
          quoted: m?.body ?? "",
        };
      });
      return { ok: true, data };
    } catch (err) {
      return denied(err);
    }
  },
);

/** The reported conversation, so a report can be judged instead of guessed at. */
export const adminChatThread = createServerFn({ method: "POST" })
  .validator((i: unknown) => {
    const id = String((i as Record<string, unknown>)?.["conversationId"] ?? "").slice(0, 64);
    if (!id) throw new Error("Bad request");
    return { conversationId: id };
  })
  .handler(async ({ data }): Promise<{ ok: true; data: AdminChatMessage[] } | Denied> => {
    try {
      await requireAdmin();
      const rows = await rest<AdminChatMessage[]>(
        `messages?conversation_id=eq.${encodeURIComponent(data.conversationId)}&select=id,sender_id,body,created_at,is_hidden&order=id.asc&limit=200`,
      );
      return { ok: true, data: rows };
    } catch (err) {
      return denied(err);
    }
  });

export const adminHideMessage = createServerFn({ method: "POST" })
  .validator((i: unknown) => {
    const o = (i ?? {}) as Record<string, unknown>;
    const id = int(o["id"]);
    if (!id) throw new Error("Bad request");
    return { id, hidden: o["hidden"] !== false };
  })
  .handler(async ({ data }): Promise<{ ok: true } | Denied> => {
    try {
      await requireAdmin();
      await rest(`messages?id=eq.${data.id}`, { method: "PATCH", body: JSON.stringify({ is_hidden: data.hidden }) });
      return { ok: true };
    } catch (err) {
      return denied(err);
    }
  });

export const adminResolveChatReport = createServerFn({ method: "POST" })
  .validator((i: unknown) => {
    const o = (i ?? {}) as Record<string, unknown>;
    const id = int(o["id"]);
    if (!id) throw new Error("Bad request");
    return { id, banUser: o["banUser"] === true };
  })
  .handler(async ({ data }): Promise<{ ok: true } | Denied> => {
    try {
      await requireAdmin();
      if (data.banUser) {
        const rows = await rest<RawChatReport[]>(
          `reports?id=eq.${data.id}&select=id,reason,created_at,reporter_id,message_id,message:messages(id,conversation_id,sender_id,body)&limit=1`,
        );
        const target = one(rows[0]?.message ?? null)?.sender_id;
        if (target) {
          await rest(`users?id=eq.${encodeURIComponent(target)}`, {
            method: "PATCH",
            body: JSON.stringify({ is_banned: true }),
          });
        }
      }
      // 'actioned' / 'dismissed' are the only statuses the reports table allows.
      await rest(`reports?id=eq.${data.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: data.banUser ? "actioned" : "dismissed" }),
      });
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

// ── people & dots: list and delete ─────────────────────────────────────────────────────
//
// Two separate powers, on purpose:
//   * delete a DOT  → the dot disappears; the account stays and can light a new one
//   * delete a USER → the account and everything it made (dot, chats, reports) goes
// Admin accounts are never listed here and the database refuses to delete them.
// Every delete is written to admin_actions with the reason, and the person is emailed
// the same reason when email is set up.

export type AdminUserRow = {
  id: string;
  display_name: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  custom_avatar_url: string | null;
  is_banned: boolean;
  created_at: string;
  dots: { id: number; city: string; state: string }[];
};

export type AdminDotRow = {
  id: number;
  display_name: string;
  city: string;
  state: string;
  note: string | null;
  is_hidden: boolean;
  created_at: string;
  owner: { id: string; email: string; full_name: string } | null;
};

export const adminUsers = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ ok: true; data: AdminUserRow[]; mail: boolean } | Denied> => {
    try {
      await requireAdmin();
      const data = await rest<AdminUserRow[]>(
        "users?is_admin=eq.false" +
          "&select=id,display_name,full_name,email,avatar_url,custom_avatar_url,is_banned,created_at,dots(id,city,state)" +
          "&order=created_at.desc&limit=2000",
      );
      return { ok: true, data, mail: mailConfigured() };
    } catch (err) {
      return denied(err);
    }
  },
);

export const adminAllDots = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ ok: true; data: AdminDotRow[]; mail: boolean } | Denied> => {
    try {
      await requireAdmin();
      const raw = await rest<(Omit<AdminDotRow, "owner"> & { owner: AdminDotRow["owner"] | AdminDotRow["owner"][] })[]>(
        "dots?select=id,display_name,city,state,note,is_hidden,created_at,owner:users(id,email,full_name)" +
          "&order=id.desc&limit=5000",
      );
      const data = raw.map((d) => ({ ...d, owner: Array.isArray(d.owner) ? (d.owner[0] ?? null) : d.owner }));
      return { ok: true, data, mail: mailConfigured() };
    } catch (err) {
      return denied(err);
    }
  },
);

export type DeleteReport = { ok: true; deleted: number; emailed: number; failed: number; mail: boolean };

const readReason = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 500) : "");

async function logAction(a: {
  admin_id: string;
  kind: "delete_user" | "delete_dot";
  target: string;
  email: string | null;
  name: string | null;
  reason: string;
}) {
  await rest("admin_actions", { method: "POST", prefer: "return=minimal", body: JSON.stringify(a) }).catch(
    (err) => console.error("[admin] could not log action", err),
  );
}

export const adminDeleteUsers = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const i = (input ?? {}) as Record<string, unknown>;
    const ids = Array.isArray(i["ids"]) ? i["ids"] : [];
    const clean = [...new Set(ids.filter((x): x is string => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x)))];
    const reason = readReason(i["reason"]);
    if (!clean.length || clean.length > 500 || !reason) throw new Error("Bad request");
    return { ids: clean, reason };
  })
  .handler(async ({ data }): Promise<DeleteReport | Denied> => {
    try {
      const adminId = await requireAdmin();
      let deleted = 0;
      let emailed = 0;
      let failed = 0;
      for (const id of data.ids) {
        try {
          const rows = await rest<{ email: string; display_name: string; is_admin: boolean }[]>(
            `users?id=eq.${encodeURIComponent(id)}&select=email,display_name,is_admin&limit=1`,
          );
          const u = rows[0];
          if (!u || u.is_admin) {
            failed++;
            continue;
          }
          await rest("rpc/admin_delete_user", { method: "POST", body: JSON.stringify({ p_user: id }) });
          deleted++;
          await logAction({ admin_id: adminId, kind: "delete_user", target: id, email: u.email, name: u.display_name, reason: data.reason });
          const m = await sendMail(u.email, `Your ${SITE.name} account has been deleted`, [
            `Hi ${u.display_name},`,
            `Your ${SITE.name} account has been deleted by our team, along with your dot and your messages.`,
            `Reason: ${data.reason}`,
            `If you think this was a mistake, just reply to this email or write to ${SITE.email}.`,
            `— ${SITE.name}`,
          ]);
          if (m.sent) emailed++;
        } catch (err) {
          console.error("[admin] delete user failed", id, err);
          failed++;
        }
      }
      return { ok: true, deleted, emailed, failed, mail: mailConfigured() };
    } catch (err) {
      return denied(err);
    }
  });

export const adminDeleteDots = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const i = (input ?? {}) as Record<string, unknown>;
    const ids = Array.isArray(i["ids"]) ? i["ids"] : [];
    const clean = [...new Set(ids.filter((x): x is number => typeof x === "number" && Number.isInteger(x) && x > 0))];
    const reason = readReason(i["reason"]);
    if (!clean.length || clean.length > 2000 || !reason) throw new Error("Bad request");
    return { ids: clean, reason };
  })
  .handler(async ({ data }): Promise<DeleteReport | Denied> => {
    try {
      const adminId = await requireAdmin();
      let deleted = 0;
      let emailed = 0;
      let failed = 0;
      for (const id of data.ids) {
        try {
          const rows = await rest<{ city: string; owner: { email: string; display_name: string } | { email: string; display_name: string }[] | null }[]>(
            `dots?id=eq.${id}&select=city,owner:users(email,display_name)&limit=1`,
          );
          const d = rows[0];
          if (!d) {
            failed++;
            continue;
          }
          const owner = Array.isArray(d.owner) ? d.owner[0] : d.owner;
          const ok = await rest<boolean>("rpc/admin_delete_dot", { method: "POST", body: JSON.stringify({ p_dot: id }) });
          if (!ok) {
            failed++;
            continue;
          }
          deleted++;
          await logAction({
            admin_id: adminId,
            kind: "delete_dot",
            target: String(id),
            email: owner?.email ?? null,
            name: owner?.display_name ?? null,
            reason: data.reason,
          });
          if (owner?.email) {
            const m = await sendMail(owner.email, `Your dot on ${SITE.name} was removed`, [
              `Hi ${owner.display_name},`,
              `Your dot #${id} (${d.city}) has been removed from the ${SITE.name} map by our team.`,
              `Reason: ${data.reason}`,
              `Your account is still active — you can sign in and light a new dot any time.`,
              `Questions? Reply to this email or write to ${SITE.email}.`,
              `— ${SITE.name}`,
            ]);
            if (m.sent) emailed++;
          }
        } catch (err) {
          console.error("[admin] delete dot failed", id, err);
          failed++;
        }
      }
      return { ok: true, deleted, emailed, failed, mail: mailConfigured() };
    } catch (err) {
      return denied(err);
    }
  });
