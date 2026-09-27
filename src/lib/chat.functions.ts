/**
 * Chat between dot owners.
 *
 * The rules are NOT written here — they live in the database, in
 * public.send_message(sender, recipient, body) (see
 * supabase/migrations/20260924000002_tips_and_chat.sql). That function refuses with a
 * short code and this file's job is to turn each code into something a human can read:
 *
 *   NEEDS_DOT      → you haven't lit your dot yet
 *   NO_RECIPIENT   → their dot is gone
 *   BLOCKED        → one of you has blocked the other (or someone is banned)
 *   NOT_ACCEPTING  → they've switched messages off
 *   RATE_LIMIT     → too many messages in a minute
 *   NEW_CHAT_LIMIT → too many brand-new chats started today
 *
 * Keeping the rules in one place matters: the check and the write happen in the same
 * transaction, so there is no gap between "you may send" and "sent".
 *
 * A conversation row is created by that first message, not by opening the chat window.
 * Until then a thread is addressed by the DOT you tapped, which is why every function
 * here accepts either a conversationId or a dotId.
 *
 * Because everything goes through our server with the secret key (no client-side
 * Supabase, no anon key in the browser), the page polls for new messages instead of
 * using Supabase Realtime. At this size that is the simpler, safer trade.
 */
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { readSession, SESSION_COOKIE } from "@/lib/server/session";
import { ConfigError, getLatestDotForUser, getUserById } from "@/lib/server/supabase-admin";
import {
  addBlock,
  allowsMessages,
  dotOwner,
  findConversation,
  getConversation,
  hasBlocked,
  insertChatReport,
  isBlockedEitherWay,
  lastMessageFrom,
  lastMessageOf,
  listConversationsFor,
  listMessages,
  markRead,
  openReportOnMessage,
  publicUser,
  removeBlock,
  sendCodeOf,
  sendMessageRpc,
  totalUnreadFor,
  unreadCount,
} from "@/lib/server/chat-db";

/** Matches the body length the messages table allows. */
export const MESSAGE_MAX = 1000;

export type ChatFail =
  | "login" // not signed in
  | "no_dot" // signed in but hasn't lit a dot yet
  | "banned"
  | "blocked" // one of them has blocked the other
  | "not_accepting" // they've turned messages off
  | "self" // that dot is yours
  | "gone" // dot or conversation no longer exists
  | "too_many"
  | "not_configured"
  | "server";

export type ChatPerson = {
  name: string;
  dotId: number | null;
  city: string;
  state: string;
  note: string | null;
  photo: string | null;
};
export type ChatMessage = { id: number; mine: boolean; body: string; at: number };
export type ConversationRow = {
  id: string;
  person: ChatPerson;
  lastBody: string | null;
  lastAt: number | null;
  unread: number;
};
/** How the browser points at a thread: an existing conversation, or the dot you tapped. */
export type ChatAddress = { conversationId?: string | undefined; dotId?: number | undefined };

const fail = (reason: ChatFail) => ({ ok: false as const, reason });

function crash(err: unknown, where: string) {
  if (err instanceof ConfigError) {
    console.warn(`[chat] ${err.message}`);
    return fail("not_configured");
  }
  console.error(`[chat] ${where} failed`, err);
  return fail("server");
}

/** Turn a send_message() error code into one of our reasons. */
function reasonForSendCode(err: unknown): ChatFail | null {
  switch (sendCodeOf(err)) {
    case "SELF":
      return "self";
    case "NEEDS_DOT":
      return "no_dot";
    case "NO_RECIPIENT":
      return "gone";
    case "BLOCKED":
      return "blocked";
    case "NOT_ACCEPTING":
      return "not_accepting";
    case "RATE_LIMIT":
    case "NEW_CHAT_LIMIT":
      return "too_many";
    default:
      return null;
  }
}

