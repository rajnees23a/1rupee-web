/**
 * A signed-in person's own profile controls. Every function acts only on the user in the
 * session cookie — the browser can never name someone else's account or dot.
 *
 *   getMySettings()          → photo + privacy switches, for the Settings sheet
 *   saveMySettings({...})    → hide photo / hide note on the public dot card
 *   uploadMyPhoto({ data })  → a new profile photo (already resized in the browser)
 *   setPhotoSource({ use })  → "google" (back to the Google photo) or "none" (remove it)
 *   editMyNote({ note })     → change the note on their own dot
 */
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { readSession, SESSION_COOKIE } from "@/lib/server/session";
import {
  ConfigError,
  getLatestDotForUser,
  getUserById,
  photoOf,
  updateMyNote,
  updateUser,
  uploadAvatar,
  type DbUser,
} from "@/lib/server/supabase-admin";

export const NOTE_MAX = 140;
/** Largest photo we accept after the browser has resized it (base64 bytes). */
const PHOTO_MAX_B64 = 400_000;

export type MySettings = {
  /** what their avatar shows right now (null = their initial) */
  photo: string | null;
  /** they have a Google photo to go back to */
  hasGooglePhoto: boolean;
  /** they uploaded their own */
  hasCustomPhoto: boolean;
  photoRemoved: boolean;
  hidePhoto: boolean;
  hideNote: boolean;
};

type Fail = { ok: false; reason: "login" | "banned" | "not_configured" | "server" | "bad_image" | "no_dot" };
const fail = (reason: Fail["reason"]): Fail => ({ ok: false, reason });

function settingsOf(u: DbUser): MySettings {
  return {
    photo: photoOf(u),
    hasGooglePhoto: !!u.avatar_url,
    hasCustomPhoto: !!u.custom_avatar_url,
    photoRemoved: u.photo_removed,
    hidePhoto: u.hide_photo,
    hideNote: u.hide_note,
  };
}

async function me(): Promise<{ ok: true; user: DbUser } | Fail> {
  const uid = await readSession(getCookie(SESSION_COOKIE));
  if (!uid) return fail("login");
  const user = await getUserById(uid);
  if (!user) return fail("login");
  if (user.is_banned) return fail("banned");
  return { ok: true, user };
}

function crash(err: unknown, where: string): Fail {
  if (err instanceof ConfigError) return fail("not_configured");
  console.error(`[profile] ${where}`, err);
  return fail("server");
}

/** Read back the user after a change so the browser always gets the real state. */
async function fresh(id: string): Promise<{ ok: true; settings: MySettings } | Fail> {
  const u = await getUserById(id);
  return u ? { ok: true, settings: settingsOf(u) } : fail("login");
}

export const getMySettings = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ ok: true; settings: MySettings } | Fail> => {
    try {
      const m = await me();
      return m.ok ? { ok: true, settings: settingsOf(m.user) } : m;
    } catch (err) {
      return crash(err, "getMySettings");
    }
  },
);

export const saveMySettings = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const i = (input ?? {}) as Record<string, unknown>;
    const out: { hide_photo?: boolean; hide_note?: boolean } = {};
    if (typeof i["hidePhoto"] === "boolean") out.hide_photo = i["hidePhoto"];
    if (typeof i["hideNote"] === "boolean") out.hide_note = i["hideNote"];
    return out;
  })
  .handler(async ({ data }): Promise<{ ok: true; settings: MySettings } | Fail> => {
    try {
      const m = await me();
      if (!m.ok) return m;
      if (Object.keys(data).length) await updateUser(m.user.id, data);
      return await fresh(m.user.id);
    } catch (err) {
      return crash(err, "saveMySettings");
    }
  });

/** Recognise the file from its first bytes — never trust the name or the browser's label. */
function sniff(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export const uploadMyPhoto = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const b64 = (input as Record<string, unknown> | null)?.["base64"];
    if (typeof b64 !== "string" || b64.length < 100 || b64.length > PHOTO_MAX_B64) throw new Error("Bad request");
    return { base64: b64 };
  })
  .handler(async ({ data }): Promise<{ ok: true; settings: MySettings } | Fail> => {
    try {
      const m = await me();
      if (!m.ok) return m;
      const bin = atob(data.base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const type = sniff(bytes);
      if (!type) return fail("bad_image");
      const url = await uploadAvatar(m.user.id, bytes, type);
      await updateUser(m.user.id, { custom_avatar_url: url, photo_removed: false });
      return await fresh(m.user.id);
    } catch (err) {
      return crash(err, "uploadMyPhoto");
    }
  });

export const setPhotoSource = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const use = (input as Record<string, unknown> | null)?.["use"];
    if (use !== "google" && use !== "none") throw new Error("Bad request");
    return { use };
  })
  .handler(async ({ data }): Promise<{ ok: true; settings: MySettings } | Fail> => {
    try {
      const m = await me();
      if (!m.ok) return m;
      await updateUser(
        m.user.id,
        data.use === "google"
          ? { custom_avatar_url: null, photo_removed: false }
          : { custom_avatar_url: null, photo_removed: true },
      );
      return await fresh(m.user.id);
    } catch (err) {
      return crash(err, "setPhotoSource");
    }
  });

export const editMyNote = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const n = (input as Record<string, unknown> | null)?.["note"];
    if (typeof n !== "string") throw new Error("Bad request");
    return { note: n.replace(/\s+/g, " ").trim().slice(0, NOTE_MAX) };
  })
  .handler(async ({ data }): Promise<{ ok: true; note: string | null } | Fail> => {
    try {
      const m = await me();
      if (!m.ok) return m;
      const dot = await getLatestDotForUser(m.user.id);
      if (!dot) return fail("no_dot");
      const note = data.note || null;
      if (!(await updateMyNote(m.user.id, dot.id, note))) return fail("no_dot");
      return { ok: true, note };
    } catch (err) {
      return crash(err, "editMyNote");
    }
  });
