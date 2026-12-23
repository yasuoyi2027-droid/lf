import { z } from 'zod';
import { queueAlert } from '@/lib/alerts';
import { ipKey, rateLimit } from '@/lib/rate-limit';

// A page broke in the customer's browser (error.tsx). Only the kind of page is told: nothing typed by a stranger reaches the owner.
const Body = z.object({ page: z.enum(['loja', 'produto', 'checkout', 'pedido']) });
export async function POST(req: Request) {
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return new Response(null, { status: 400 });
  if (!(await rateLimit(`erro:${await ipKey()}`, 5, 3600))) return new Response(null, { status: 429 });
  const where = { loja: 'uma página da loja', produto: 'a página de um produto', checkout: 'a finalização da compra', pedido: 'a página do pedido' }[b.data.page];
  queueAlert({ title: '🟠 Uma cliente viu a tela de erro', lines: [`Travou ${where} no aparelho dela.`], key: `browser:${b.data.page}`, every: 3600 });
  return new Response(null, { status: 204 });
}
