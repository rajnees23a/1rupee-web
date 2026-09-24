import { createFileRoute } from "@tanstack/react-router";
import { getFeedJson } from "@/lib/server/feed-snapshot";

// GET /api/feed — public live snapshot (see src/lib/feed.ts).
// Cache-Control lets Cloudflare's CDN answer most visitors without touching our server at all.
export const Route = createFileRoute("/api/feed")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const body = await getFeedJson();
          return new Response(body, {
            headers: {
              "content-type": "application/json; charset=utf-8",
              "cache-control": "public, max-age=5, s-maxage=10, stale-while-revalidate=30",
            },
          });
        } catch (err) {
          console.error("[feed] failed", err);
          return new Response(JSON.stringify({ error: "unavailable" }), {
            status: 503,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }
      },
    },
  },
});
