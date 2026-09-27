/**
 * SERVER ONLY. Database calls for chat.
 *
 * The chat schema itself lives in supabase/migrations/20260924000002_tips_and_chat.sql
 * and is deliberately strict: `send_message(sender, recipient, body)` is the ONLY way a
 * message is ever written. That one function checks the dot, the blocks, the
 * "allow messages" switch and the rate limits, creates the conversation the first time
 * two people talk, and bumps last_message_at — all in a single transaction. So this file
 * does not re-implement any of those rules; it just calls the function and reads rows.
 *
 * Kept apart from supabase-admin.ts only to stop that file growing without end. Same
 * secret-key `rest()` helper, same rule: the browser never talks to the database.
 */
import { countRows, photoOf, rest, type DbUser } from "./supabase-admin";

export type DbConversation = {
  id: string;
  user_a: string;
  user_b: string;
  started_by: string;
  last_message_at: string | null;
  created_at: string;
};

export type DbMessage = {
  id: number;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
  is_hidden: boolean;
};

const CONVO_COLS = "id,user_a,user_b,started_by,last_message_at,created_at";
const MSG_COLS = "id,conversation_id,sender_id,body,created_at,read_at,is_hidden";
const enc = encodeURIComponent;

// ── conversations ─────────────────────────────────────────────────────────────────────────

export async function getConversation(id: string): Promise<DbConversation | null> {
  const rows = await rest<DbConversation[]>(`conversations?id=eq.${enc(id)}&select=${CONVO_COLS}&limit=1`);
  return rows[0] ?? null;
}

/**
 * The pair's conversation, if they have ever spoken. Returns null before the first
 * message — the row is created by send_message, not by opening the chat window, so an
 * empty thread never clutters anyone's inbox.
 */
export async function findConversation(me: string, them: string): Promise<DbConversation | null> {
  const [a, b] = me < them ? [me, them] : [them, me];
  const rows = await rest<DbConversation[]>(
    `conversations?user_a=eq.${enc(a)}&user_b=eq.${enc(b)}&select=${CONVO_COLS}&limit=1`,
  );
  return rows[0] ?? null;
}

/** Every conversation this user is in, newest activity first. */
export async function listConversationsFor(userId: string): Promise<DbConversation[]> {
  const u = enc(userId);
  return rest<DbConversation[]>(
    `conversations?or=(user_a.eq.${u},user_b.eq.${u})&select=${CONVO_COLS}` +
      `&order=last_message_at.desc.nullslast,created_at.desc&limit=100`,
  );
}

// ── sending ───────────────────────────────────────────────────────────────────────────────

/** Error codes send_message() raises, in the order the UI cares about them. */
export const SEND_CODES = [
  "SELF",
  "NEEDS_DOT",
  "NO_RECIPIENT",
  "BLOCKED",
  "NOT_ACCEPTING",
  "RATE_LIMIT",
  "NEW_CHAT_LIMIT",
] as const;
export type SendCode = (typeof SEND_CODES)[number];

/** Pull the code out of the PostgREST error body, e.g. {"message":"NEEDS_DOT",...}. */
export function sendCodeOf(err: unknown): SendCode | null {
  const text = err instanceof Error ? err.message : String(err);
  return SEND_CODES.find((c) => text.includes(c)) ?? null;
}

/**
 * The one write path. Creates the conversation if this is their first message.
 * Throws with one of SEND_CODES in the message when the database says no.
 */
export async function sendMessageRpc(senderId: string, recipientId: string, body: string): Promise<number> {
  const id = await rest<number>("rpc/send_message", {
    method: "POST",
    body: JSON.stringify({ p_sender: senderId, p_recipient: recipientId, p_body: body }),
  });
  return Number(id);
}

// ── reading ───────────────────────────────────────────────────────────────────────────────

/** Oldest → newest, capped. `afterId` fetches only what's new since the last poll. */
export async function listMessages(conversationId: string, afterId?: number): Promise<DbMessage[]> {
  const after = afterId ? `&id=gt.${afterId}` : "";
  const rows = await rest<DbMessage[]>(
    `messages?conversation_id=eq.${enc(conversationId)}${after}&select=${MSG_COLS}&order=id.desc&limit=200`,
  );
  return rows.reverse();
}

export async function lastMessageOf(conversationId: string): Promise<DbMessage | null> {
  const rows = await rest<DbMessage[]>(
    `messages?conversation_id=eq.${enc(conversationId)}&select=${MSG_COLS}&order=id.desc&limit=1`,
  );
  return rows[0] ?? null;
}

/** The other person's most recent message — what a report is actually attached to. */
export async function lastMessageFrom(conversationId: string, senderId: string): Promise<DbMessage | null> {
  const rows = await rest<DbMessage[]>(
    `messages?conversation_id=eq.${enc(conversationId)}&sender_id=eq.${enc(senderId)}&select=${MSG_COLS}&order=id.desc&limit=1`,
  );
  return rows[0] ?? null;
}

/** Messages in this conversation the other person sent and this user hasn't read. */
export async function unreadCount(conversationId: string, userId: string): Promise<number> {
  return countRows(
    `messages?conversation_id=eq.${enc(conversationId)}&sender_id=neq.${enc(userId)}&read_at=is.null&is_hidden=eq.false`,
  );
}

/** Across every conversation — for the badge in the header. */
export async function totalUnreadFor(userId: string, conversationIds: string[]): Promise<number> {
  if (conversationIds.length === 0) return 0;
  const list = conversationIds.map((id) => `"${id}"`).join(",");
  return countRows(
    `messages?conversation_id=in.(${enc(list)})&sender_id=neq.${enc(userId)}&read_at=is.null&is_hidden=eq.false`,
  );
}

