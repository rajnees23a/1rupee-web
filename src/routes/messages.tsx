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
import { formatIN } from "@/lib/demo-feed";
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
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}
function clock(at: number) {
  return new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}
function dayLabel(at: number) {
  const d = new Date(at);
  const today = new Date();
  const y = new Date(Date.now() - 86400000);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

// ── avatar + the little profile card on hover / tap ───────────────────────────────────────

function Face({ person, size = "size-10" }: { person: Pick<ChatPerson, "name" | "photo"> | null; size?: string | undefined }) {
  const [ok, setOk] = useState(true);
  useEffect(() => setOk(true), [person?.photo]);
  const letter = (person?.name ?? "?").trim().charAt(0).toUpperCase();
  return person?.photo && ok ? (
    <img
      src={person.photo}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setOk(false)}
      className={`${size} shrink-0 rounded-full object-cover ring-2 ring-primary/40`}
    />
  ) : (
    <span className={`gradient-hot font-display grid ${size} shrink-0 place-items-center rounded-full text-sm font-bold text-primary-foreground`}>
      {letter}
    </span>
  );
}

/**
 * The person's circle. Hover (mouse) or tap it to see who they are — name, place, note —
 * exactly what their dot card on the map shows. Moving away or tapping elsewhere closes it.
 */
