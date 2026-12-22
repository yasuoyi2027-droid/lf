import 'server-only';
import { safeEqual } from '@/lib/crypto';

/** Vercel Cron sends "Authorization: Bearer <CRON_SECRET>" automatically when CRON_SECRET is set. */
export function cronAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) { console.error('[cron] CRON_SECRET não configurado'); return false; }
  return safeEqual(req.headers.get('authorization') ?? '', `Bearer ${secret}`);
}

export const unauthorized = () => Response.json({ error: 'unauthorized' }, { status: 401 });
