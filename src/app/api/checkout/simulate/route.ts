import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { markOrderPaid } from '@/lib/orders';
import { simulatedAllowed } from '@/lib/payments';

// Dev only: "Simular pagamento aprovado" on the order page of a SIMULATED Pix/boleto order.
const Body = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{20,100}$/) });

export async function POST(req: Request) {
  if (!simulatedAllowed()) return Response.json({ ok: false, error: 'Indisponível' }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: 'Dados inválidos' }, { status: 400 });
  const [o] = await db.select({ id: schema.orders.id, provider: schema.orders.paymentProvider, status: schema.orders.status })
    .from(schema.orders).where(eq(schema.orders.publicToken, parsed.data.token)).limit(1);
  if (!o || o.provider !== 'simulated') return Response.json({ ok: false, error: 'Pedido não encontrado' }, { status: 404 });
  if (o.status !== 'pending') return Response.json({ ok: false, error: 'Pedido não está aguardando pagamento' }, { status: 409 });
  await markOrderPaid(o.id, 'simulated');
  return Response.json({ ok: true });
}
