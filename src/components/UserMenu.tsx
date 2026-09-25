import { useEffect, useRef, useState } from "react";
import { GoogleSignInButton, type GoogleUser } from "@/components/GoogleSignInButton";
import { formatIN } from "@/lib/demo-feed";

/**
 * Top-right account control.
 *  - signed out → small "Sign in" (Google) pill
 *  - signed in  → round Google photo (or first letter); tap it for a tiny menu:
 *                 name, email (only the user sees it), "View my dot", "Sign out"
 */
export function UserMenu({
  user,
  dotNumber,
  onSignedIn,
  onViewDot,
  onSignOut,
}: {
  user: GoogleUser | null;
  dotNumber: number | null;
  onSignedIn: (u: GoogleUser) => void;
  onViewDot: () => void;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [imgOk, setImgOk] = useState(true);
  const boxRef = useRef<HTMLDivElement>(null);

  // close on outside tap / Escape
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

  useEffect(() => setImgOk(true), [user?.picture]);

  if (!user?.verified) {
    return <GoogleSignInButton variant="compact" onSignedIn={onSignedIn} />;
  }

  const initial = (user.firstName || user.name || "?").trim().charAt(0).toUpperCase();

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Your account"
        aria-expanded={open}
        className="gradient-hot block size-9 rounded-full p-[2px] shadow-[0_8px_22px_-10px_rgba(255,110,140,0.7)] transition-transform active:scale-95"
      >
        {user.picture && imgOk ? (
          <img
            src={user.picture}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setImgOk(false)}
            className="size-full rounded-full object-cover"
          />
        ) : (
          <span className="surface-night font-display grid size-full place-items-center rounded-full text-sm font-bold">
            {initial}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="glass-card absolute top-full right-0 z-50 mt-2 w-60 overflow-hidden rounded-2xl py-1 text-sm shadow-xl"
        >
          <div className="px-4 py-3">
            <p className="truncate font-semibold">{user.name || user.firstName}</p>
            {user.email && <p className="truncate text-xs text-muted-foreground">{user.email}</p>}
          </div>
          <div className="h-px bg-border" />
          {dotNumber !== null && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onViewDot();
              }}
              className="flex w-full items-center gap-2 px-4 py-2.5 text-left transition-colors hover:bg-secondary"
            >
              📍 View my dot <span className="font-semibold text-primary">#{formatIN(dotNumber)}</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
            className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            ↪ Sign out
          </button>
        </div>
      )}
    </div>
  );
}
