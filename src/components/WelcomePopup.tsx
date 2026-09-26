import { useEffect } from "react";

/** First-visit hello: what this is, in 5 seconds, and two ways forward. */
export function WelcomePopup({
  open,
  onClose,
  onLightUp,
  onHowItWorks,
}: {
  open: boolean;
  onClose: () => void;
  onLightUp: () => void;
  onHowItWorks: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[55] flex items-end justify-center sm:items-center" role="dialog" aria-label="Welcome">
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-background/70 backdrop-blur-sm" />
      <div className="animate-sheet-up glass-card relative w-full max-w-md rounded-t-4xl px-6 pt-4 pb-7 text-center sm:rounded-4xl">
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 grid size-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          ✕
        </button>
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-muted sm:hidden" />

        <div className="relative mx-auto grid size-16 place-items-center">
          <span className="animate-soft-pulse absolute inset-0 rounded-full bg-[#ff8a3d]/30 blur-md" />
          <span className="relative size-5 rounded-full bg-[#ffcf8a] shadow-[0_0_24px_8px_rgba(255,138,61,0.7)]" />
        </div>

        <p className="mt-3 text-xs font-bold tracking-[0.25em] text-muted-foreground">HEY STRANGER 👋</p>
        <h2 className="font-display mt-1 text-[1.7rem] leading-tight font-bold">
          India is getting lit.
          <br />
          <span className="text-gradient-hot">One ₹1 at a time.</span>
        </h2>
        <p className="mx-auto mt-3 max-w-xs text-sm text-muted-foreground">
          This is a live map of India with one thing for sale: a glowing dot. ₹1 buys you one, right near your city,
          with your name and a note on it. No app, no drama — just you, ₹1, and a dot that says{" "}
          <span className="text-foreground">“I was here”</span> ✨
        </p>

        <div className="mt-4 flex flex-wrap justify-center gap-1.5 text-[0.7rem]">
          <span className="rounded-full border border-border px-2.5 py-1">🔒 Your home stays secret</span>
          <span className="rounded-full border border-border px-2.5 py-1">💳 Secure via Razorpay</span>
          <span className="rounded-full border border-border px-2.5 py-1">⚡ Delivered instantly</span>
        </div>

        <button
          onClick={onLightUp}
          className="gradient-hot glow-ring font-display mt-5 w-full rounded-full py-3.5 text-sm font-bold tracking-wide text-primary-foreground transition-transform active:scale-95"
        >
          LIGHT UP MY DOT · ₹1
        </button>
        <button
          onClick={onHowItWorks}
          className="glass-card font-display mt-2 w-full rounded-full py-3 text-sm font-semibold transition-colors hover:bg-secondary"
        >
          Wait, what is this? 🤔
        </button>
        <button onClick={onClose} className="mt-2 text-xs font-semibold text-muted-foreground hover:text-foreground">
          Just looking around →
        </button>
      </div>
    </div>
  );
}
