import { z } from 'zod';
import { touchPresence } from '@/lib/presence';
import { ipKey, rateLimit } from '@/lib/rate-limit';

// "I'm here" ping from the store and the checkout, every 30 s while the page is on screen (Presence.tsx).
const Body = z.object({ path: z.string().startsWith('/').max(500) });

export async function POST(req: Request) {
  // generous: many phones share one address on mobile networks. Above that, silently ignored
  if (!(await rateLimit(`online:${await ipKey()}`, 240, 60))) return new Response(null, { status: 204 });
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return new Response(null, { status: 400 });
  await touchPresence(p.data.path).catch(e => console.error('[online]', e));
  return new Response(null, { status: 204 });
}
