import { after } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { reconcilePayment } from '@/lib/payments/apply';
import { rateLimit } from '@/lib/rate-limit';
import { paymentMessage } from '@/lib/payments/messages';

// Polled by /pedido/<token>/ every 5 s while the payment is pending.
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get('token') ?? '';
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return Response.json({ error: 'not found' }, { status: 404 });
  const [o] = await db.select({
    id: schema.orders.id, createdAt: schema.orders.createdAt,
    status: schema.orders.status, paymentStatus: schema.orders.paymentStatus, paymentMethod: schema.orders.paymentMethod,
    paymentData: schema.orders.paymentData, paidAt: schema.orders.paidAt, trackingCode: schema.orders.trackingCode, trackingUrl: schema.orders.trackingUrl,
  }).from(schema.orders).where(eq(schema.orders.publicToken, token)).limit(1);
  if (!o) return Response.json({ error: 'not found' }, { status: 404 });
  // the bank's notice can be late or lost: ask it too (the next poll, 5 s later, shows the result)
  if (o.status === 'pending' && !o.paidAt && Date.now() - o.createdAt.getTime() < 2 * 86_400_000 && await rateLimit(`payment-check:${o.id}`, 1, 12)) {
    after(() => reconcilePayment(o.id).catch(e => console.warn('[order-status] consulta do pagamento', o.id, e instanceof Error ? e.message : e)));
  }
  return Response.json({
    status: o.status, paymentStatus: o.paymentStatus, paymentMethod: o.paymentMethod, paid: !!o.paidAt,
    message: paymentMessage(o.paymentStatus, o.paymentData.statusDetail), trackingCode: o.trackingCode, trackingUrl: o.trackingUrl,
  }, { headers: { 'Cache-Control': 'no-store' } });
}
