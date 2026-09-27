/**
 * Login server functions (run on our server, called from the browser like normal functions).
 *
 *   signInWithGoogle({ data: { idToken } })  → verifies the Google token, saves the user, sets a session cookie
 *   getMe()                                   → who is logged in (or null)
 *   signOut()                                 → clears the session cookie
 */
import { createServerFn } from "@tanstack/react-start";
import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
import { GOOGLE_CLIENT_ID } from "@/lib/google-config";
import { AuthError, verifyGoogleIdToken } from "@/lib/server/google-id-token";
import { ConfigError, getUserById, photoOf, upsertGoogleUser } from "@/lib/server/supabase-admin";
import { createSession, readSession, SESSION_COOKIE, SESSION_DAYS } from "@/lib/server/session";

/** Only ever returned to the signed-in user themself — email is never public. */
export type Me = { userId: string; firstName: string; email: string; picture: string | null };

export type SignInResult =
  | { ok: true; me: Me }
  | { ok: false; reason: "invalid" | "banned" | "not_configured" | "server" };

export const signInWithGoogle = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const idToken = (input as { idToken?: unknown } | null)?.idToken;
    if (typeof idToken !== "string" || idToken.length < 20 || idToken.length > 4096) {
      throw new Error("Bad request");
    }
    return { idToken };
  })
  .handler(async ({ data }): Promise<SignInResult> => {
    try {
      const profile = await verifyGoogleIdToken(data.idToken, GOOGLE_CLIENT_ID);
      const user = await upsertGoogleUser(profile);
      if (user.is_banned) return { ok: false, reason: "banned" };

      setCookie(SESSION_COOKIE, await createSession(user.id), {
        httpOnly: true,
        secure: !import.meta.env.DEV, // https-only cookie on the live site
        sameSite: "lax",
        path: "/",
        maxAge: SESSION_DAYS * 86400,
      });
      // picture = the photo they chose (their upload, Google's, or none if they removed it)
      return { ok: true, me: { userId: user.id, firstName: user.display_name, email: user.email, picture: photoOf(user) } };
    } catch (err) {
      if (err instanceof AuthError) return { ok: false, reason: "invalid" };
      if (err instanceof ConfigError) {
        console.warn(`[auth] ${err.message}`);
        return { ok: false, reason: "not_configured" };
      }
      console.error("[auth] sign-in failed", err);
      return { ok: false, reason: "server" };
    }
  });

export const getMe = createServerFn({ method: "GET" }).handler(async (): Promise<Me | null> => {
  try {
    const uid = await readSession(getCookie(SESSION_COOKIE));
    if (!uid) return null;
    const user = await getUserById(uid);
    if (!user || user.is_banned) return null;
    return { userId: user.id, firstName: user.display_name, email: user.email, picture: photoOf(user) };
  } catch {
    return null;
  }
});

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  deleteCookie(SESSION_COOKIE, { path: "/" });
  return { ok: true };
});
