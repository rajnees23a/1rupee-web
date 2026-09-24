/**
 * SERVER ONLY. Read an environment variable / secret.
 *  - Cloudflare Workers (live site): from the `env` object the Worker receives (see src/server.ts)
 *  - Node (npm run dev): from process.env, which Vite fills from .env.local
 */
export function env(name: string): string | undefined {
  const g = globalThis as {
    __CF_ENV__?: Record<string, unknown>;
    process?: { env?: Record<string, string | undefined> };
  };
  const cf = g.__CF_ENV__?.[name];
  if (typeof cf === "string" && cf) return cf;
  return g.process?.env?.[name] || undefined;
}
