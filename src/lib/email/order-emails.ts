import 'server-only';
import { asc, eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { orderUrl, reviewUrl, siteUrl } from '@/lib/checkout/site';
import { adminEmail, getBrand, sendEmailResult } from './index';
import {
  adminNewOrderEmail, orderCancelledEmail, orderDeliveredEmail, orderReceivedEmail, orderShippedEmail, paymentApprovedEmail,
  type EmailItem, type EmailOrder, type Rendered,
} from './templates';

export type OrderEmailKind = 'received' | 'approved' | 'shipped' | 'delivered' | 'review_request' | 'cancelled' | 'admin_new_order';
const LABEL: Record<OrderEmailKind, string> = {
  received: 'Pedido recebido', approved: 'Pagamento aprovado', shipped: 'Pedido enviado', delivered: 'Pedido entregue + avalie',
  review_request: 'Lembrete de avaliação', cancelled: 'Pedido cancelado', admin_new_order: 'Novo pedido (admin)',
};

/**
 * Renders and sends one order email, then records it on the order timeline (type 'email', data.kind).
 * Never throws: failures are logged and recorded as an event.
 */
export async function sendOrderEmail(kind: OrderEmailKind, orderId: number, opts: { reason?: string; refunded?: boolean; expired?: boolean } = {}): Promise<boolean> {
  let to = '';
  try {
    const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId)).limit(1);
    if (!o) return false;
    const items: EmailItem[] = await db.select({
      title: schema.orderItems.title, variantTitle: schema.orderItems.variantTitle, imageUrl: schema.orderItems.imageUrl,
      priceCents: schema.orderItems.priceCents, quantity: schema.orderItems.quantity,
    }).from(schema.orderItems).where(eq(schema.orderItems.orderId, orderId)).orderBy(asc(schema.orderItems.id));
    const b = await getBrand();
    const eo = o as EmailOrder;
    const order = orderUrl(o.publicToken);
    let t: Rendered;
    to = o.email;
    switch (kind) {
      case 'received': t = orderReceivedEmail(b, eo, items, { order, pixQr: o.paymentData.pixQrCodeBase64 ? siteUrl(`/api/checkout/pix-qr/?token=${encodeURIComponent(o.publicToken)}`) : null }); break;
      case 'approved': t = paymentApprovedEmail(b, eo, items, { order }); break;
      case 'shipped': t = orderShippedEmail(b, eo, items, { order, track: siteUrl(`/rastreio/?numero=${o.number}&email=${encodeURIComponent(o.email)}`) }); break;
      case 'delivered': t = orderDeliveredEmail(b, eo, items, { order, review: reviewUrl(o.publicToken) }); break;
      case 'review_request': t = orderDeliveredEmail(b, eo, items, { order, review: reviewUrl(o.publicToken) }, true); break;
      case 'cancelled': t = orderCancelledEmail(b, eo, items, { order, store: siteUrl('/') }, opts); break;
      case 'admin_new_order':
        to = await adminEmail();
        t = adminNewOrderEmail(b, eo, items, { admin: siteUrl(`/admin/pedidos/${o.id}/`) });
        break;
    }
    if (!to) throw new Error('sem destinatário (defina o e-mail de avisos em Integrações > Resend)');
    const replyTo = kind === 'admin_new_order' ? o.email : b.contactEmail || undefined;
    const r = await sendEmailResult({ to, subject: t.subject, html: t.html, text: t.text, replyTo });
    await db.insert(schema.orderEvents).values({
      orderId, type: 'email', actor: 'system',
      message: r.ok ? `E-mail "${LABEL[kind]}" ${r.logged ? 'registrado no console (Resend não configurado)' : 'enviado'} para ${to}` : `Falha ao enviar e-mail "${LABEL[kind]}" para ${to}: ${r.error}`,
      data: { kind, ok: r.ok, id: r.id, ...(r.error ? { error: r.error } : {}) },
    });
    return r.ok;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`[email] ${kind} pedido ${orderId}:`, msg);
    await db.insert(schema.orderEvents).values({ orderId, type: 'email', actor: 'system', message: `Falha ao enviar e-mail "${LABEL[kind]}"${to ? ` para ${to}` : ''}: ${msg}`, data: { kind, ok: false, error: msg } }).catch(() => {});
    return false;
  }
}
