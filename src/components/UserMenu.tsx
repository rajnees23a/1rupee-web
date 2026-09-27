import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GoogleSignInButton, type GoogleUser } from "@/components/GoogleSignInButton";
import { formatIN } from "@/lib/demo-feed";
import {
  getMySettings,
  saveMySettings,
  setPhotoSource,
  uploadMyPhoto,
  type MySettings,
} from "@/lib/profile.functions";

/**
 * Top-right account control.
 *  - signed out → small "Sign in" (Google) pill
 *  - signed in  → round Google photo (or first letter); tap it for a tiny menu:
 *                 name, email (only the user sees it), "View my dot", "Settings", "Sign out"
 *  - the ✏️ on the photo opens "change / remove photo"
 */
export function UserMenu({
  user,
  dotNumber,
  unread = 0,
  onSignedIn,
  onViewDot,
  onSignOut,
  onProfileChanged,
}: {
  user: GoogleUser | null;
  dotNumber: number | null;
  /** Unread messages, for the dot on the avatar and the count in the menu. */
  unread?: number;
  onSignedIn: (u: GoogleUser) => void;
  onViewDot: () => void;
  onSignOut: () => void;
  /** photo or privacy switches changed — the page updates the avatar and my dot card */
  onProfileChanged?: (s: MySettings) => void;
}) {
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<null | "photo" | "settings">(null);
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
        onClick={(e) => {
          e.stopPropagation();
          setOpen(false);
          setPanel("photo");
        }}
        aria-label="Change your photo"
        title="Change your photo"
        className="absolute -bottom-1 -left-1 z-10 grid size-[18px] place-items-center rounded-full bg-foreground text-[0.55rem] text-background shadow ring-2 ring-background transition-transform hover:scale-110"
      >
        ✏️
      </button>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Your account"
        aria-expanded={open}
        className="gradient-hot relative block size-9 rounded-full p-[2px] shadow-[0_8px_22px_-10px_rgba(255,110,140,0.7)] transition-transform active:scale-95"
      >
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 z-10 grid min-w-4 place-items-center rounded-full bg-accent-lime px-1 text-[0.6rem] font-bold text-background">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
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
          <Link
            to="/messages"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2 px-4 py-2.5 text-left transition-colors hover:bg-secondary"
          >
            💬 Messages
            {unread > 0 && (
              <span className="ml-auto grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[0.65rem] font-bold text-primary-foreground">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setPanel("settings");
            }}
            className="flex w-full items-center gap-2 px-4 py-2.5 text-left transition-colors hover:bg-secondary"
          >
            ⚙️ Settings
          </button>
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

      {panel && (
        <ProfilePanel
          view={panel}
          initial={initial}
          onView={setPanel}
          onClose={() => setPanel(null)}
          onChanged={(st) => onProfileChanged?.(st)}
        />
      )}
    </div>
  );
}