function PersonAvatar({ person, size }: { person: ChatPerson | null; size?: string | undefined }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const canHover = typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!person) return <Face person={null} size={size} />;

  return (
    <div
      ref={boxRef}
      className="relative shrink-0"
      onMouseEnter={canHover ? () => setOpen(true) : undefined}
      onMouseLeave={canHover ? () => setOpen(false) : undefined}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        aria-label={`About ${person.name}`}
        aria-expanded={open}
        className="block rounded-full transition-transform active:scale-95"
      >
        <Face person={person} size={size} />
      </button>
      {open && (
        // pt-2 bridges the gap so the card doesn't close while the mouse travels to it
        <div className="absolute top-full left-0 z-40 w-64 pt-2" onClick={(e) => e.stopPropagation()}>
          <div className="glass-card animate-rise-in rounded-2xl p-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <Face person={person} size="size-12" />
              <div className="min-w-0">
                <p className="truncate font-semibold">{person.name}</p>
                {(person.city || person.state) && (
                  <p className="truncate text-xs text-muted-foreground">
                    📍 {[person.city, person.state].filter(Boolean).join(", ")}
                  </p>
                )}
              </div>
            </div>
            {person.note ? (
              <p className="mt-3 rounded-xl bg-background/40 px-3 py-2 text-sm italic [overflow-wrap:anywhere]">“{person.note}”</p>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">No note on their dot.</p>
            )}
            {person.dotId && (
              <a
                href={`/?p=${person.dotId}`}
                className="mt-3 flex items-center justify-between rounded-xl px-1 text-xs font-semibold text-primary hover:underline"
              >
                <span>Dot #{formatIN(person.dotId)}</span>
                <span>See it on the map →</span>
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── page ─────────────────────────────────────────────────────────────────────────────────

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

  const threadOpen = !!(openId || openDot);
  const open = (id: string) => void navigate({ to: "/messages", search: { c: id } });

  return (
    <main className="surface-night flex h-dvh flex-col overflow-hidden">
      <header className="flex shrink-0 items-center gap-3 px-4 py-3 md:px-6">
        <Link to="/" className="flex items-center gap-2">
          <span className="gradient-hot grid size-9 place-items-center rounded-2xl">
            <span className="size-2.5 rounded-full bg-primary-foreground shadow-[0_0_10px_2px_rgba(255,255,255,0.65)]" />
          </span>
          <span className="font-display text-sm font-semibold tracking-tight">{SITE.name}</span>
        </Link>
        <span className="text-muted-foreground/50">/</span>
        <span className="font-display text-sm font-semibold">Messages</span>
        <Link to="/" className="ml-auto rounded-full px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground">
          ← Map
        </Link>
      </header>

      <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 gap-4 md:px-6 md:pb-6">
        {/* Inbox — the whole screen on phones, a left column on laptops */}
        <aside className={`${threadOpen ? "hidden md:flex" : "flex"} min-h-0 w-full flex-col md:w-[340px] md:shrink-0`}>
          <div className="shrink-0 px-4 pb-3 md:px-1">
            <h1 className="font-display text-2xl font-bold md:text-xl">Chats</h1>
            <p className="text-xs text-muted-foreground">People you&apos;ve met on the map</p>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4 md:glass-card md:rounded-3xl md:p-2">
            {rows === null ? (
              <div className="space-y-2 p-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex items-center gap-3 rounded-2xl p-2">
                    <div className="size-11 animate-pulse rounded-full bg-white/10" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-1/2 animate-pulse rounded bg-white/10" />
                      <div className="h-2.5 w-3/4 animate-pulse rounded bg-white/10" />
                    </div>
                  </div>
                ))}
              </div>
            ) : rows.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-4xl">💬</p>
                <p className="font-display mt-3 text-lg font-semibold">No chats yet</p>
                <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">
                  Tap any glowing dot on the map and say hello. That&apos;s the whole trick.
                </p>
                <Link
                  to="/"
                  className="gradient-hot font-display mt-5 inline-block rounded-full px-5 py-3 text-sm font-bold text-primary-foreground"
                >
                  FIND SOMEONE ON THE MAP
                </Link>
              </div>
            ) : (
              <ul className="space-y-0.5">
                {rows.map((r) => {
                  // opened by conversation id, or (a brand-new chat) by the other person's dot
                  const active = r.id === openId || (!openId && !!openDot && r.person.dotId === openDot);
                  return (
                    <li
                      key={r.id}
                      className={`flex items-center gap-3 rounded-2xl px-2.5 py-2 transition-colors ${
                        active ? "bg-primary/12 ring-1 ring-primary/40" : "hover:bg-secondary/60"
                      }`}
                    >
                      <PersonAvatar person={r.person} size="size-11" />
                      <button onClick={() => open(r.id)} className="min-w-0 flex-1 py-0.5 text-left">
                        <span className="flex items-baseline gap-2">
                          <span className={`truncate ${r.unread ? "font-bold" : "font-semibold"}`}>{r.person.name}</span>
                          {r.lastAt && (
                            <span className={`ml-auto shrink-0 text-[0.68rem] ${r.unread ? "font-bold text-primary" : "text-muted-foreground"}`}>
                              {timeAgo(r.lastAt)}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 flex items-center gap-2">
                          <span className={`truncate text-[0.82rem] ${r.unread ? "text-foreground" : "text-muted-foreground"}`}>
                            {r.lastBody}
                          </span>
                          {r.unread > 0 && (
                            <span className="ml-auto grid min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[0.62rem] font-bold text-primary-foreground">
                              {r.unread > 9 ? "9+" : r.unread}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Conversation — full screen on phones, the right panel on laptops */}
        <section
          className={`${threadOpen ? "flex" : "hidden md:flex"} min-h-0 min-w-0 flex-1 flex-col md:glass-card md:overflow-hidden md:rounded-3xl`}
        >
          {threadOpen ? (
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
            <div className="grid flex-1 place-items-center p-8 text-center">
              <div>
                <p className="text-5xl">🪔</p>
                <p className="font-display mt-3 text-lg font-semibold">Pick a chat</p>
                <p className="mt-1 text-sm text-muted-foreground">Or tap a dot on the map to start a new one.</p>
              </div>
            </div>
          )}
        </section>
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
              : "No lamp, no chat! 🪔"}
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
  const [loaded, setLoaded] = useState(false);
  const [blocked, setBlockedState] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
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
      setLoaded(true);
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

  // keep the newest message in view
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, loaded]);

  // grow the text box with what's typed (up to ~5 lines)
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [draft]);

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
    inputRef.current?.focus();
  };

  const toggleBlock = async () => {
    const next = !blocked;
    setMenu(false);
    const r = await setBlocked({ data: { ...addr, blocked: next } }).catch(() => null);
    if (r?.ok) setBlockedState(r.blocked);
  };

  if (error && !person) {
    return (
      <div className="grid flex-1 place-items-center p-8 text-center">
        <div>
          <p className="text-sm text-muted-foreground">{error}</p>
          <button onClick={onBack} className="mt-4 text-sm font-semibold text-primary">
            ← Back to chats
          </button>
        </div>
      </div>
    );
  }

  // messages grouped under a day label
  let lastDay = "";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* header */}
      <div className="flex shrink-0 items-center gap-2.5 border-b border-white/5 px-3 py-2.5 md:px-4">
        <button onClick={onBack} aria-label="Back to chats" className="grid size-9 place-items-center rounded-full hover:bg-secondary md:hidden">
          ←
        </button>
        <PersonAvatar person={person} size="size-10" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold leading-tight">{person?.name ?? "…"}</p>
          {person && (person.city || person.state) && (
            <p className="truncate text-xs text-muted-foreground">📍 {[person.city, person.state].filter(Boolean).join(", ")}</p>
          )}
        </div>
        <div className="relative">
          <button
            onClick={() => setMenu((m) => !m)}
            aria-label="Chat options"
            className="grid size-9 place-items-center rounded-full text-lg text-muted-foreground hover:bg-secondary"
          >
            ⋯
          </button>
          {menu && (
            <>
              <button aria-label="Close menu" onClick={() => setMenu(false)} className="fixed inset-0 z-20 cursor-default" />
              <div className="glass-card absolute top-full right-0 z-30 mt-1 w-44 overflow-hidden rounded-2xl py-1 text-sm shadow-xl">
                <button onClick={() => void toggleBlock()} className="block w-full px-4 py-2.5 text-left hover:bg-secondary">
                  {blocked ? "Unblock" : "🚫 Block"}
                </button>
                <button
                  onClick={() => {
                    setMenu(false);
                    setReporting(true);
                  }}
                  className="block w-full px-4 py-2.5 text-left text-destructive hover:bg-secondary"
                >
                  ⚑ Report
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* messages */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-4 md:px-6">
        {!loaded ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Loading…</p>
        ) : messages.length === 0 ? (
          <div className="grid h-full place-items-center text-center">
            <div>
              <div className="flex justify-center">
                <Face person={person} size="size-16" />
              </div>
              <p className="font-display mt-3 text-lg font-semibold">Say hello to {person?.name ?? "them"} 👋</p>
              {person?.note && <p className="mx-auto mt-1 max-w-xs text-sm italic text-muted-foreground [overflow-wrap:anywhere]">“{person.note}”</p>}
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            {messages.map((m, i) => {
              const day = dayLabel(m.at);
              const showDay = day !== lastDay;
              lastDay = day;
              const nextSame = messages[i + 1]?.mine === m.mine;
              return (
                <div key={m.id}>
                  {showDay && (
                    <p className="my-3 text-center text-[0.65rem] font-semibold tracking-wider text-muted-foreground uppercase">{day}</p>
                  )}
                  <div className={`flex ${m.mine ? "justify-end" : "justify-start"} ${nextSame ? "" : "mb-2"}`}>
                    <div
                      className={`max-w-[82%] px-3.5 py-2 text-[0.9rem] leading-snug md:max-w-[70%] ${
                        m.mine
                          ? "gradient-hot rounded-2xl rounded-br-md text-primary-foreground"
                          : "rounded-2xl rounded-bl-md bg-secondary/80"
                      }`}
                    >
                      <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</p>
                      <p className={`mt-0.5 text-right text-[0.6rem] ${m.mine ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                        {clock(m.at)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* composer */}
      <div className="shrink-0 border-t border-white/5 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-4">
        {blocked ? (
          <p className="rounded-2xl bg-secondary/60 px-4 py-3 text-center text-sm text-muted-foreground">
            You blocked {person?.name ?? "this person"}. Unblock from the ⋯ menu to talk again.
          </p>
        ) : (
          <>
            {error && <p className="mb-2 text-center text-xs text-destructive">{error}</p>}
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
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
                className="max-h-[132px] min-h-[2.75rem] flex-1 resize-none rounded-3xl bg-secondary/70 px-4 py-3 text-[0.9rem] outline-none focus:ring-1 focus:ring-primary/60"
              />
              <button
                onClick={() => void send()}
                disabled={!draft.trim() || sending}
                className="gradient-hot grid size-11 shrink-0 place-items-center rounded-full text-lg font-bold text-primary-foreground transition-transform active:scale-95 disabled:opacity-40"
                aria-label="Send"
              >
                ↑
              </button>
            </div>
            <p className="mt-1.5 text-center text-[0.62rem] text-muted-foreground">
              Be kind. Never share your address, phone number or bank details.
            </p>
          </>
        )}
      </div>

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
              onChange={(e) => setDetails(e.target.value.slice(0, 400))}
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
