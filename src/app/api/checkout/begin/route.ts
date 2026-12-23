import { z } from 'zod';
import { track } from '@/lib/analytics';
import { rateLimit, ipKey } from '@/lib/rate-limit';

// Checkout page beacon: records 'begin_checkout' once the cart is known to be non-empty.
const Body = z.object({ valueCents: z.number().int().nonnegative().max(100_000_000).optional() });

export async function POST(req: Request) {
  if (!(await rateLimit(`begin:${await ipKey()}`, 20, 60))) return new Response(null, { status: 204 });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  await track('begin_checkout', { path: '/checkout/', valueCents: parsed.success ? parsed.data.valueCents : undefined });
  return new Response(null, { status: 204 });
}
