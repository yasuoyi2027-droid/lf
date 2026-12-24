import { z } from 'zod';
import { cartSuggestions } from '@/lib/offers';
import { rateLimit, ipKey } from '@/lib/rate-limit';

// "Aproveite e leve também" in the cart drawer.
const Body = z.object({ productIds: z.array(z.number().int().positive()).max(50), variantIds: z.array(z.number().int().positive()).max(100).default([]) });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ title: '', items: [] }, { status: 400 });
  if (!(await rateLimit(`cart-recs:${await ipKey()}`, 60, 60))) return Response.json({ title: '', items: [] }, { status: 429 });
  return Response.json(await cartSuggestions(parsed.data.productIds, parsed.data.variantIds), { headers: { 'Cache-Control': 'no-store' } });
}
