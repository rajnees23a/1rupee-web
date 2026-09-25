import { createFileRoute } from "@tanstack/react-router";
import { SUPABASE_URL } from "@/lib/google-config";

// GET /api/dev-check — LOCALHOST ONLY (404 on the live site).
// Shows whether the server can see its secrets and whether Supabase accepts the key.
// Never prints a full secret — only the first few characters and the length.
export const Route = createFileRoute("/api/dev-check")({
  server: {
    handlers: {
      GET: async () => {
        if (!import.meta.env.DEV) return new Response("Not found", { status: 404 });
        const g = globalThis as {
          __CF_ENV__?: Record<string, unknown>;
          process?: { env?: Record<string, string | undefined> };
        };
        const describe = (name: string) => {
          const fromCf = g.__CF_ENV__?.[name];
          const fromProc = g.process?.env?.[name];
          const v = (typeof fromCf === "string" && fromCf) || fromProc || "";
          return {
            found: !!v,
            source: typeof fromCf === "string" && fromCf ? "worker env" : fromProc ? "process.env" : "missing",
            starts: v ? v.slice(0, 13) + "…" : null,
            length: v.length,
            hasSpacesOrQuotes: /[\s"']/.test(v),
          };
        };
        const supa = describe("SUPABASE_SECRET_KEY");
        let supabaseStatus: string = "skipped";
        if (supa.found) {
          const key = ((g.__CF_ENV__?.["SUPABASE_SECRET_KEY"] as string) || g.process?.env?.["SUPABASE_SECRET_KEY"])!;
          const h: Record<string, string> = { apikey: key };
          if (!key.startsWith("sb_")) h["Authorization"] = `Bearer ${key}`;
          const r = await fetch(`${SUPABASE_URL}/rest/v1/state_counts?select=state&limit=1`, { headers: h }).catch(
            (e: unknown) => ({ status: 0, text: async () => String(e) }),
          );
          supabaseStatus = `${r.status} ${(await r.text()).slice(0, 120)}`;
        }
        return Response.json({
          SUPABASE_SECRET_KEY: supa,
          RAZORPAY_KEY_SECRET: describe("RAZORPAY_KEY_SECRET"),
          workerEnvPresent: !!g.__CF_ENV__,
          supabaseStatus,
        });
      },
    },
  },
});
