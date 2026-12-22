'use server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { decrypt } from '@/lib/crypto';
import { addOrderEvent, cancelOrder, markOrderDelivered, markOrderShipped, setOrderStatus } from '@/lib/orders';
import { buyShippingLabel, syncTracking } from '@/lib/shipping';
import { logSecurity } from '@/lib/security-log';
import { adminAction, fail, lifecycle } from '../action';

const id = z.number().int().positive();

async function loadOrder(orderId: number) {
  const [order] = await db.select({ id: schema.orders.id, number: schema.orders.number, status: schema.orders.status, paymentStatus: schema.orders.paymentStatus, cpf: schema.orders.cpfEncrypted })
    .from(schema.orders).where(eq(schema.orders.id, id.parse(orderId))).limit(1);
  if (!order) fail('Pedido não encontrado.');
  return order;
}

export async function markProcessingAction(orderId: number) {
  return adminAction(async user => {
    const order = await loadOrder(orderId);
    if (order.status !== 'paid') fail('Só pedidos pagos podem ir para separação.');
    await lifecycle(setOrderStatus(order.id, 'processing', user.email));
  }, { message: 'Pedido marcado como em separação.' });
}

const shipSchema = z.object({
  code: z.union([z.literal(''), z.string().trim().min(4, 'O código de rastreio parece curto demais.').max(60)]),
  url: z.union([z.literal(''), z.string().trim().url('Link de rastreio inválido.').max(500).refine(u => /^https:\/\//i.test(u), 'O link de rastreio precisa começar com https://')]),
});

export async function markShippedAction(orderId: number, input: { code: string; url: string }) {
  return adminAction(async user => {
    const order = await loadOrder(orderId);
    if (!['paid', 'processing', 'shipped'].includes(order.status)) fail('Este pedido não pode ser enviado (ainda não foi pago ou foi cancelado).');
    const d = shipSchema.parse(input);
    await lifecycle(markOrderShipped(order.id, d.code.toUpperCase(), d.url || null, user.email));
  }, { message: input.code?.trim() ? 'Pedido enviado! A cliente recebeu o rastreio por e-mail.' : 'Pedido marcado como enviado.' });
}

export async function markDeliveredAction(orderId: number) {
  return adminAction(async user => {
    const order = await loadOrder(orderId);
    if (order.status !== 'shipped') fail('Só pedidos enviados podem ser marcados como entregues.');
    await lifecycle(markOrderDelivered(order.id, user.email));
  }, { message: 'Pedido marcado como entregue.' });
}

export async function cancelOrderAction(orderId: number, input: { refund: boolean; reason: string }) {
  return adminAction(async user => {
    const order = await loadOrder(orderId);
    if (['cancelled', 'refunded'].includes(order.status)) fail('Este pedido já foi cancelado.');
    const reason = z.string().trim().max(500).parse(input.reason ?? '');
    const refund = !!input.refund && order.paymentStatus === 'approved';
    return lifecycle(cancelOrder(order.id, user.email, { refund, reason: reason || undefined }));
  }, { message: 'Pedido cancelado.' });
}

export async function addOrderNoteAction(orderId: number, note: string) {
  return adminAction(async user => {
    const order = await loadOrder(orderId);
    const text = z.string().trim().min(1, 'Escreva a nota.').max(2000).parse(note);
    await lifecycle(addOrderEvent(order.id, 'note', text, user.email));
  }, { message: 'Nota adicionada.' });
}

export async function saveAdminNoteAction(orderId: number, note: string) {
  return adminAction(async () => {
    const order = await loadOrder(orderId);
    const text = z.string().trim().max(5000).parse(note);
    await db.update(schema.orders).set({ adminNote: text || null, updatedAt: new Date() }).where(eq(schema.orders.id, order.id));
  }, { message: 'Observação salva.' });
}

/** Owner only: shows the full CPF. */
export async function revealCpfAction(orderId: number) {
  return adminAction<string>(async me => {
    const order = await loadOrder(orderId);
    if (!order.cpf) fail('Este pedido não tem CPF.');
    await logSecurity('cpf', { userId: me.id, who: me.name, detail: `Pedido #${order.number}` });
    const cpf = decrypt(order.cpf).replace(/\D/g, '');
    return cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  }, { owner: true, message: '', revalidate: false });
}

/** Buys (or re-prints) the Melhor Envio label. Returns the printable label URL. */
export async function buyLabelAction(orderId: number) {
  return adminAction<string>(async user => {
    const order = await loadOrder(orderId);
    const r = await lifecycle(buyShippingLabel(order.id, user.email));
    return r.labelUrl;
  }, { message: 'Etiqueta pronta. Abrindo para imprimir…' });
}

/** Asks Melhor Envio for new codes and deliveries (the daily job does the same by itself). */
export async function syncTrackingAction() {
  const r = await adminAction(async () => syncTracking());
  if (!r.ok) return r;
  const { shipped = 0, delivered = 0 } = r.data ?? {};
  return { ...r, message: shipped || delivered ? `${shipped} ${shipped === 1 ? 'enviado' : 'enviados'} e ${delivered} ${delivered === 1 ? 'entregue' : 'entregues'}.` : 'Tudo em dia. Nenhuma novidade.' };
}

const tagSchema = z.array(z.string().trim().min(1).max(40)).max(20);

/** Order tags are kept in the timeline (type "tags"), through the order lifecycle lib. */
export async function saveOrderTagsAction(orderId: number, tags: string[]) {
  return adminAction(async user => {
    const order = await loadOrder(orderId);
    const clean = [...new Set(tagSchema.parse(tags).map(t => t.toLowerCase()))];
    await lifecycle(addOrderEvent(order.id, 'tags', clean.length ? `Tags: ${clean.join(', ')}` : 'Tags removidas', user.email, { tags: clean }));
  }, { message: 'Tags salvas.' });
}