export async function markRead(conversationId: string, readerId: string): Promise<void> {
  await rest(
    `messages?conversation_id=eq.${enc(conversationId)}&sender_id=neq.${enc(readerId)}&read_at=is.null`,
    { method: "PATCH", prefer: "return=minimal", body: JSON.stringify({ read_at: new Date().toISOString() }) },
  );
}

// ── blocks (table: user_blocks) ───────────────────────────────────────────────────────────

/** True if EITHER of them has blocked the other — chat needs both sides clear. */
export async function isBlockedEitherWay(a: string, b: string): Promise<boolean> {
  const rows = await rest<{ blocker_id: string }[]>(
    `user_blocks?or=(and(blocker_id.eq.${enc(a)},blocked_id.eq.${enc(b)}),and(blocker_id.eq.${enc(b)},blocked_id.eq.${enc(a)}))` +
      `&select=blocker_id&limit=1`,
  );
  return rows.length > 0;
}

export async function addBlock(blockerId: string, blockedId: string): Promise<void> {
  await rest("user_blocks", {
    method: "POST",
    prefer: "resolution=ignore-duplicates,return=minimal",
    body: JSON.stringify({ blocker_id: blockerId, blocked_id: blockedId }),
  });
}

export async function removeBlock(blockerId: string, blockedId: string): Promise<void> {
  await rest(`user_blocks?blocker_id=eq.${enc(blockerId)}&blocked_id=eq.${enc(blockedId)}`, {
    method: "DELETE",
    prefer: "return=minimal",
  });
}

export async function hasBlocked(blockerId: string, blockedId: string): Promise<boolean> {
  const rows = await rest<{ blocker_id: string }[]>(
    `user_blocks?blocker_id=eq.${enc(blockerId)}&blocked_id=eq.${enc(blockedId)}&select=blocker_id&limit=1`,
  );
  return rows.length > 0;
}

// ── reports (the same `reports` table as dot reports; message_id marks a chat one) ─────────

export async function insertChatReport(r: {
  reporter_id: string;
  message_id: number | null;
  dot_id: number | null;
  reason: string;
}): Promise<void> {
  await rest("reports", {
    method: "POST",
    prefer: "resolution=ignore-duplicates,return=minimal",
    body: JSON.stringify(r),
  });
}

/** Has this person already reported that message and had it left open? */
export async function openReportOnMessage(reporterId: string, messageId: number): Promise<number> {
  return countRows(`reports?reporter_id=eq.${enc(reporterId)}&message_id=eq.${messageId}&status=eq.open`);
}

// ── people ────────────────────────────────────────────────────────────────────────────────

export type DotOwner = { dotId: number; userId: string; name: string; city: string; state: string };

/** The person behind a dot — used when someone taps "Message" on the map. */
export async function dotOwner(dotId: number): Promise<DotOwner | null> {
  const rows = await rest<
    { id: number; user_id: string; display_name: string; city: string; state: string; is_hidden: boolean }[]
  >(`dots?id=eq.${dotId}&select=id,user_id,display_name,city,state,is_hidden&limit=1`);
  const d = rows[0];
  if (!d || d.is_hidden) return null;
  return { dotId: d.id, userId: d.user_id, name: d.display_name, city: d.city, state: d.state };
}

export type PublicPerson = {
  name: string;
  dotId: number | null;
  city: string;
  state: string;
  /** their dot's note, unless they hid it or it was rejected */
  note: string | null;
  /** their photo, unless they hid or removed it */
  photo: string | null;
};

type Prefs = Pick<DbUser, "avatar_url" | "custom_avatar_url" | "photo_removed" | "hide_photo" | "hide_note">;
const PREF_COLS = "avatar_url,custom_avatar_url,photo_removed,hide_photo,hide_note";

/** The other person in a conversation, exactly as their dot card shows them (never their email). */
export async function publicUser(userId: string): Promise<PublicPerson | null> {
  const rows = await rest<
    { id: number; display_name: string; city: string; state: string; note: string | null; note_status: string; u: Prefs | null }[]
  >(
    `dots?user_id=eq.${enc(userId)}&is_hidden=eq.false` +
      `&select=id,display_name,city,state,note,note_status,u:users(${PREF_COLS})&order=id.desc&limit=1`,
  );
  const d = rows[0];
  if (d) {
    return {
      name: d.display_name,
      dotId: d.id,
      city: d.city,
      state: d.state,
      note: d.note && d.note_status !== "rejected" && !d.u?.hide_note ? d.note : null,
      photo: d.u && !d.u.hide_photo ? photoOf(d.u) : null,
    };
  }
  const u = await rest<({ display_name: string } & Prefs)[]>(
    `users?id=eq.${enc(userId)}&select=display_name,${PREF_COLS}&limit=1`,
  );
  const x = u[0];
  return x
    ? { name: x.display_name, dotId: null, city: "", state: "", note: null, photo: x.hide_photo ? null : photoOf(x) }
    : null;
}

/** The recipient's "allow messages" switch — checked before we even open the compose box. */
export async function allowsMessages(userId: string): Promise<boolean> {
  const rows = await rest<{ allow_messages: boolean }[]>(
    `users?id=eq.${enc(userId)}&select=allow_messages&limit=1`,
  );
  return rows[0]?.allow_messages !== false;
}
