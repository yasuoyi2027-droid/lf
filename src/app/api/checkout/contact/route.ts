import { after } from 'next/server';
import { z } from 'zod';
import { saveCheckoutContact, sendCartReminders } from '@/lib/carts';
import { CustomerSchema } from '@/lib/checkout/validation';
import { rateLimit, ipKey } from '@/lib/rate-limit';

// Checkout step 1 finished ("Continuar"): saves the cart so the store can help who stops halfway. The CPF is never sent here.
const Body = z.object({
  contact: CustomerSchema.omit({ cpf: true }),
  items: z.array(z.object({ variantId: z.number().int().positive(), quantity: z.number().int().min(1).max(99) })).min(1).max(50),
});

export async function POST(req: Request) {
  const done = new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  if (!(await rateLimit(`cart:${await ipKey()}`, 20, 3600))) return done;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return done;
  try {
    const { email, name, phone, acceptsMarketing } = parsed.data.contact;
    await saveCheckoutContact({ email, name, phone, acceptsMarketing: !!acceptsMarketing }, parsed.data.items);
    after(() => sendCartReminders(10).catch(e => console.error('[carrinho] lembretes', e instanceof Error ? e.message : e)));
  } catch (e) { console.error('[carrinho] salvar', e instanceof Error ? e.message : e); }
  return done;
}
