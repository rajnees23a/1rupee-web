import { useEffect, useState } from "react";
import { formatIN } from "@/lib/demo-feed";
import { stateNews, type Headline } from "@/lib/news.functions";
import { STATE_FACTS } from "@/lib/state-facts";

/**
 * The Explore India card: which state we're over, how many dots it has, one fun fact,
 * and the latest headline — plus Prev / Next and a progress bar for the auto-advance.
 */

// Headlines are shared across cards and re-visits so each state is fetched once per visit.
const newsCache = new Map<string, Promise<Headline[]>>();
export function loadNews(state: string): Promise<Headline[]> {
  let p = newsCache.get(state);
  if (!p) {
    p = stateNews({ data: { state } }).catch(() => [] as Headline[]);
    newsCache.set(state, p);
  }
  return p;
}

function ago(at: number) {
  if (!at) return "";
  const s = Math.max(0, (Date.now() - at) / 1000);
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function TourCard({
  state,
  count,
  index,
  total,
  durationMs,
  paused,
  onPrev,
  onNext,
  onStop,
}: {
  state: string;
  count: number;
  index: number;
  total: number;
  durationMs: number;
  /** the visitor is hovering/touching the card — hold the auto-advance */
  paused: boolean;
  onPrev: () => void;
  onNext: () => void;
  onStop: () => void;
}) {
  const [news, setNews] = useState<Headline[] | null>(null);

  useEffect(() => {
    let live = true;
    setNews(null);
    void loadNews(state).then((n) => live && setNews(n));
    return () => {
      live = false;
    };
  }, [state]);

  const fact = STATE_FACTS[state];
  const top = news?.[0];

  return (
    <div className="glass-card animate-rise-in pointer-events-auto relative w-full max-w-[380px] overflow-hidden rounded-3xl px-4 pt-3.5 pb-3 text-left shadow-2xl">
      {/* progress to the next state */}
      <div className="absolute inset-x-0 top-0 h-[3px] bg-white/5">
        <div
          key={`${state}-${paused ? "p" : "r"}`}
          className="gradient-hot h-full origin-left"
          style={paused ? { transform: "scaleX(0)" } : { animation: `tour-progress ${durationMs}ms linear forwards` }}
        />
      </div>

      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[0.62rem] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
            Exploring India · {index + 1}/{total}
          </p>
          <h3 className="font-display mt-0.5 truncate text-lg leading-tight font-bold sm:text-xl">{state}</h3>
        </div>
        <span className="mt-1 shrink-0 rounded-full bg-primary/15 px-2.5 py-1 text-[0.7rem] font-bold text-primary">
          {count > 0 ? `✨ ${formatIN(count)} ${count === 1 ? "dot" : "dots"}` : "No dots yet"}
        </span>
        <button
          onClick={onStop}
          aria-label="Stop the tour"
          className="-mt-0.5 -mr-1.5 grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          ✕
        </button>
      </div>

      {fact && <p className="mt-2 line-clamp-3 text-[0.8rem] leading-snug text-foreground/90 sm:text-sm">{fact}</p>}

      <div className="mt-2.5 rounded-2xl bg-background/40 px-3 py-2">
        <p className="text-[0.6rem] font-bold tracking-[0.18em] text-accent-lime uppercase">● Latest from {state}</p>
        {news === null ? (
          <div className="mt-1.5 space-y-1.5" aria-label="Loading news">
            <div className="h-2.5 w-11/12 animate-pulse rounded bg-white/10" />
            <div className="h-2.5 w-2/3 animate-pulse rounded bg-white/10" />
          </div>
        ) : top ? (
          <a
            href={top.link}
            target="_blank"
            rel="noopener noreferrer"
            className="group mt-1 block"
          >
            <span className="line-clamp-2 text-[0.8rem] leading-snug font-semibold group-hover:underline sm:text-[0.85rem]">
              {top.title}
            </span>
            <span className="mt-0.5 block truncate text-[0.68rem] text-muted-foreground">
              {top.source}
              {top.at ? ` · ${ago(top.at)}` : ""} ↗
            </span>
          </a>
        ) : (
          <p className="mt-1 text-[0.75rem] text-muted-foreground">No fresh headlines right now — quiet day here. 🌤️</p>
        )}
      </div>

      {count === 0 && (
        <p className="mt-2 text-[0.72rem] font-semibold text-primary">Be the first dot from {state}! 🪔</p>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <button
          onClick={onPrev}
          disabled={index === 0}
          className="rounded-full bg-secondary/70 px-4 py-2 text-xs font-bold transition-colors hover:bg-secondary disabled:opacity-35"
        >
          ‹ Prev
        </button>
        <span className="text-[0.65rem] text-muted-foreground">{paused ? "Paused" : "Auto-playing"}</span>
        <button
          onClick={onNext}
          className="gradient-hot rounded-full px-4 py-2 text-xs font-bold text-primary-foreground transition-transform active:scale-95"
        >
          {index + 1 >= total ? "Finish ✓" : "Next ›"}
        </button>
      </div>
    </div>
  );
}
