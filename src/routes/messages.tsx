import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CHAT_REPORT_REASONS,
  getThread,
  listConversations,
  MESSAGE_MAX,
  reportChat,
  sendMessage,
  setBlocked,
  type ChatAddress,
  type ChatMessage,
  type ChatPerson,
  type ConversationRow,
} from "@/lib/chat.functions";
import { SITE } from "@/lib/site-info";

export const Route = createFileRoute("/messages")({
  head: () => ({ meta: [{ title: `Messages — ${SITE.name}` }, { name: "robots", content: "noindex" }] }),
  // ?c= an existing conversation · ?to= a dot whose owner you haven't written to yet
  // (the conversation row is only created by the first message, so a fresh chat has no id).
  validateSearch: (search: Record<string, unknown>) => {
    const to = Number(search["to"]);
    return {
      c: typeof search["c"] === "string" ? search["c"] : undefined,
      to: Number.isInteger(to) && to > 0 ? to : undefined,
    };
  },
  component: Messages,
});

/** New messages arrive by polling — the browser never talks to the database directly. */
const POLL_MS = 5000;

function timeAgo(at: number) {
  const s = Math.max(0, (Date.now() - at) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

function Messages() {
  const navigate = useNavigate();
  const { c: openId, to: openDot } = Route.useSearch();

  const [rows, setRows] = useState<ConversationRow[] | null>(null);
  const [gate, setGate] = useState<null | "login" | "no_dot" | "error">(null);

  const loadInbox = useCallback(async () => {
    const r = await listConversations().catch(() => null);
    if (!r) return setGate("error");
    if (!r.ok) return setGate(r.reason === "login" || r.reason === "no_dot" ? r.reason : "error");
    setGate(null);
    setRows(r.rows);
  }, []);

  useEffect(() => {
    void loadInbox();
    const iv = window.setInterval(() => !document.hidden && void loadInbox(), POLL_MS * 2);
    return () => window.clearInterval(iv);
  }, [loadInbox]);

  if (gate) return <Gate kind={gate} />;

  return (
    <main className="surface-night min-h-dvh px-4 pt-6 pb-16">
      <div className="mx-auto max-w-2xl">
        <Link to="/" className="inline-flex items-center gap-2">
          <span className="gradient-hot grid size-9 place-items-center rounded-2xl">
            <span className="size-2.5 rounded-full bg-primary-foreground shadow-[0_0_10px_2px_rgba(255,255,255,0.65)]" />
          </span>
          <span className="font-display text-sm font-semibold tracking-tight">{SITE.name}</span>
        </Link>

        {openId || openDot ? (
          <Thread
            key={openId ?? `d${openDot}`}
            conversationId={openId}
            dotId={openDot}
            onBack={() => {
              void navigate({ to: "/messages", search: {} });
              void loadInbox();
            }}
          />
        ) : (
          <>
            <h1 className="font-display mt-8 text-3xl font-bold">Messages</h1>
            <p className="mt-1 text-sm text-muted-foreground">People you&apos;ve met on the map.</p>
            {rows === null ? (
              <p className="mt-8 text-sm text-muted-foreground">Loading…</p>
            ) : rows.length === 0 ? (
              <div className="glass-card mt-8 rounded-3xl px-5 py-8 text-center">
                <p className="text-3xl">💬</p>
                <p className="font-display mt-3 text-lg font-semibold">No messages yet</p>
                <p className="mx-auto mt-2 max-w-xs text-sm text-muted-foreground">
                  Tap any glowing dot on the map and say hello. That&apos;s the whole trick.
                </p>
                <Link
                  to="/"
                  className="gradient-hot font-display mt-5 inline-block rounded-full px-5 py-3 text-sm font-bold text-primary-foreground"
                >
                  BACK TO THE MAP
                </Link>
              </div>
            ) : (
              <ul className="mt-6 space-y-2">
                {rows.map((r) => (
                  <li key={r.id}>
                    <button
                      onClick={() => void navigate({ to: "/messages", search: { c: r.id } })}
                      className="glass-card flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors hover:bg-secondary"
                    >
                      <span className="gradient-hot font-display grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold text-primary-foreground">
                        {r.person.name.trim().charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className="truncate font-semibold">{r.person.name}</span>
                          {r.person.city && (
                            <span className="shrink-0 text-[0.7rem] text-muted-foreground">{r.person.city}</span>
                          )}
                          {r.lastAt && (
                            <span className="ml-auto shrink-0 text-[0.7rem] text-muted-foreground">
                              {timeAgo(r.lastAt)}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block truncate text-sm text-muted-foreground">{r.lastBody}</span>
                      </span>
                      {r.unread > 0 && (
                        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-[0.7rem] font-bold text-primary-foreground">
                          {r.unread > 9 ? "9+" : r.unread}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </main>
  );
}

/** Signed out, or signed in without a dot — the same two gates as the map. */
function Gate({ kind }: { kind: "login" | "no_dot" | "error" }) {
  return (
    <main className="surface-night grid min-h-dvh place-items-center px-4">
      <div className="glass-card w-full max-w-sm rounded-4xl px-6 py-8 text-center">
        <p className="text-4xl">{kind === "error" ? "😕" : kind === "login" ? "👋" : "🪔"}</p>
        <h1 className="font-display mt-3 text-xl font-bold">
          {kind === "error"
            ? "Couldn't load your messages"
            : kind === "login"
              ? "Sign in to see your messages"
              : "Light your dot first"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {kind === "error"
            ? "Please try again in a moment."
            : kind === "login"
              ? "Messages live with your account, so you'll need to sign in."
              : "Messaging is for people who are on the map. Light up your dot — it's free and takes 30 seconds."}
        </p>
        <Link
          to="/"
          className="gradient-hot font-display mt-6 inline-block rounded-full px-5 py-3 text-sm font-bold text-primary-foreground"
        >
          {kind === "no_dot" ? "LIGHT UP MY DOT" : "BACK TO THE MAP"}
        </Link>
      </div>
    </main>
  );
}

function Thread({
  conversationId,
  dotId,
  onBack,
}: {
  conversationId: string | undefined;
  dotId: number | undefined;
  onBack: () => void;
}) {
  const [person, setPerson] = useState<ChatPerson | null>(null);
  // Set the moment the first message creates the conversation; after that we address
  // the thread by its id instead of by the dot.
  const [convId, setConvId] = useState<string | null>(conversationId ?? null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [blocked, setBlockedState] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const lastIdRef = useRef(0);
  const convIdRef = useRef<string | null>(conversationId ?? null);

  /** Whichever handle we currently have on this thread — id once it exists, dot before. */
  const addr: ChatAddress = convId ? { conversationId: convId } : { dotId };

  const load = useCallback(
    async (incremental: boolean) => {
      const here: ChatAddress = convIdRef.current ? { conversationId: convIdRef.current } : { dotId };
      const r = await getThread({
        data: { ...here, ...(incremental && lastIdRef.current ? { afterId: lastIdRef.current } : {}) },
      }).catch(() => null);
      if (!r || !r.ok) {
        if (!incremental) setError("Couldn't open this chat.");
        return;
      }
      setPerson(r.person);
      setBlockedState(r.blocked);
      if (r.conversationId) {
        convIdRef.current = r.conversationId;
        setConvId(r.conversationId);
      }
      if (r.messages.length) {
        lastIdRef.current = Math.max(lastIdRef.current, ...r.messages.map((m) => m.id));
        setMessages((prev) => {
          if (!incremental) return r.messages;
          const seen = new Set(prev.map((m) => m.id));
          return [...prev, ...r.messages.filter((m) => !seen.has(m.id))];
        });
      } else if (!incremental) {
        setMessages([]);
      }
    },
    [dotId],
  );

  useEffect(() => {
    lastIdRef.current = 0;
    setMessages([]);
    void load(false);
    const iv = window.setInterval(() => !document.hidden && void load(true), POLL_MS);
    return () => window.clearInterval(iv);
  }, [load]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  const send = async () => {
    const body = draft.trim().slice(0, MESSAGE_MAX);
    if (!body || sending) return;
    setSending(true);
    setError(null);
    const r = await sendMessage({ data: { ...addr, body } }).catch(() => null);
    setSending(false);
    if (!r || !r.ok) {
      setError(
        r?.reason === "blocked"
          ? "You can't send messages in this chat."
          : r?.reason === "not_accepting"
            ? "They've turned messages off."
            : r?.reason === "too_many"
              ? "Slow down a moment — too many messages just now."
              : "Couldn't send that. Try again.",
      );
      return;
    }
    setDraft("");
    if (r.conversationId) {
      convIdRef.current = r.conversationId;
      setConvId(r.conversationId);
    }
    await load(true);
  };

  const toggleBlock = async () => {
    const next = !blocked;
    setMenu(false);
    const r = await setBlocked({ data: { ...addr, blocked: next } }).catch(() => null);
    if (r?.ok) setBlockedState(r.blocked);
  };

  if (error && !person) {
    return (
      <div className="mt-10 text-center">
        <p className="text-sm text-muted-foreground">{error}</p>
        <button onClick={onBack} className="mt-4 text-sm font-semibold text-primary">
          ← Back to messages
        </button>
      </div>
    );
  }

  return (
    <div className="mt-6">
      <div className="flex items-center gap-2">
        <button onClick={onBack} aria-label="Back" className="grid size-9 place-items-center rounded-full hover:bg-secondary">
          ←
        </button>
        <span className="gradient-hot font-display grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold text-primary-foreground">
          {(person?.name ?? "?").trim().charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{person?.name ?? "…"}</span>
          {person?.city && <span className="block truncate text-xs text-muted-foreground">{person.city}</span>}
        </span>
        <div className="relative">
          <button
            onClick={() => setMenu((m) => !m)}
            aria-label="Chat options"
            className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-secondary"
          >
            ⋯
          </button>
          {menu && (
            <div className="glass-card absolute top-full right-0 z-30 mt-1 w-44 overflow-hidden rounded-2xl py-1 text-sm">
              <button onClick={() => void toggleBlock()} className="block w-full px-4 py-2.5 text-left hover:bg-secondary">
                {blocked ? "Unblock" : "Block"}
              </button>
              <button
                onClick={() => {
                  setMenu(false);
                  setReporting(true);
                }}
                className="block w-full px-4 py-2.5 text-left text-destructive hover:bg-secondary"
              >
                Report
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 min-h-[45dvh] space-y-2">
        {messages.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Say hello to {person?.name ?? "them"} 👋
          </p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${
                  m.mine ? "gradient-hot text-primary-foreground" : "glass-card"
                }`}
              >
                <p className="break-words whitespace-pre-wrap">{m.body}</p>
                <p className={`mt-1 text-[0.62rem] ${m.mine ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                  {timeAgo(m.at)}
                </p>
              </div>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      {blocked ? (
        <p className="glass-card mt-4 rounded-2xl px-4 py-3 text-center text-sm text-muted-foreground">
          You blocked {person?.name ?? "this person"}. Unblock from the ⋯ menu to talk again.
        </p>
      ) : (
        <div className="mt-4">
          {error && <p className="mb-2 text-center text-xs text-destructive">{error}</p>}
          <div className="flex items-end gap-2">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, MESSAGE_MAX))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              rows={1}
              placeholder="Write a message…"
              className="glass-card max-h-32 min-h-[2.8rem] flex-1 resize-y rounded-2xl px-4 py-3 text-sm outline-none"
            />
            <button
              onClick={() => void send()}
              disabled={!draft.trim() || sending}
              className="gradient-hot font-display grid size-11 shrink-0 place-items-center rounded-full text-primary-foreground disabled:opacity-40"
              aria-label="Send"
            >
              ↑
            </button>
          </div>
          <p className="mt-2 text-center text-[0.65rem] text-muted-foreground">
            Be kind. Never share your address, phone number or bank details.
          </p>
        </div>
      )}

      {reporting && (
        <ReportSheet
          name={person?.name ?? "this person"}
          done={reported}
          onClose={() => {
            setReporting(false);
            if (reported) {
              setReported(false);
              setBlockedState(true);
            }
          }}
          onSubmit={async (reason, details) => {
            const r = await reportChat({ data: { ...addr, reason, details } }).catch(() => null);
            if (r?.ok) setReported(true);
            return !!r?.ok;
          }}
        />
      )}
    </div>
  );
}

function ReportSheet({
  name,
  done,
  onClose,
  onSubmit,
}: {
  name: string;
  done: boolean;
  onClose: () => void;
  onSubmit: (reason: string, details: string) => Promise<boolean>;
}) {
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-label="Report">
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-background/70 backdrop-blur-sm" />
      <div className="animate-sheet-up glass-card relative w-full max-w-sm rounded-t-4xl px-6 pt-5 pb-7 sm:rounded-4xl">
        {done ? (
          <div className="text-center">
            <p className="text-4xl">✅</p>
            <h2 className="font-display mt-2 text-xl font-bold">Thanks — we&apos;ll look at it</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              We&apos;ve also blocked {name} for you, so they can&apos;t message you again.
            </p>
            <button onClick={onClose} className="gradient-hot font-display mt-5 w-full rounded-full py-3 text-sm font-bold text-primary-foreground">
              DONE
            </button>
          </div>
        ) : (
          <>
            <h2 className="font-display text-xl font-bold">Report {name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">Reporting also blocks them.</p>
            <div className="mt-4 space-y-2">
              {CHAT_REPORT_REASONS.map((r) => (
                <button
                  key={r}
                  onClick={() => setReason(r)}
                  className={`block w-full rounded-2xl px-4 py-2.5 text-left text-sm transition-colors ${
                    reason === r ? "bg-primary/15 ring-1 ring-primary/70" : "glass-card hover:bg-secondary"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value.slice(0, 500))}
              rows={2}
              placeholder="Anything else we should know? (optional)"
              className="glass-card mt-3 w-full resize-none rounded-2xl px-4 py-3 text-sm outline-none"
            />
            <button
              disabled={!reason || busy}
              onClick={async () => {
                if (!reason) return;
                setBusy(true);
                await onSubmit(reason, details);
                setBusy(false);
              }}
              className="gradient-hot font-display mt-4 w-full rounded-full py-3.5 text-sm font-bold text-primary-foreground disabled:opacity-40"
            >
              {busy ? "SENDING…" : "SEND REPORT"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
