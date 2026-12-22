import { z } from 'zod';
import { rateLimit, ipKey } from '@/lib/rate-limit';
import { priceCart } from '@/lib/checkout/pricing';
import { publicOption } from '@/lib/shipping';
import { onlyDigits } from '@/lib/checkout/validation';

// Contract used by the storefront product page:
//   POST { cep, items: [{ variantId, quantity }] } -> { options: [{ id, name, carrier, priceCents, days }] }
const Body = z.object({
  cep: z.string().max(12).transform(onlyDigits).refine(s => s.length === 8, 'CEP inválido'),
  items: z.array(z.object({ variantId: z.number().int().positive(), quantity: z.number().int().min(1).max(99) })).min(1).max(50),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos', options: [] }, { status: 400 });
  if (!(await rateLimit(`ship-quote:${await ipKey()}`, 60, 60))) return Response.json({ error: 'Muitas consultas. Tente em 1 minuto.', options: [] }, { status: 429 });
  const pricing = await priceCart({ items: parsed.data.items, cep: parsed.data.cep });
  return Response.json({ options: pricing.shippingOptions.map(publicOption) }, { headers: { 'Cache-Control': 'no-store' } });
}
