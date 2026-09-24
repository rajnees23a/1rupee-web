/** SERVER ONLY. Read an environment variable (Node in dev, Cloudflare Workers via nitro in prod). */
export function env(name: string): string | undefined {
  const p = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return p?.env?.[name] || undefined;
}