/** Signed in, not banned, and owns a dot — the gate every chat action shares. */
async function requireDotOwner(): Promise<{ ok: true; uid: string } | { ok: false; reason: ChatFail }> {
  const uid = await readSession(getCookie(SESSION_COOKIE));
  if (!uid) return fail("login");
  const user = await getUserById(uid);
  if (!user) return fail("login");
  if (user.is_banned) return fail("banned");
  const dot = await getLatestDotForUser(uid);
  if (!dot) return fail("no_dot");
  return { ok: true, uid };
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Read a { conversationId } / { dotId } pair off an untrusted request body. */
function readAddress(i: Record<string, unknown>): ChatAddress {
  const conversationId = str(i["conversationId"], 64);
  const dotId = Number(i["dotId"]);
  const addr: ChatAddress = {};
  if (conversationId) addr.conversationId = conversationId;
  if (Number.isInteger(dotId) && dotId > 0) addr.dotId = dotId;
  if (!addr.conversationId && addr.dotId === undefined) throw new Error("Bad request");
  return addr;
}

type Resolved = { conversationId: string | null; peerId: string; person: ChatPerson };

/** Who am I talking to, and do we already have a thread? */
async function resolve(uid: string, addr: ChatAddress): Promise<Resolved | { ok: false; reason: ChatFail }> {
  if (addr.conversationId) {
    const convo = await getConversation(addr.conversationId);
    if (!convo) return fail("gone");
    if (convo.user_a !== uid && convo.user_b !== uid) return fail("gone");
    const peerId = convo.user_a === uid ? convo.user_b : convo.user_a;
    const person = await publicUser(peerId);
    if (!person) return fail("gone");
    return { conversationId: convo.id, peerId, person };
  }

  const owner = await dotOwner(addr.dotId as number);
  if (!owner) return fail("gone");
  if (owner.userId === uid) return fail("self");
  const [convo, person] = await Promise.all([findConversation(uid, owner.userId), publicUser(owner.userId)]);
  return {
    conversationId: convo?.id ?? null,
    peerId: owner.userId,
    person: person ?? { name: owner.name, dotId: owner.dotId, city: owner.city, state: owner.state, note: null, photo: null },
  };
}

const isFail = (r: unknown): r is { ok: false; reason: ChatFail } =>
  typeof r === "object" && r !== null && (r as { ok?: unknown }).ok === false;

// ── Open a chat with the owner of a dot ──────────────────────────────────────────────────

/**
 * Called when someone taps "Message" on a dot popup. Nothing is written — this only
 * answers "may I talk to this person, and have we talked before?", so the map can either
 * open the thread or show the right gate.
 */
export const startConversation = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const id = Number((input as Record<string, unknown>)?.["dotId"]);
    if (!Number.isInteger(id) || id <= 0) throw new Error("Bad request");
    return { dotId: id };
  })
  .handler(
    async ({
      data,
    }): Promise<
      { ok: true; conversationId: string | null; dotId: number; person: ChatPerson } | { ok: false; reason: ChatFail }
    > => {
      try {
        const gate = await requireDotOwner();
        if (!gate.ok) return gate;

        const r = await resolve(gate.uid, { dotId: data.dotId });
        if (isFail(r)) return r;
        if (await isBlockedEitherWay(gate.uid, r.peerId)) return fail("blocked");
        if (!(await allowsMessages(r.peerId))) return fail("not_accepting");

        return { ok: true, conversationId: r.conversationId, dotId: data.dotId, person: r.person };
      } catch (err) {
        return crash(err, "startConversation");
      }
    },
  );

// ── Inbox ────────────────────────────────────────────────────────────────────────────────

export const listConversations = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ ok: true; rows: ConversationRow[] } | { ok: false; reason: ChatFail }> => {
    try {
      const gate = await requireDotOwner();
      if (!gate.ok) return gate;

      const convos = await listConversationsFor(gate.uid);
      const rows = await Promise.all(
        convos.map(async (c): Promise<ConversationRow | null> => {
          const otherId = c.user_a === gate.uid ? c.user_b : c.user_a;
          const [person, last, unread] = await Promise.all([
            publicUser(otherId),
            lastMessageOf(c.id),
            unreadCount(c.id, gate.uid),
          ]);
          if (!person || !last) return null;
          return {
            id: c.id,
            person,
            lastBody: last.is_hidden ? "(message removed)" : last.body,
            lastAt: Date.parse(last.created_at),
            unread,
          };
        }),
      );
      return { ok: true, rows: rows.filter((r): r is ConversationRow => r !== null) };
    } catch (err) {
      return crash(err, "listConversations");
    }
  },
);

/** Just the number for the header badge — cheap enough to poll. */
export const unreadTotal = createServerFn({ method: "GET" }).handler(async (): Promise<number> => {
  try {
    const uid = await readSession(getCookie(SESSION_COOKIE));
    if (!uid) return 0;
    const convos = await listConversationsFor(uid);
    return await totalUnreadFor(
      uid,
      convos.map((c) => c.id),
    );
  } catch {
    return 0;
  }
});

// ── One conversation ─────────────────────────────────────────────────────────────────────

