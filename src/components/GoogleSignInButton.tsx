import { useEffect, useRef, useState } from "react";
import { GOOGLE_CLIENT_ID } from "@/lib/google-config";
import { signInWithGoogle } from "@/lib/auth.functions";

/**
 * Modern "Continue with Google" button.
 *
 * What you see is our own pill design. Google's official button (Google Identity Services)
 * is rendered invisibly on top of it, so the click still opens Google's real, secure
 * account chooser — we never handle passwords.
 *
 * After Google returns an ID token, our server verifies it (signInWithGoogle), saves the
 * user in the database and sets a session cookie.
 */

export type GoogleUser = {
  credential: string; // raw ID token
  userId?: string; // our database id (set when the server verified the login)
  verified: boolean; // true = server checked the token with Google
  sub: string;
  name: string;
  firstName: string;
  email: string;
  picture?: string;
};

type GsiCredentialResponse = { credential: string };
type Gsi = {
  accounts: {
    id: {
      initialize: (cfg: Record<string, unknown>) => void;
      renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
    };
  };
};

export const GOOGLE_CONFIGURED = GOOGLE_CLIENT_ID.length > 0;

let gsiPromise: Promise<Gsi> | null = null;
function loadGsi(): Promise<Gsi> {
  const w = window as unknown as { google?: Gsi };
  if (w.google?.accounts?.id) return Promise.resolve(w.google);
  gsiPromise ??= new Promise<Gsi>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.defer = true;
    s.onload = () => (w.google ? resolve(w.google) : reject(new Error("GSI missing")));
    s.onerror = () => {
      gsiPromise = null;
      reject(new Error("Could not load Google sign-in"));
    };
    document.head.appendChild(s);
  });
  return gsiPromise;
}

/** Display-only decode (the server does the real verification). */
function decodeIdToken(token: string): GoogleUser | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const p = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, string>;
    const name = p["name"] ?? p["given_name"] ?? "Friend";
    return {
      credential: token,
      verified: false,
      sub: p["sub"] ?? "",
      name,
      firstName: p["given_name"] ?? name.split(" ")[0] ?? "Friend",
      email: p["email"] ?? "",
      ...(p["picture"] ? { picture: p["picture"] } : {}),
    };
  } catch {
    return null;
  }
}

const ERRORS: Record<string, string> = {
  invalid: "Google couldn't confirm this login. Please try again.",
  banned: "This account can't light dots anymore.",
  server: "Our server hiccuped. Please try again in a moment.",
  not_configured: "Login server isn't set up yet.",
};

export function GoogleSignInButton({ onSignedIn }: { onSignedIn: (u: GoogleUser) => void }) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const cbRef = useRef(onSignedIn);
  cbRef.current = onSignedIn;
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!GOOGLE_CONFIGURED) return;
    let cancelled = false;

    const handleCredential = async (res: GsiCredentialResponse) => {
      const local = decodeIdToken(res.credential);
      if (!local) return setError(ERRORS.invalid!);
      setError(null);
      setBusy(true);
      try {
        const r = await signInWithGoogle({ data: { idToken: res.credential } });
        if (r.ok) {
          cbRef.current({ ...local, verified: true, userId: r.me.userId, firstName: r.me.firstName });
        } else if (r.reason === "not_configured" && import.meta.env.DEV) {
          // Dev only: keep the flow testable until the Supabase secret key is added.
          console.warn("[auth] SUPABASE_SECRET_KEY missing in .env.local — continuing without saving the user.");
          cbRef.current(local);
        } else {
          setError(ERRORS[r.reason] ?? ERRORS.server!);
        }
      } catch {
        setError(ERRORS.server!);
      } finally {
        setBusy(false);
      }
    };

    loadGsi()
      .then((g) => {
        const el = overlayRef.current;
        if (cancelled || !el) return;
        g.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          ux_mode: "popup",
          auto_select: false,
          itp_support: true,
          use_fedcm_for_button: true,
          callback: (res: GsiCredentialResponse) => void handleCredential(res),
        });
        g.accounts.id.renderButton(el, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "pill",
          width: Math.min(Math.max(el.clientWidth, 200), 400),
        });
        setReady(true);
      })
      .catch(() => setError("Couldn't load Google sign-in. Check your connection and try again."));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!GOOGLE_CONFIGURED) return null;

  return (
    <div>
      <div className="group relative h-12 w-full">
        {/* what people see */}
        <div
          aria-hidden
          className={[
            "pointer-events-none flex h-full w-full items-center justify-center gap-3 rounded-full",
            "bg-white text-[0.95rem] font-semibold tracking-tight text-[#1f1f1f]",
            "shadow-[0_10px_30px_-10px_rgba(255,110,140,0.55)] ring-1 ring-white/30",
            "transition duration-200 group-hover:-translate-y-px group-hover:shadow-[0_14px_36px_-10px_rgba(255,110,140,0.75)]",
            "group-active:translate-y-0 group-active:scale-[0.99]",
            ready && !busy ? "" : "opacity-80",
          ].join(" ")}
        >
          {busy ? (
            <>
              <span className="size-4 animate-spin rounded-full border-2 border-[#1f1f1f]/20 border-t-[#1f1f1f]" />
              Signing you in…
            </>
          ) : (
            <>
              <GoogleG />
              Continue with Google
            </>
          )}
        </div>

        {/* Google's real button — invisible, on top, receives the click */}
        <div
          ref={overlayRef}
          className={[
            "absolute inset-0 flex origin-center scale-y-[1.2] items-center justify-center overflow-hidden rounded-full opacity-[0.01]",
            busy ? "pointer-events-none" : "",
          ].join(" ")}
          title="Continue with Google"
        />
      </div>
      {error && <p className="mt-2 text-center text-xs text-destructive">{error}</p>}
    </div>
  );
}

function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" className="size-5 shrink-0" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
