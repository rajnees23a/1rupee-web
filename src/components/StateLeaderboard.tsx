import { useEffect, useState, type KeyboardEvent } from "react";
import { formatIN } from "@/lib/demo-feed";

export type StateRow = { state: string; count: number };

const MEDALS = ["🥇", "🥈", "🥉"];

export function StateLeaderboard({
  rows,
  onHide,
  selected,
  onSelect,
  onHover,
  hideLabel = "Hide ✕",
  defaultExpanded = false,
}: {
  rows: StateRow[];
  onHide: () => void;
  hideLabel?: string;
  defaultExpanded?: boolean;
  selected?: string | null;
  onSelect?: (state: string) => void;
  onHover?: (state: string | null) => void;
}) {
  const rowProps = (state: string) => ({
    role: "button" as const,
    tabIndex: 0,
    title: `Show ${state} on the map`,
    onClick: () => onSelect?.(state),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelect?.(state);
      }
    },
    onMouseEnter: () => onHover?.(state),
    onMouseLeave: () => onHover?.(null),
  });
  // background: selected row glows orange; others get a hover tint (top 3 keep their base tint)
  const sel = (state: string, base = "") =>
    selected === state ? "bg-primary/15 ring-1 ring-primary/70" : `${base} hover:bg-secondary`;
  const [expanded, setExpanded] = useState(defaultExpanded);
  // podium = only states that have actually lit dots (no medals for 0)
  const top = rows.filter((r) => r.count > 0).slice(0, 3);

  // States with no dots yet — a nudge to be the first one there (name rotates every 3s).
  const dark = rows.filter((r) => r.count === 0).map((r) => r.state);
  const [darkIdx, setDarkIdx] = useState(0);
  useEffect(() => {
    if (dark.length < 2) return;
    const t = window.setInterval(() => setDarkIdx((i) => i + 1), 3000);
    return () => window.clearInterval(t);
  }, [dark.length]);
  const darkName = dark.length ? dark[darkIdx % dark.length] : null;

  return (
    <div className="glass-card rounded-3xl p-3">
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="text-[0.62rem] font-bold tracking-[0.25em] text-muted-foreground">
          WHO'S LIGHTING UP?
        </span>
        <button
          onClick={onHide}
          aria-label={hideLabel.startsWith("Close") ? "Close" : "Hide who's lighting up"}
          className="rounded-full px-2 py-0.5 text-[0.65rem] font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          {hideLabel}
        </button>
      </div>
      <div className="mb-1 flex justify-between px-3 text-[0.62rem] font-semibold tracking-wider text-muted-foreground">
        <span>STATE</span>
        <span>DOTS LIT</span>
      </div>

      {!expanded ? (
        <ol className="space-y-1.5">
          {top.map((r, i) => (
            <li
              key={r.state}
              {...rowProps(r.state)}
              className={`flex cursor-pointer items-center gap-2 rounded-2xl px-3 py-2 text-xs transition-colors ${sel(r.state, "bg-secondary/50")}`}
            >
              <span className="w-7 shrink-0 text-center text-xl leading-none" aria-label={`Rank ${i + 1}`}>
                {MEDALS[i]}
              </span>
              <span className="min-w-0 flex-1 truncate font-semibold">{r.state}</span>
              <span className="shrink-0 text-sm font-bold text-primary tabular-nums">{formatIN(r.count)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <ol className="max-h-[55dvh] space-y-1 overflow-y-auto md:max-h-64 overscroll-contain pr-1 [scrollbar-width:thin]">
          {rows.map((r, i) => (
            <li
              key={r.state}
              {...rowProps(r.state)}
              className={`flex cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs transition-colors ${sel(
                r.state,
                i < 3 && r.count > 0 ? "bg-secondary/50" : "",
              )}`}
            >
              <span
                className={`w-6 shrink-0 text-center font-semibold text-muted-foreground ${
                  i < 3 && r.count > 0 ? "text-base leading-none" : ""
                }`}
              >
                {i < 3 && r.count > 0 ? MEDALS[i] : r.count > 0 ? i + 1 : "–"}
              </span>
              <span className="min-w-0 flex-1 truncate">{r.state}</span>
              {r.count ? (
                <span className="shrink-0 font-semibold text-primary tabular-nums">{formatIN(r.count)}</span>
              ) : (
                <span className="shrink-0 text-[0.65rem] font-semibold text-accent-lime">Up for grabs ✨</span>
              )}
            </li>
          ))}
        </ol>
      )}

      {!expanded && darkName && (
        <button
          type="button"
          onClick={() => onSelect?.(darkName)}
          onMouseEnter={() => onHover?.(darkName)}
          onMouseLeave={() => onHover?.(null)}
          title={`Show ${darkName} on the map`}
          className="mt-2 flex w-full items-center gap-2 rounded-2xl border border-dashed border-accent-lime/40 px-3 py-2 text-left text-[0.7rem] transition-colors hover:bg-secondary"
        >
          <span className="text-sm leading-none">🌑</span>
          <span className="min-w-0 flex-1">
            <span className="text-muted-foreground">
              {dark.length} {dark.length === 1 ? "state waiting for its" : "states waiting for their"} first dot 👀 ·{" "}
            </span>
            <span key={darkName} className="animate-rise-in inline-block font-semibold text-accent-lime">
              {darkName}, you up? 👋
            </span>
          </span>
        </button>
      )}

      <button
        onClick={() => setExpanded((v) => !v)}
        className="mt-2 w-full rounded-full py-1.5 text-[0.7rem] font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
      >
        {expanded ? "Show less ▲" : `More · all ${rows.length} states ▼`}
      </button>
    </div>
  );
}