export const getThread = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const i = (input ?? {}) as Record<string, unknown>;
    const after = Number(i["afterId"]);
    return {
      ...readAddress(i),
      ...(Number.isInteger(after) && after > 0 ? { afterId: after } : {}),
    } as ChatAddress & { afterId?: number };
  })
  .handler(
    async ({
      data,
    }): Promise<
      | { ok: true; conversationId: string | null; person: ChatPerson; messages: ChatMessage[]; blocked: boolean }
      | { ok: false; reason: ChatFail }
    > => {
      try {
        const gate = await requireDotOwner();
        if (!gate.ok) return gate;

        const r = await resolve(gate.uid, data);
        if (isFail(r)) return r;

        const blocked = await hasBlocked(gate.uid, r.peerId);
        // Before the first message there is no thread yet — an empty one is correct.
        if (!r.conversationId) {
          return { ok: true, conversationId: null, person: r.person, messages: [], blocked };
        }

        const rows = await listMessages(r.conversationId, data.afterId);
        // Opening the thread is what marks it read.
        await markRead(r.conversationId, gate.uid).catch(() => undefined);

        return {
          ok: true,
          conversationId: r.conversationId,
          person: r.person,
          blocked,
          messages: rows.map((m) => ({
            id: m.id,
            mine: m.sender_id === gate.uid,
            body: m.is_hidden ? "(message removed)" : m.body,
            at: Date.parse(m.created_at),
          })),
        };
      } catch (err) {
        return crash(err, "getThread");
      }
    },
  );

export const sendMessage = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const i = (input ?? {}) as Record<string, unknown>;
    const body = str(i["body"], MESSAGE_MAX);
    if (!body) throw new Error("Bad request");
    return { ...readAddress(i), body } as ChatAddress & { body: string };
  })
  .handler(
    async ({ data }): Promise<{ ok: true; id: number; conversationId: string } | { ok: false; reason: ChatFail }> => {
      try {
        const gate = await requireDotOwner();
        if (!gate.ok) return gate;

        const r = await resolve(gate.uid, data);
        if (isFail(r)) return r;

        // Every rule below this line is the database's, not ours.
        let id: number;
        try {
          id = await sendMessageRpc(gate.uid, r.peerId, data.body);
        } catch (err) {
          const reason = reasonForSendCode(err);
          if (reason) return fail(reason);
          throw err;
        }

        // First message: the row exists now, so hand its id back for the URL.
        const conversationId = r.conversationId ?? (await findConversation(gate.uid, r.peerId))?.id ?? "";
        return { ok: true, id, conversationId };
      } catch (err) {
        return crash(err, "sendMessage");
      }
    },
  );

// ── Block / unblock ──────────────────────────────────────────────────────────────────────

export const setBlocked = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const i = (input ?? {}) as Record<string, unknown>;
    return { ...readAddress(i), blocked: i["blocked"] !== false } as ChatAddress & { blocked: boolean };
  })
  .handler(async ({ data }): Promise<{ ok: true; blocked: boolean } | { ok: false; reason: ChatFail }> => {
    try {
      const uid = await readSession(getCookie(SESSION_COOKIE));
      if (!uid) return fail("login");

      const r = await resolve(uid, data);
      if (isFail(r)) return r;

      if (data.blocked) await addBlock(uid, r.peerId);
      else await removeBlock(uid, r.peerId);
      return { ok: true, blocked: data.blocked };
    } catch (err) {
      return crash(err, "setBlocked");
    }
  });

// ── Report ───────────────────────────────────────────────────────────────────────────────

export const CHAT_REPORT_REASONS = [
  "Abuse or harassment",
  "Sexual or inappropriate",
  "Spam or scam",
  "Shared private details",
  "Something else",
] as const;

export const reportChat = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const i = (input ?? {}) as Record<string, unknown>;
    const reason = str(i["reason"], 40);
    if (!reason) throw new Error("Bad request");
    return { ...readAddress(i), reason, details: str(i["details"], 400) } as ChatAddress & {
      reason: string;
      details: string;
    };
  })
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; reason: ChatFail }> => {
    try {
      const uid = await readSession(getCookie(SESSION_COOKIE));
      if (!uid) return fail("login");

      const r = await resolve(uid, data);
      if (isFail(r)) return r;

      // A chat report is pinned to their most recent message, so a moderator can read
      // the thing being complained about rather than take someone's word for it.
      const msg = r.conversationId ? await lastMessageFrom(r.conversationId, r.peerId) : null;
      const target = msg ? { message_id: msg.id, dot_id: null } : { message_id: null, dot_id: r.person.dotId };

      if (target.message_id === null && target.dot_id === null) {
        // Nothing to point at — but blocking them is still the right outcome.
        await addBlock(uid, r.peerId).catch(() => undefined);
        return { ok: true };
      }

      // Don't let one person pile up duplicate open reports about the same message.
      const already = target.message_id ? await openReportOnMessage(uid, target.message_id) : 0;
      if (already === 0) {
        const text = data.details ? `${data.reason} — ${data.details}` : data.reason;
        await insertChatReport({
          reporter_id: uid,
          message_id: target.message_id,
          dot_id: target.dot_id,
          reason: text.slice(0, 500),
        });
      }

      // Reporting always blocks too — nobody should have to report and then keep talking.
      await addBlock(uid, r.peerId).catch(() => undefined);
      return { ok: true };
    } catch (err) {
      return crash(err, "reportChat");
    }
  });
