/**
 * Public live feed — shared shape between server (/api/feed) and browser.
 *
 * Visitors never query the database. They fetch one small JSON snapshot that the
 * server rebuilds at most every 10 seconds and the CDN caches in front of it, so
 * 1 visitor or 1 crore visitors cost the database the same few queries a minute.
 */

/** Compact dot: [number, lon, lat, firstName, city, state, litAtEpochSeconds, note, photoUrl] */
export type FeedDot = [number, number, number, string, string, string, number, string | null, (string | null)?];

export type Feed = {
  v: 1;
  /** when the snapshot was built (epoch ms) */
  t: number;
  /** total dots ever lit */
  total: number;
  /** dots per state (every state that has at least one) */
  states: Record<string, number>;
  /** newest dots first (capped — beyond this the map will switch to tiles) */
  dots: FeedDot[];
};

export const FEED_URL = "/api/feed";
export const FEED_POLL_MS = 15_000;
export const FEED_MAX_DOTS = 5000;
