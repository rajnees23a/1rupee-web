import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { INDIA_MINI_H, INDIA_MINI_PATH, INDIA_MINI_W, miniXY } from "@/lib/india-mini";
import { SITE } from "@/lib/site-info";

/**
 * "How it works" — a 30-second, Instagram-story style walkthrough.
 * Tap right = next, tap left = back, hold = pause. Auto-advances; the last card waits.
 */

const CARD_MS = 6500;

// a few real places so the mini map feels alive
const SPARKS: [number, number][] = [
  [72.88, 19.08], [77.21, 28.61], [88.36, 22.57], [77.59, 12.97], [80.27, 13.08],
  [78.49, 17.39], [73.86, 18.52], [75.79, 26.91], [80.95, 26.85], [85.14, 25.59],
  [76.27, 9.93], [91.74, 26.14], [72.57, 23.02], [74.87, 31.63], [83.3, 17.69],
];
const NOIDA: [number, number] = [77.39, 28.54];

function MiniIndia({
  sparks = SPARKS,
  children,
  className = "",
}: {
  sparks?: [number, number][];
  children?: ReactNode;
  className?: string;
}) {
  return (
    <svg viewBox={`0 0 ${INDIA_MINI_W} ${INDIA_MINI_H}`} className={className} aria-hidden>
      <defs>
        <radialGradient id="hiw-dot">
          <stop offset="0%" stopColor="#fff4d6" />
          <stop offset="45%" stopColor="#ffb35c" />
          <stop offset="100%" stopColor="#ff8a3d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path
        d={INDIA_MINI_PATH}
        fill="rgba(255,138,61,0.05)"
        stroke="rgba(255,160,90,0.75)"
        strokeWidth="0.45"
        strokeLinejoin="round"
        style={{ filter: "drop-shadow(0 0 1.6px rgba(255,138,61,0.7))" }}
      />
      {sparks.map(([lon, lat], i) => {
        const [x, y] = miniXY(lon, lat);
        return (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={2.2}
            fill="url(#hiw-dot)"
            className="hiw-twinkle"
            style={{ animationDelay: `${(i * 0.37) % 2.4}s` }}
          />
        );
      })}
      {children}
    </svg>
  );
}

function Pop({ at, label }: { at: [number, number]; label?: string }) {
  const [x, y] = miniXY(at[0], at[1]);
  return (
    <g>
      <circle cx={x} cy={y} r={3} fill="none" stroke="#ff7aa8" strokeWidth="0.5" className="hiw-ring" />
      <circle cx={x} cy={y} r={3.6} fill="url(#hiw-dot)" className="hiw-pop" />
      {label && (
        <text x={x + 4.5} y={y + 1.2} fontSize="3.4" fontWeight="700" fill="#ffffff" className="hiw-fade">
          {label}
        </text>
      )}
    </g>
  );
}

type Card = { emoji: string; title: string; body: ReactNode; art: ReactNode };

