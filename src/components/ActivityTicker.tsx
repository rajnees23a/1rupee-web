import { useEffect, useState } from "react";
import type { ActivityEvent } from "@/lib/demo-feed";

function ago(at: number, now: number) {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 5) return "now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function ActivityTicker({
  events,
  max = 12,
  onSelect,
}: {
  events: ActivityEvent[];
  max?: number;
  /** tap a row → show that person's dot (or their city) on the map */
  onSelect?: (e: ActivityEvent) => void;
}) {
  // re-render every second so "12s ago" keeps counting
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  return (
    <ul className="flex snap-x gap-2 overflow-x-auto pb-1 [scrollbar-width:none] sm:flex-col sm:overflow-visible">
      {events.slice(0, max).map((e, i) => (
        <li key={e.id} className="shrink-0 snap-start sm:w-full">
          <button
            type="button"
            onClick={() => onSelect?.(e)}
            title={e.kind === "lit" ? `See ${e.name}'s dot` : `See ${e.place.city} on the map`}
            style={{ animationDelay: `${Math.min(i, 4) * 40}ms` }}
            className="animate-rise-in glass-card flex w-full items-center gap-2 rounded-full px-3 py-2 text-left text-xs whitespace-nowrap transition-colors hover:bg-secondary md:overflow-hidden"
          >
            <span
              className={`size-1.5 shrink-0 rounded-full ${
                e.kind === "lit" ? "bg-accent-lime" : "bg-accent-sky"
              }`}
            />
            <span className="font-semibold">{e.name}</span>
            <span className="min-w-0 truncate text-muted-foreground">from {e.place.city}</span>
            <span className={`shrink-0 ${e.kind === "lit" ? "text-primary" : "text-accent-sky"}`}>
              {e.kind === "lit" ? "lit up ₹1" : "joined"}
            </span>
            <span className="ml-auto shrink-0 pl-1 text-[0.65rem] tabular-nums text-muted-foreground">
              {ago(e.at, now)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
