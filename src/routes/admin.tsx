import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { DotsPanel, UsersPanel } from "@/components/AdminPeople";
import {
  adminFindDot,
  adminModerateDot,
  adminOverview,
  adminPayments,
  adminPendingNotes,
  adminChatReports,
  adminChatThread,
  adminHideMessage,
  adminReports,
  adminResolveChatReport,
  adminResolveReport,
  type AdminChatMessage,
  type AdminChatReport,
  type AdminDot,
  type AdminOverview,
  type AdminPayment,
  type AdminReport,
} from "@/lib/admin.functions";
import { formatIN } from "@/lib/demo-feed";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [{ title: "Admin — Ek Diya" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: Admin,
});

type Tab = "notes" | "reports" | "chats" | "users" | "dots" | "payments" | "find";
type Gate = "loading" | "login" | "not_admin" | "error" | "ok";

function ago(iso: string | null) {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function Admin() {
  const [gate, setGate] = useState<Gate>("loading");
  const [ov, setOv] = useState<AdminOverview | null>(null);
  const [tab, setTab] = useState<Tab>("notes");
  const [notes, setNotes] = useState<AdminDot[]>([]);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [chatReports, setChatReports] = useState<AdminChatReport[]>([]);
  const [thread, setThread] = useState<{ id: number; rows: AdminChatMessage[] } | null>(null);
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const o = await adminOverview().catch(() => null);
    if (!o) return setGate("error");
    if (!o.ok) return setGate(o.reason === "login" ? "login" : o.reason === "not_admin" ? "not_admin" : "error");
    setOv(o.data);
    setGate("ok");
    const [n, r, p, cr] = await Promise.all([
      adminPendingNotes(),
      adminReports(),
      adminPayments(),
      adminChatReports(),
    ]);
    if (n.ok) setNotes(n.data);
    if (r.ok) setReports(r.data);
    if (p.ok) setPayments(p.data);
    if (cr.ok) setChatReports(cr.data);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const moderate = async (id: number, action: "approve" | "reject" | "hide" | "unhide") => {
    setBusy(`${action}-${id}`);
    await adminModerateDot({ data: { id, action } }).catch(() => undefined);
    setBusy(null);
    await refresh();
  };
  const resolve = async (reportId: number, outcome: "dismissed" | "actioned", dot?: { id: number; action: "hide" | "reject" }) => {
    setBusy(`r-${reportId}`);
    if (dot) await adminModerateDot({ data: { id: dot.id, action: dot.action } }).catch(() => undefined);
    await adminResolveReport({ data: { id: reportId, outcome } }).catch(() => undefined);
    setBusy(null);
    await refresh();
  };

  return (
    <main className="min-h-dvh bg-background px-4 py-6 text-foreground">
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center justify-between">
          <a href="/" className="flex items-center gap-2">
            <span className="gradient-hot grid size-9 place-items-center rounded-2xl">
              <span className="size-2.5 rounded-full bg-primary-foreground" />
            </span>
            <span className="font-display text-sm font-semibold">Ek Diya · Admin</span>
          </a>
          {gate === "ok" && (
            <button onClick={() => void refresh()} className="rounded-full px-3 py-1 text-xs font-semibold text-muted-foreground hover:bg-secondary">
              ↻ Refresh
            </button>
          )}
        </header>

        {gate === "loading" && <p className="mt-16 text-center text-sm text-muted-foreground">Checking access…</p>}

        {gate === "login" && (
          <div className="glass-card mx-auto mt-16 max-w-sm rounded-3xl p-6 text-center">
            <p className="font-display text-xl font-bold">Admin sign-in</p>
            <p className="mt-1 mb-5 text-sm text-muted-foreground">Only the owner's Google account can open this page.</p>
            <GoogleSignInButton onSignedIn={() => void refresh()} />
          </div>
        )}

        {gate === "not_admin" && (
          <p className="mt-16 text-center text-sm text-muted-foreground">This account isn't an admin.</p>
        )}
        {gate === "error" && (
          <p className="mt-16 text-center text-sm text-destructive">Couldn't reach the server. Try refresh.</p>
        )}

        {gate === "ok" && ov && (
          <>
            <section className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="Dots lit" value={ov.dots} />
              <Stat label="Dots today" value={ov.paidToday} />
              <Stat label="Dots total" value={ov.paidTotal} />
              <Stat label="Users" value={ov.users} />
              <Stat label="Notes to review" value={ov.pendingNotes} hot={ov.pendingNotes > 0} />
              <Stat label="Open reports" value={ov.openReports} hot={ov.openReports > 0} />
              <Stat label="Chat reports" value={ov.openChatReports} hot={ov.openChatReports > 0} />
              <Stat label="Hidden dots" value={ov.hiddenDots} />
            </section>

            <nav className="mt-6 flex gap-1 overflow-x-auto rounded-full bg-secondary/40 p-1 text-xs font-semibold">
              {(
                [
                  ["notes", `Notes (${ov.pendingNotes})`],
                  ["reports", `Reports (${ov.openReports})`],
                  ["chats", `Chats (${ov.openChatReports})`],
                  ["users", `Users (${ov.users})`],
                  ["dots", `Dots (${ov.dots})`],
                  ["payments", "Payments"],
                  ["find", "Find a dot"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setTab(k)}
                  className={`shrink-0 rounded-full px-4 py-2 transition-colors ${tab === k ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {label}
                </button>
              ))}
            </nav>

            {tab === "users" && <UsersPanel onChanged={() => void refresh()} />}
            {tab === "dots" && <DotsPanel onChanged={() => void refresh()} />}

            {tab === "notes" && (
              <section className="mt-4 space-y-2">
                {!notes.length && <Empty text="No notes waiting. 🎉" />}
                {notes.map((d) => (
                  <DotCard key={d.id} d={d}>
                    <Btn tone="good" busy={busy === `approve-${d.id}`} onClick={() => void moderate(d.id, "approve")}>
                      Approve
                    </Btn>
                    <Btn tone="bad" busy={busy === `reject-${d.id}`} onClick={() => void moderate(d.id, "reject")}>
                      Reject note
                    </Btn>
                    <Btn busy={busy === `hide-${d.id}`} onClick={() => void moderate(d.id, "hide")}>
                      Hide dot
                    </Btn>
                  </DotCard>
                ))}
              </section>
            )}

            {tab === "reports" && (
              <section className="mt-4 space-y-2">
                {!reports.length && <Empty text="No open reports." />}
                {reports.map((r) => (
                  <div key={r.id} className="glass-card rounded-2xl p-3">
                    <p className="text-xs font-semibold text-destructive">⚑ {r.reason}</p>
                    <p className="text-[0.7rem] text-muted-foreground">reported {ago(r.created_at)}</p>
                    {r.dot ? (
                      <DotCard d={r.dot} flat>
                        {r.dot.note && r.dot.note_status !== "rejected" && (
                          <Btn tone="bad" busy={busy === `r-${r.id}`} onClick={() => void resolve(r.id, "actioned", { id: r.dot!.id, action: "reject" })}>
                            Reject note
                          </Btn>
                        )}
                        {!r.dot.is_hidden && (
                          <Btn tone="bad" busy={busy === `r-${r.id}`} onClick={() => void resolve(r.id, "actioned", { id: r.dot!.id, action: "hide" })}>
                            Hide dot
                          </Btn>
                        )}
                        <Btn busy={busy === `r-${r.id}`} onClick={() => void resolve(r.id, "dismissed")}>
                          Dismiss
                        </Btn>
                      </DotCard>
                    ) : (
                      <Btn onClick={() => void resolve(r.id, "dismissed")}>Dismiss</Btn>
                    )}
                  </div>
                ))}
              </section>
            )}

            {tab === "chats" && (
              <section className="mt-4 space-y-2">
                {!chatReports.length && <Empty text="No chat reports. 🎉" />}
                {chatReports.map((r) => (
                  <article key={r.id} className="glass-card rounded-2xl p-4">
                    <p className="text-sm font-semibold">{r.reason}</p>
                    {r.details && <p className="mt-1 text-xs text-muted-foreground">“{r.details}”</p>}
                    <p className="mt-1 text-[0.7rem] text-muted-foreground">
                      reported user <code className="break-all">{r.reported_id.slice(0, 8)}…</code> ·{" "}
                      {new Date(r.created_at).toLocaleString("en-IN")}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                      {r.conversation_id && (
                        <button
                          onClick={async () => {
                            if (thread?.id === r.id) return setThread(null);
                            const t = await adminChatThread({
                              data: { conversationId: r.conversation_id! },
                            }).catch(() => null);
                            if (t?.ok) setThread({ id: r.id, rows: t.data });
                          }}
                          className="rounded-full bg-secondary px-3 py-1.5"
                        >
                          {thread?.id === r.id ? "Hide chat" : "Read chat"}
                        </button>
                      )}
                      <button
                        disabled={busy === `cr-${r.id}`}
                        onClick={async () => {
                          setBusy(`cr-${r.id}`);
                          await adminResolveChatReport({ data: { id: r.id } }).catch(() => undefined);
                          setBusy(null);
                          setThread(null);
                          await refresh();
                        }}
                        className="rounded-full bg-secondary px-3 py-1.5"
                      >
                        Dismiss
                      </button>
                      <button
                        disabled={busy === `cr-${r.id}`}
                        onClick={async () => {
                          setBusy(`cr-${r.id}`);
                          await adminResolveChatReport({ data: { id: r.id, banUser: true } }).catch(() => undefined);
                          setBusy(null);
                          setThread(null);
                          await refresh();
                        }}
                        className="rounded-full bg-destructive/15 px-3 py-1.5 text-destructive"
                      >
                        Ban this user
                      </button>
                    </div>
                    {thread?.id === r.id && (
                      <div className="mt-3 max-h-72 space-y-1 overflow-y-auto rounded-2xl bg-background/40 p-3">
                        {thread.rows.map((m) => (
                          <div key={m.id} className="flex items-start gap-2 text-xs">
                            <span
                              className={`mt-0.5 shrink-0 rounded px-1 font-semibold ${
                                m.sender_id === r.reported_id ? "bg-destructive/20 text-destructive" : "bg-secondary"
                              }`}
                            >
                              {m.sender_id === r.reported_id ? "them" : "reporter"}
                            </span>
                            <span className={`min-w-0 flex-1 break-words ${m.is_hidden ? "line-through opacity-50" : ""}`}>
                              {m.body}
                            </span>
                            <button
                              onClick={async () => {
                                await adminHideMessage({ data: { id: m.id, hidden: !m.is_hidden } }).catch(
                                  () => undefined,
                                );
                                const t = await adminChatThread({
                                  data: { conversationId: r.conversation_id! },
                                }).catch(() => null);
                                if (t?.ok) setThread({ id: r.id, rows: t.data });
                              }}
                              className="shrink-0 text-[0.65rem] text-muted-foreground hover:text-foreground"
                            >
                              {m.is_hidden ? "unhide" : "hide"}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </section>
            )}

            {tab === "payments" && (
              <section className="glass-card mt-4 overflow-x-auto rounded-2xl p-2">
                {!payments.length && <Empty text="No payments yet." />}
                {!!payments.length && (
                  <table className="w-full text-left text-xs">
                    <thead className="text-muted-foreground">
                      <tr>
                        <th className="p-2">Dot</th>
                        <th className="p-2">Name</th>
                        <th className="p-2">Place</th>
                        <th className="p-2">Razorpay order</th>
                        <th className="p-2">When</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map((p) => {
                        const dot = Array.isArray(p.dot) ? p.dot[0] : p.dot;
                        return (
                          <tr key={p.razorpay_order_id ?? p.paid_at} className="border-t border-border">
                            <td className="p-2 font-semibold text-primary">{dot ? `#${formatIN(dot.id)}` : "—"}</td>
                            <td className="p-2">{dot?.display_name ?? "—"}</td>
                            <td className="p-2">{p.city}, {p.state}</td>
                            <td className="p-2 font-mono text-[0.65rem] text-muted-foreground">{p.razorpay_order_id}</td>
                            <td className="p-2 text-muted-foreground">{ago(p.paid_at)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </section>
            )}

            {tab === "find" && <FindDot busy={busy} onModerate={moderate} />}
          </>
        )}
      </div>
    </main>
  );
}

function FindDot({ busy, onModerate }: { busy: string | null; onModerate: (id: number, a: "approve" | "reject" | "hide" | "unhide") => Promise<void> }) {
  const [q, setQ] = useState("");
  const [d, setD] = useState<AdminDot | null | undefined>(undefined);
  const search = async () => {
    const id = Number(q.replace(/[^\d]/g, ""));
    const r = await adminFindDot({ data: { id } }).catch(() => null);
    setD(r && r.ok ? r.data : null);
  };
  return (
    <section className="mt-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
        className="flex gap-2"
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          inputMode="numeric"
          placeholder="Dot number, e.g. 1"
          className="min-w-0 flex-1 rounded-full border border-border bg-secondary/40 px-4 py-2.5 text-sm outline-none focus:border-primary"
        />
        <button className="gradient-hot rounded-full px-5 text-sm font-bold text-primary-foreground">Find</button>
      </form>
      {d === null && <Empty text="No dot with that number." />}
      {d && (
        <div className="mt-3">
          <DotCard d={d}>
            {d.note && d.note_status !== "approved" && (
              <Btn tone="good" busy={busy === `approve-${d.id}`} onClick={() => void onModerate(d.id, "approve").then(search)}>
                Approve note
              </Btn>
            )}
            {d.note && d.note_status !== "rejected" && (
              <Btn tone="bad" busy={busy === `reject-${d.id}`} onClick={() => void onModerate(d.id, "reject").then(search)}>
                Reject note
              </Btn>
            )}
            <Btn
              tone={d.is_hidden ? "good" : "bad"}
              busy={busy === `${d.is_hidden ? "unhide" : "hide"}-${d.id}`}
              onClick={() => void onModerate(d.id, d.is_hidden ? "unhide" : "hide").then(search)}
            >
              {d.is_hidden ? "Show dot again" : "Hide dot"}
            </Btn>
          </DotCard>
        </div>
      )}
    </section>
  );
}

function DotCard({ d, children, flat }: { d: AdminDot; children?: ReactNode; flat?: boolean }) {
  return (
    <div className={flat ? "mt-2 rounded-xl bg-secondary/40 p-3" : "glass-card rounded-2xl p-3"}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="text-sm font-semibold">
          <span className="text-primary">#{formatIN(d.id)}</span> {d.display_name}
          <span className="font-normal text-muted-foreground"> · {d.city}, {d.state}</span>
        </p>
        <p className="text-[0.7rem] text-muted-foreground">
          {ago(d.created_at)}
          {d.is_hidden && <span className="ml-2 font-semibold text-destructive">HIDDEN</span>}
          {d.note && <span className="ml-2 uppercase">note: {d.note_status}</span>}
        </p>
      </div>
      {d.note && <p className="mt-2 rounded-xl bg-background/60 px-3 py-2 text-sm">“{d.note}”</p>}
      {children && <div className="mt-2 flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

function Btn({
  children,
  onClick,
  tone,
  busy,
}: {
  children: ReactNode;
  onClick: () => void;
  tone?: "good" | "bad";
  busy?: boolean;
}) {
  const color =
    tone === "good"
      ? "bg-accent-lime/15 text-accent-lime hover:bg-accent-lime/25"
      : tone === "bad"
        ? "bg-destructive/15 text-destructive hover:bg-destructive/25"
        : "bg-secondary text-foreground hover:bg-secondary/70";
  return (
    <button
      onClick={onClick}
      disabled={busy}
      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${color}`}
    >
      {busy ? "…" : children}
    </button>
  );
}

function Stat({ label, value, sub, hot }: { label: string; value: number; sub?: string; hot?: boolean }) {
  return (
    <div className={`glass-card rounded-2xl px-3 py-3 ${hot ? "ring-1 ring-primary/60" : ""}`}>
      <p className="text-[0.62rem] font-bold tracking-[0.15em] text-muted-foreground uppercase">{label}</p>
      <p className={`font-display mt-1 text-2xl font-bold ${hot ? "text-primary" : ""}`}>{formatIN(value)}</p>
      {sub && <p className="text-[0.7rem] text-muted-foreground">{sub}</p>}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="py-8 text-center text-sm text-muted-foreground">{text}</p>;
}