/** Crop to a square and shrink to 256px JPEG in the browser, so uploads are tiny. */
async function toSmallJpegBase64(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("not an image"));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (!ctx || !side) throw new Error("not an image");
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
    return dataUrl.slice(dataUrl.indexOf(",") + 1);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Switch({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-secondary/60"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-primary" : "bg-secondary"}`}>
        <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

function ProfilePanel({
  view,
  initial,
  onView,
  onClose,
  onChanged,
}: {
  view: "photo" | "settings";
  initial: string;
  onView: (v: "photo" | "settings") => void;
  onClose: () => void;
  onChanged: (s: MySettings) => void;
}) {
  const [st, setSt] = useState<MySettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void getMySettings()
      .then((r) => (r.ok ? setSt(r.settings) : setMsg("Couldn't load your settings.")))
      .catch(() => setMsg("Couldn't load your settings."));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const apply = async (p: Promise<{ ok: true; settings: MySettings } | { ok: false; reason: string }>, okMsg: string) => {
    setBusy(true);
    setMsg(null);
    const r = await p.catch(() => null);
    setBusy(false);
    if (!r || !r.ok) {
      setMsg(r && !r.ok && r.reason === "bad_image" ? "That file isn't a photo we can use. Try a JPG or PNG." : "Couldn't save — please try again.");
      return;
    }
    setSt(r.settings);
    onChanged(r.settings);
    setMsg(okMsg);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      const base64 = await toSmallJpegBase64(file);
      await apply(uploadMyPhoto({ data: { base64 } }), "New photo saved ✓");
    } catch {
      setBusy(false);
      setMsg("That file isn't a photo we can use. Try a JPG or PNG.");
    }
  };

  const node = (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center" role="dialog" aria-label={view === "photo" ? "Your photo" : "Settings"}>
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-background/70 backdrop-blur-sm" />
      <div className="animate-sheet-up glass-card relative w-full max-w-sm rounded-t-4xl px-6 pt-5 pb-7 sm:rounded-4xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">{view === "photo" ? "Your photo" : "Settings"}</h2>
          <button onClick={onClose} aria-label="Close" className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-secondary">
            ✕
          </button>
        </div>

        {!st ? (
          <p className="mt-6 text-center text-sm text-muted-foreground">{msg ?? "Loading…"}</p>
        ) : view === "photo" ? (
          <>
            <div className="mt-4 flex justify-center">
              {st.photo ? (
                <img src={st.photo} alt="" referrerPolicy="no-referrer" className="size-24 rounded-full object-cover ring-2 ring-primary/60" />
              ) : (
                <span className="gradient-hot font-display grid size-24 place-items-center rounded-full text-4xl font-bold text-primary-foreground">
                  {initial}
                </span>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                void onFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <div className="mt-5 space-y-2">
              <button
                disabled={busy}
                onClick={() => fileRef.current?.click()}
                className="gradient-hot font-display w-full rounded-full py-3 text-sm font-bold text-primary-foreground disabled:opacity-60"
              >
                {busy ? "SAVING…" : "📷 UPLOAD A NEW PHOTO"}
              </button>
              {st.hasGooglePhoto && (st.hasCustomPhoto || st.photoRemoved) && (
                <button
                  disabled={busy}
                  onClick={() => void apply(setPhotoSource({ data: { use: "google" } }), "Back to your Google photo ✓")}
                  className="glass-card w-full rounded-full py-3 text-sm font-semibold disabled:opacity-60"
                >
                  Use my Google photo
                </button>
              )}
              {st.photo && (
                <button
                  disabled={busy}
                  onClick={() => void apply(setPhotoSource({ data: { use: "none" } }), "Photo removed ✓")}
                  className="w-full rounded-full py-3 text-sm font-semibold text-destructive hover:bg-destructive/10 disabled:opacity-60"
                >
                  🗑 Remove photo
                </button>
              )}
            </div>
            <p className="mt-3 text-center text-[0.7rem] text-muted-foreground">
              Your photo shows on your dot card unless you hide it in Settings.
            </p>
          </>
        ) : (
          <div className="mt-3 space-y-1">
            <button
              onClick={() => onView("photo")}
              className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover:bg-secondary/60"
            >
              {st.photo ? (
                <img src={st.photo} alt="" referrerPolicy="no-referrer" className="size-9 rounded-full object-cover" />
              ) : (
                <span className="gradient-hot font-display grid size-9 place-items-center rounded-full text-sm font-bold text-primary-foreground">
                  {initial}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">Profile photo</span>
                <span className="block text-xs text-muted-foreground">Change or remove it</span>
              </span>
              <span className="text-muted-foreground">›</span>
            </button>
            <Switch
              on={!st.hidePhoto}
              label="Show my photo on my dot"
              hint="Others see it when they tap your dot"
              onChange={(v) => void apply(saveMySettings({ data: { hidePhoto: !v } }), "Saved ✓")}
            />
            <Switch
              on={!st.hideNote}
              label="Show my note on my dot"
              hint="Your note stays saved either way"
              onChange={(v) => void apply(saveMySettings({ data: { hideNote: !v } }), "Saved ✓")}
            />
          </div>
        )}

        {msg && st && <p className="mt-3 text-center text-xs text-muted-foreground">{msg}</p>}
      </div>
    </div>
  );

  return typeof document === "undefined" ? null : createPortal(node, document.body);
}