export function HowItWorks({
  open,
  onClose,
  onLightUp,
}: {
  open: boolean;
  onClose: () => void;
  onLightUp: () => void;
}) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const downAt = useRef(0);

  const cards: Card[] = [
    {
      emoji: "🌑",
      title: "India is kinda dark right now",
      body: "1.4 billion people. Only a few lights on this map. Let's fix that — together.",
      art: <MiniIndia className="h-full w-auto opacity-90" />,
    },
    {
      emoji: "✨",
      title: "Sign in. Get a dot.",
      body: "It's free — no payment, nothing to buy. Sign in once and your own glowing dot pops up right near you. Noida, Nagpur, Nellore, wherever you are.",
      art: (
        <MiniIndia sparks={SPARKS.slice(0, 6)} className="h-full w-auto">
          <Pop at={NOIDA} label="You!" />
        </MiniIndia>
      ),
    },
    {
      emoji: "👋",
      title: "Say hi to strangers",
      body: "Add your first name and a tiny note. Anyone who taps your dot can read it.",
      art: (
        <div className="relative flex h-full items-center justify-center">
          <MiniIndia sparks={SPARKS.slice(0, 8)} className="h-full w-auto opacity-60" />
          <div className="hiw-fade glass-card absolute top-1/3 left-1/2 w-52 -translate-x-1/2 rounded-2xl px-4 py-3 text-left text-sm shadow-xl">
            <p className="font-semibold">🟠 Priya</p>
            <p className="text-xs text-muted-foreground">📍 Pune, Maharashtra</p>
            <p className="mt-1.5 italic">“Chai &gt; coffee. Fight me ☕”</p>
            <p className="mt-1 text-[0.65rem] font-semibold text-primary">Dot #1,024</p>
          </div>
        </div>
      ),
    },
    {
      emoji: "🤫",
      title: "Your home stays secret",
      body: "Everyone else sees your dot 50–100 m away from where you are. Never your exact spot. Never your email.",
      art: (
        <svg viewBox="0 0 100 80" className="h-full w-auto" aria-hidden>
          <circle cx="50" cy="42" r="26" fill="rgba(255,138,61,0.06)" stroke="rgba(255,160,90,0.6)" strokeWidth="0.6" strokeDasharray="2 2" className="hiw-spin" />
          <text x="50" y="47" fontSize="14" textAnchor="middle">🏠</text>
          <circle cx="70" cy="28" r="4.5" fill="#ffb35c" className="hiw-pop" style={{ filter: "drop-shadow(0 0 4px #ff8a3d)" }} />
          <text x="76" y="24" fontSize="4.2" fill="#fff" fontWeight="700" className="hiw-fade">your dot</text>
          <text x="50" y="76" fontSize="4" fill="rgba(255,255,255,0.6)" textAnchor="middle">~50–100 m away, random direction</text>
        </svg>
      ),
    },
    {
      emoji: "🔒",
      title: "What's the catch? None.",
      body: (
        <ul className="space-y-1.5 text-left">
          <li>💸 <b>Free.</b> No payment, no card, nothing to buy. Ever.</li>
          <li>1️⃣ One dot per Google account — that's all the sign-in is for.</li>
          <li>🙅 We never post anything, and never see your password.</li>
        </ul>
      ),
      art: (
        <div className="flex h-full items-center justify-center">
          <div className="hiw-fade glass-card w-64 rounded-3xl px-5 py-4 text-center">
            <p className="text-3xl">🧑‍💻☕</p>
            <p className="mt-2 text-sm">
              Built with way too much chai by
              <br />
              <span className="font-display text-gradient-hot text-lg font-bold">{SITE.legalName}</span>
            </p>
            <p className="text-xs text-muted-foreground">Greater Noida · a real human, not a bot 🙋‍♂️</p>
            <a href={`mailto:${SITE.email}`} className="mt-1 block text-xs font-semibold text-primary">
              {SITE.email}
            </a>
            <span className="mt-3 inline-block rounded-full border border-border px-3 py-1.5 text-[0.7rem] text-muted-foreground">
              One guy, one map, one dot at a time 🙂
            </span>
          </div>
        </div>
      ),
    },
    {
      emoji: "🌟",
      title: "Your turn to glow",
      body: "Light your dot, grab your shareable Dot Card, and watch India light up — one person at a time.",
      art: (
        <MiniIndia sparks={[...SPARKS, [77.1, 28.4], [74.8, 34.08], [93.94, 24.82], [81.63, 21.25], [76.96, 11.02]]} className="h-full w-auto">
          <Pop at={NOIDA} />
        </MiniIndia>
      ),
    },
  ];
  const last = cards.length - 1;

  useEffect(() => {
    if (open) {
      setI(0);
      setPaused(false);
    }
  }, [open]);

  const next = useCallback(() => setI((v) => Math.min(v + 1, last)), [last]);
  const prev = useCallback(() => setI((v) => Math.max(v - 1, 0)), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, next, prev]);

  if (!open) return null;
  const card = cards[i]!;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-background/85 backdrop-blur-md" role="dialog" aria-label="How it works">
      <div className="surface-night relative flex h-[100dvh] w-full max-w-md flex-col overflow-hidden sm:h-[min(760px,92dvh)] sm:rounded-4xl sm:border sm:border-border">
        {/* progress bars */}
        <div className="flex gap-1.5 px-4 pt-4">
          {cards.map((_, k) => (
            <div key={k} className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
              <div
                key={k === i ? `on-${i}` : `off-${k}`}
                className={`h-full rounded-full bg-white ${k < i ? "w-full" : k > i ? "w-0" : i === last ? "w-full" : "hiw-fill"}`}
                style={k === i && i !== last ? { animationDuration: `${CARD_MS}ms`, animationPlayState: paused ? "paused" : "running" } : undefined}
                onAnimationEnd={k === i ? next : undefined}
              />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between px-4 pt-3">
          <span className="font-display text-sm font-semibold">
            <span className="gradient-hot mr-2 inline-grid size-7 place-items-center rounded-xl"><span className="size-2 rounded-full bg-primary-foreground" /></span>
            How it works
          </span>
          <button
            onClick={onClose}
            aria-label="Close"
            className="grid size-9 place-items-center rounded-full text-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            ✕
          </button>
        </div>

        {/* tap zones: left third = back, rest = next; hold = pause */}
        <div
          className="relative flex min-h-0 flex-1 flex-col select-none"
          onPointerDown={() => {
            downAt.current = Date.now();
            setPaused(true);
          }}
          onPointerUp={(e) => {
            setPaused(false);
            if (Date.now() - downAt.current > 350) return; // it was a hold
            if ((e.target as HTMLElement).closest("a,button")) return;
            const r = e.currentTarget.getBoundingClientRect();
            if (e.clientX - r.left < r.width / 3) prev();
            else next();
          }}
          onPointerLeave={() => setPaused(false)}
        >
          <div key={i} className="flex min-h-0 flex-1 flex-col">
            <div className="flex min-h-0 flex-1 items-center justify-center px-6 pt-4">{card.art}</div>
            <div className="animate-rise-in px-6 pt-2 pb-4 text-center">
              <p className="text-3xl">{card.emoji}</p>
              <h2 className="font-display mt-1 text-2xl font-bold">{card.title}</h2>
              <div className="mx-auto mt-2 max-w-xs text-sm text-muted-foreground [&_b]:text-foreground">{card.body}</div>
            </div>
          </div>
        </div>

        <div className="px-6 pb-7">
          {i === last ? (
            <div className="animate-rise-in space-y-2">
              <button
                onClick={onLightUp}
                className="gradient-hot glow-ring font-display w-full rounded-full py-3.5 text-sm font-bold tracking-wide text-primary-foreground transition-transform active:scale-95"
              >
                LIGHT UP MY DOT
              </button>
              <button onClick={onClose} className="w-full py-2 text-xs font-semibold text-muted-foreground hover:text-foreground">
                I'll just look around first →
              </button>
            </div>
          ) : (
            <p className="text-center text-[0.7rem] text-muted-foreground">Tap to continue · hold to pause</p>
          )}
        </div>
      </div>
    </div>
  );
}
