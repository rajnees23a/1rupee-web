import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  adminAllDots,
  adminDeleteDots,
  adminDeleteUsers,
  adminUsers,
  type AdminDotRow,
  type AdminUserRow,
  type DeleteReport,
} from "@/lib/admin.functions";
import { formatIN } from "@/lib/demo-feed";

/**
 * Admin → "Users" and "Dots" tabs.
 * Pick one, several, or everything shown; write one reason; delete. The same reason is
 * logged and emailed to every person affected.
 */

function when(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** Search + select-all + reason + two-step delete, shared by both lists. */
function Selector<T>({
  rows,
  idOf,
  match,
  render,
  noun,
  consequence,
  mail,
  onDelete,
}: {
  rows: T[] | null;
  idOf: (r: T) => string;
  match: (r: T, q: string) => boolean;
  render: (r: T) => ReactNode;
  noun: [string, string];
  consequence: string;
  mail: boolean;
  onDelete: (ids: string[], reason: string) => Promise<DeleteReport | null>;
}) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (rows ?? []).filter((r) => !t || match(r, t));
  }, [rows, q, match]);

  // Anything that disappeared from the list can't stay selected.
  // (depends on rows only; returning the same Set when nothing changed avoids a render loop)
  useEffect(() => {
    if (!rows) return;
    const alive = new Set(rows.map(idOf));
    setPicked((p) => {
      const kept = [...p].filter((id) => alive.has(id));
      return kept.length === p.size ? p : new Set(kept);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const allShown = shown.length > 0 && shown.every((r) => picked.has(idOf(r)));
  const toggleAll = () =>
    setPicked((p) => {
      const n = new Set(p);
      if (allShown) shown.forEach((r) => n.delete(idOf(r)));
      else shown.forEach((r) => n.add(idOf(r)));
      return n;
    });
  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const count = picked.size;
  const label = count === 1 ? noun[0] : noun[1];

  const run = async () => {
    setBusy(true);
    setResult(null);
    const r = await onDelete([...picked], reason.trim());
    setBusy(false);
    setConfirm(false);
    if (!r) return setResult("Something went wrong — nothing may have been deleted. Refresh and check.");
    setPicked(new Set());
    setReason("");
    setResult(
      `Deleted ${r.deleted} ${r.deleted === 1 ? noun[0] : noun[1]}.` +
        (r.failed ? ` ${r.failed} could not be deleted.` : "") +
        (r.mail ? ` ${r.emailed} email${r.emailed === 1 ? "" : "s"} sent.` : " No emails sent (email isn't set up yet)."),
    );
  };

  if (rows === null) return <p className="mt-6 text-center text-sm text-muted-foreground">Loading…</p>;

  return (
    <section className="mt-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, email, city, state or #"
          className="glass-card min-w-0 flex-1 rounded-full px-4 py-2 text-sm outline-none"
        />
        <button onClick={toggleAll} disabled={!shown.length} className="rounded-full bg-secondary px-3 py-2 text-xs font-semibold disabled:opacity-40">
          {allShown ? "Unselect all" : `Select all (${shown.length})`}
        </button>
      </div>

      {!mail && (
        <p className="mt-2 text-[0.7rem] text-muted-foreground">
          Email isn&apos;t set up yet (RESEND_API_KEY), so deletes won&apos;t be announced by email.
        </p>
      )}

      <ul className="mt-3 max-h-[55dvh] space-y-1.5 overflow-y-auto pr-1">
        {!shown.length && <li className="py-8 text-center text-sm text-muted-foreground">Nothing here.</li>}
        {shown.map((r) => {
          const id = idOf(r);
          const on = picked.has(id);
          return (
            <li key={id}>
              <label
                className={`flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 text-sm transition-colors ${
                  on ? "bg-destructive/10 ring-1 ring-destructive/50" : "glass-card hover:bg-secondary"
                }`}
              >
                <input type="checkbox" checked={on} onChange={() => toggle(id)} className="size-4 shrink-0 accent-[rgb(255,110,140)]" />
                <div className="min-w-0 flex-1">{render(r)}</div>
              </label>
            </li>
          );
        })}
      </ul>

      {count > 0 && (
        <div className="glass-card sticky bottom-3 mt-3 rounded-3xl p-4">
          <p className="text-sm font-semibold">
            {count} {label} selected
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">{consequence}</p>
          <textarea
            value={reason}
            onChange={(e) => {
              setReason(e.target.value.slice(0, 500));
              setConfirm(false);
            }}
            rows={2}
            placeholder={`Reason (sent to ${count === 1 ? "them" : "all of them"})`}
            className="mt-3 w-full resize-none rounded-2xl bg-background/60 px-3 py-2 text-sm outline-none ring-1 ring-border focus:ring-primary"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {!confirm ? (
              <button
                disabled={!reason.trim() || busy}
                onClick={() => setConfirm(true)}
                className="rounded-full bg-destructive/15 px-4 py-2 text-xs font-bold text-destructive disabled:opacity-40"
              >
                Delete {count} {label}
              </button>
            ) : (
              <>
                <button
                  disabled={busy}
                  onClick={() => void run()}
                  className="rounded-full bg-destructive px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  {busy ? "Deleting…" : `Yes, delete ${count} — can't be undone`}
                </button>
                <button disabled={busy} onClick={() => setConfirm(false)} className="rounded-full px-3 py-2 text-xs font-semibold text-muted-foreground">
                  Cancel
                </button>
              </>
            )}
            <button onClick={() => setPicked(new Set())} className="ml-auto text-xs text-muted-foreground hover:text-foreground">
              Clear selection
            </button>
          </div>
        </div>
      )}
      {result && <p className="mt-3 rounded-2xl bg-secondary/60 px-4 py-3 text-xs">{result}</p>}
    </section>
  );
}

function Avatar({ src, name }: { src: string | null; name: string }) {
  const [ok, setOk] = useState(true);
  return src && ok ? (
    <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setOk(false)} className="size-9 shrink-0 rounded-full object-cover" />
  ) : (
    <span className="gradient-hot font-display grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold text-primary-foreground">
      {(name || "?").trim().charAt(0).toUpperCase()}
    </span>
  );
}

export function UsersPanel({ onChanged }: { onChanged: () => void }) {
  const [rows, setRows] = useState<AdminUserRow[] | null>(null);
  const [mail, setMail] = useState(true);
  const load = useCallback(async () => {
    const r = await adminUsers().catch(() => null);
    if (r?.ok) {
      setRows(r.data);
      setMail(r.mail);
    } else setRows([]);
  }, []);
  useEffect(() => void load(), [load]);

  return (
    <Selector
      rows={rows}
      idOf={(u) => u.id}
      noun={["account", "accounts"]}
      consequence="Deletes the account, its dot, its chats and its reports. They can sign up again later."
      mail={mail}
      match={(u, t) =>
        `${u.display_name} ${u.full_name} ${u.email} ${u.dots.map((d) => `${d.city} ${d.state} #${d.id}`).join(" ")}`
          .toLowerCase()
          .includes(t)
      }
      render={(u) => (
        <div className="flex items-center gap-3">
          <Avatar src={u.custom_avatar_url || u.avatar_url} name={u.display_name} />
          <div className="min-w-0">
            <p className="truncate font-semibold">
              {u.full_name || u.display_name}
              {u.is_banned && <span className="ml-2 rounded bg-destructive/20 px-1.5 text-[0.65rem] text-destructive">banned</span>}
            </p>
            <p className="truncate text-xs text-muted-foreground">{u.email}</p>
            <p className="truncate text-[0.7rem] text-muted-foreground">
              {u.dots.length
                ? u.dots.map((d) => `Dot #${formatIN(d.id)} · ${d.city}, ${d.state}`).join(" · ")
                : "No dot yet"}{" "}
              · joined {when(u.created_at)}
            </p>
          </div>
        </div>
      )}
      onDelete={async (ids, reason) => {
        const r = await adminDeleteUsers({ data: { ids, reason } }).catch(() => null);
        await load();
        onChanged();
        return r?.ok ? r : null;
      }}
    />
  );
}

export function DotsPanel({ onChanged }: { onChanged: () => void }) {
  const [rows, setRows] = useState<AdminDotRow[] | null>(null);
  const [mail, setMail] = useState(true);
  const load = useCallback(async () => {
    const r = await adminAllDots().catch(() => null);
    if (r?.ok) {
      setRows(r.data);
      setMail(r.mail);
    } else setRows([]);
  }, []);
  useEffect(() => void load(), [load]);

  return (
    <Selector
      rows={rows}
      idOf={(d) => String(d.id)}
      noun={["dot", "dots"]}
      consequence="Only the dot goes. The account stays, and they can light a new dot."
      mail={mail}
      match={(d, t) =>
        `#${d.id} ${d.display_name} ${d.owner?.full_name ?? ""} ${d.owner?.email ?? ""} ${d.city} ${d.state} ${d.note ?? ""}`
          .toLowerCase()
          .includes(t)
      }
      render={(d) => (
        <div className="min-w-0">
          <p className="truncate font-semibold">
            <span className="text-primary">#{formatIN(d.id)}</span> · {d.owner?.full_name || d.display_name}
            {d.is_hidden && <span className="ml-2 rounded bg-secondary px-1.5 text-[0.65rem] text-muted-foreground">hidden</span>}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            📍 {d.city}, {d.state} · {when(d.created_at)} · {d.owner?.email ?? "—"}
          </p>
          {d.note && <p className="truncate text-xs italic text-muted-foreground">“{d.note}”</p>}
        </div>
      )}
      onDelete={async (ids, reason) => {
        const r = await adminDeleteDots({ data: { ids: ids.map(Number), reason } }).catch(() => null);
        await load();
        onChanged();
        return r?.ok ? r : null;
      }}
    />
  );
}
