/**
 * Latest headline for a state — for the Explore India card.
 *
 * Free, no API key, no account: Google News publishes an RSS feed for any search.
 * We ask for the top stories about the state from the last two days (Google ranks them
 * by relevance, which is the best free proxy we have for "important"), keep the first
 * two, and cache them per state for 30 minutes so a busy site makes at most ~2 requests
 * per state per hour. If Google is unreachable we serve the last good copy, or nothing.
 */
import { createServerFn } from "@tanstack/react-start";
import { ALL_STATES } from "@/lib/india-geo";

export type Headline = { title: string; source: string; link: string; at: number };

const TTL_MS = 30 * 60_000;
const cache = new Map<string, { at: number; items: Headline[] }>();

/** How Google News best understands each name ("&" confuses the search). */
function queryFor(state: string) {
  if (state.startsWith("Dadra")) return '"Daman" OR "Dadra and Nagar Haveli"';
  if (state.startsWith("Andaman")) return '"Andaman"';
  return `"${state.replace(/&/g, "and")}"`;
}

const decode = (s: string) =>
  s
    .replace(/^<!\[CDATA\[|\]\]>$/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();

const tag = (xml: string, name: string) => {
  const m = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`).exec(xml);
  return m ? decode(m[1]!) : "";
};

function parse(xml: string): Headline[] {
  const out: Headline[] = [];
  for (const chunk of xml.split("<item>").slice(1)) {
    const item = chunk.split("</item>")[0]!;
    const source = tag(item, "source");
    let title = tag(item, "title");
    // Google appends " - Source Name" to every title; the card shows the source separately.
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3));
    const link = tag(item, "link");
    const at = Date.parse(tag(item, "pubDate")) || 0;
    if (title && /^https?:\/\//.test(link)) out.push({ title, source, link, at });
    if (out.length >= 2) break;
  }
  return out;
}

export const stateNews = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    const s = (input as Record<string, unknown> | null)?.["state"];
    if (typeof s !== "string" || !ALL_STATES.includes(s)) throw new Error("Bad request");
    return { state: s };
  })
  .handler(async ({ data }): Promise<Headline[]> => {
    const hit = cache.get(data.state);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.items;
    try {
      const q = encodeURIComponent(`${queryFor(data.state)} when:2d`);
      const res = await fetch(`https://news.google.com/rss/search?q=${q}&hl=en-IN&gl=IN&ceid=IN:en`, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; EkDiya/1.0; +https://ekdiya.in)" },
      });
      if (!res.ok) throw new Error(`news ${res.status}`);
      const items = parse(await res.text());
      cache.set(data.state, { at: Date.now(), items });
      return items;
    } catch (err) {
      console.warn("[news]", data.state, err instanceof Error ? err.message : err);
      return hit?.items ?? [];
    }
  });
