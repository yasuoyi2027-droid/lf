import 'server-only';
import { sql } from 'drizzle-orm';
import { db } from './db';
import { ipBlock } from './shield';

/**
 * Fixed-window rate limit stored in Postgres (works on Vercel without Redis).
 * Returns true when the action is allowed.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const rows = await db.execute<{ count: number }>(sql`
    insert into rate_limits (key, count, window_start) values (${key}, 1, now())
    on conflict (key) do update set
      count = case when rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}) then 1 else rate_limits.count + 1 end,
      window_start = case when rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}) then now() else rate_limits.window_start end
    returning count`);
  return Number(rows[0]?.count ?? 1) <= limit;
}

/** The caller, for rate-limit keys: the address (IPv4) or its whole /64 block (IPv6). */
export const ipKey = async () => ipBlock(await clientIp());

export async function clientIp(): Promise<string> {
  const { headers } = await import('next/headers');
  const h = await headers();
  // On Vercel the edge sets x-real-ip / x-forwarded-for itself (a client cannot forge them). Elsewhere (local) the
  // first X-Forwarded-For value is used. Do not put another proxy (e.g. Cloudflare orange cloud) in front of Vercel.
  if (process.env.VERCEL) return (h.get('x-real-ip') ?? h.get('x-vercel-forwarded-for')?.split(',')[0] ?? h.get('x-forwarded-for')?.split(',')[0] ?? 'unknown').trim();
  return (h.get('x-forwarded-for')?.split(',')[0] ?? h.get('x-real-ip') ?? 'unknown').trim();
}
