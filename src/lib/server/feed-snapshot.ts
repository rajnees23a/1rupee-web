/**
 * SERVER ONLY. Builds the public feed snapshot, at most once per 10 seconds per server
 * instance (concurrent requests share one in-flight build). Only public fields leave here:
 * first name, city, state, approximate point, time, note — never email or user id.
 */
import { FEED_MAX_DOTS, type Feed, type FeedDot } from "@/lib/feed";
import { allStateCounts, latestPublicDots, photoOf } from "./supabase-admin";

const TTL_MS = 10_000;

// Until note moderation (admin) exists, pending notes are shown; rejected ones never are.
// At launch: set to false so only approved notes are public.
const SHOW_PENDING_NOTES = true;

let cached: { at: number; body: string } | null = null;
let inflight: Promise<string> | null = null;

async function build(): Promise<string> {
  const [rows, counts] = await Promise.all([latestPublicDots(FEED_MAX_DOTS), allStateCounts()]);
  const states: Record<string, number> = {};
  let total = 0;
  for (const c of counts) {
    states[c.state] = Number(c.dots);
    total += Number(c.dots);
  }
  const dots: FeedDot[] = rows.map((r) => {
    const noteOk =
      r.note &&
      !r.u?.hide_note &&
      (r.note_status === "approved" || (SHOW_PENDING_NOTES && r.note_status === "pending"));
    // the owner decides whether their photo appears on their public dot card
    const photo = r.u && !r.u.hide_photo ? photoOf(r.u) : null;
    return [
      r.id,
      Number(r.lon),
      Number(r.lat),
      r.display_name,
      r.city,
      r.state,
      Math.floor(Date.parse(r.created_at) / 1000),
      noteOk ? r.note : null,
      photo,
    ];
  });
  const feed: Feed = { v: 1, t: Date.now(), total: Math.max(total, dots.length), states, dots };
  return JSON.stringify(feed);
}

export async function getFeedJson(): Promise<string> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.body;
  inflight ??= build()
    .then((body) => {
      cached = { at: Date.now(), body };
      return body;
    })
    .finally(() => {
      inflight = null;
    });
  try {
    return await inflight;
  } catch (err) {
    if (cached) return cached.body; // DB hiccup: serve the last good snapshot
    throw err;
  }
}
