import 'server-only';
import { and, eq, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { meFetch, meToken, type MeTracking } from '@/lib/shipping/melhorenvio';

// Public order tracking (/rastreio/ on the storefront). Sanitized: no name, address, CPF, e-mail or payment data.
type Order = typeof schema.orders.$inferSelect;

export type TrackingStep = { key: 'created' | 'paid' | 'processing' | 'shipped' | 'delivered'; label: string; done: boolean; current: boolean; date: string | null };
export type PublicTracking = {
  number: number;
  status: Order['status'];
  statusLabel: string;
  cancelled: boolean;
  createdAt: string;
  steps: TrackingStep[];
  shipping: { carrier: string; service: string; days: number | null } | null;
  trackingCode: string | null;
  trackingUrl: string | null;
  /** Melhor Envio label status, when the label was bought through it */
  carrier: { status: string; statusLabel: string; postedAt: string | null; deliveredAt: string | null } | null;
  /** only when the person proved she is the buyer (order number + e-mail); empty for a lookup by tracking code */
  items: { title: string; variantTitle: string | null; quantity: number; imageUrl: string | null; priceCents: number }[];
  totalCents: number | null;
};

const STATUS_LABEL: Record<Order['status'], string> = {
  pending: 'Aguardando pagamento', paid: 'Pagamento aprovado', processing: 'Em separação', shipped: 'Enviado',
  delivered: 'Entregue', cancelled: 'Cancelado', refunded: 'Estornado',
};
const ME_LABEL: Record<string, string> = {
  pending: 'Etiqueta pendente', released: 'Etiqueta gerada, aguardando postagem', posted: 'Postado / em trânsito',
  delivered: 'Entregue', canceled: 'Etiqueta cancelada', undelivered: 'Não entregue (fale com a gente)',
};

const meCache = new Map<string, { at: number; v: PublicTracking['carrier'] }>();
async function carrierStatus(labelId: string | null): Promise<PublicTracking['carrier']> {
  if (!labelId || !(await meToken())) return null;
  const hit = meCache.get(labelId);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.v;
  try {
    const data = await meFetch<MeTracking>('/api/v2/me/shipment/tracking', { body: { orders: [labelId] }, timeoutMs: 6000 });
    const t = data[labelId];
    const v = t ? { status: t.status, statusLabel: ME_LABEL[t.status] ?? t.status, postedAt: t.posted_at ?? null, deliveredAt: t.delivered_at ?? null } : null;
    meCache.set(labelId, { at: Date.now(), v });
    return v;
  } catch { return null; }
}

export async function findTrackableOrder(q: { number: number; email: string } | { code: string }): Promise<Order | null> {
  const where = 'code' in q
    ? eq(schema.orders.trackingCode, q.code.trim().toUpperCase())
    : and(eq(schema.orders.number, q.number), sql`lower(${schema.orders.email}) = ${q.email.trim().toLowerCase()}`);
  const [o] = await db.select().from(schema.orders).where(where).limit(1);
  return o ?? null;
}

export async function publicTracking(o: Order, opts: { withItems: boolean } = { withItems: false }): Promise<PublicTracking> {
  const [items, [processing]] = await Promise.all([
    opts.withItems
      ? db.select({ title: schema.orderItems.title, variantTitle: schema.orderItems.variantTitle, quantity: schema.orderItems.quantity, imageUrl: schema.orderItems.imageUrl, priceCents: schema.orderItems.priceCents })
        .from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id))
      : Promise.resolve([]),
    db.select({ at: schema.orderEvents.createdAt }).from(schema.orderEvents)
      .where(and(eq(schema.orderEvents.orderId, o.id), eq(schema.orderEvents.type, 'status'), sql`${schema.orderEvents.message} like '%Em separação%'`)).limit(1),
  ]);
  const cancelled = o.status === 'cancelled' || o.status === 'refunded';
  const rank = { pending: 0, paid: 1, processing: 2, shipped: 3, delivered: 4, cancelled: -1, refunded: -1 }[o.status];
  const reached = cancelled ? (o.paidAt ? 1 : 0) : rank;
  const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
  const defs: [TrackingStep['key'], string, string | null][] = [
    ['created', 'Pedido recebido', iso(o.createdAt)],
    ['paid', 'Pagamento aprovado', iso(o.paidAt)],
    ['processing', 'Em separação', iso(processing?.at) ?? (reached >= 2 ? iso(o.paidAt) : null)],
    ['shipped', 'Enviado', iso(o.shippedAt)],
    ['delivered', 'Entregue', iso(o.deliveredAt)],
  ];
  const steps = defs.map(([key, label, date], i) => ({ key, label, done: i <= reached, current: !cancelled && i === reached, date: i <= reached ? date : null }));
  return {
    number: o.number, status: o.status, statusLabel: STATUS_LABEL[o.status], cancelled, createdAt: o.createdAt.toISOString(), steps,
    shipping: o.shipping ? { carrier: o.shipping.carrier, service: o.shipping.name, days: o.shipping.days ?? null } : null,
    trackingCode: o.trackingCode, trackingUrl: o.trackingUrl,
    carrier: cancelled ? null : await carrierStatus(o.shippingLabelId),
    items,
    totalCents: opts.withItems ? o.totalCents : null,
  };
}
