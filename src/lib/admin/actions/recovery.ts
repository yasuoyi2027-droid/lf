'use server';
import { eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { stopRecovery } from '@/lib/email/recovery';
import { adminAction, fail } from '../action';

const id = z.number().int().positive();
const ids = z.array(id).min(1).max(500);
const c = schema.abandonedCarts;

export async function markCartContactedAction(cartId: number) {
  return adminAction(async () => { await db.update(c).set({ contactedAt: new Date() }).where(eq(c.id, id.parse(cartId))); });
}

/** WhatsApp button of an unpaid Pix. */
export async function markPixContactedAction(orderId: number) {
  return adminAction(async user => {
    await db.insert(schema.orderEvents).values({ orderId: id.parse(orderId), type: 'recovery', actor: user.email, message: 'Chamou a cliente no WhatsApp para terminar o pagamento', data: { kind: 'contact' } });
  });
}

/** Takes the order off the recovery list and stops its reminders. */
export async function archivePixAction(orderId: number) {
  return adminAction(async user => {
    await db.insert(schema.orderEvents).values({ orderId: id.parse(orderId), type: 'recovery', actor: user.email, message: 'Tirado da lista de recuperação', data: { kind: 'archived' } });
    await stopRecovery(orderId);
  }, { message: 'Tirado da lista. Ela não recebe mais lembretes deste pedido.' });
}

export async function archiveCartAction(cartId: number, archived: boolean) {
  return adminAction(async () => {
    const [r] = await db.select({ status: c.status }).from(c).where(eq(c.id, id.parse(cartId))).limit(1);
    if (!r) fail('Esse carrinho não existe mais.');
    if (r.status === 'recovered') fail('Esse carrinho já virou pedido.');
    await db.update(c).set({ status: archived ? 'archived' : 'open' }).where(eq(c.id, cartId));
  }, { message: archived ? 'Carrinho arquivado.' : 'Carrinho de volta na lista.' });
}

export async function deleteCartAction(cartId: number) {
  return adminAction(async () => { await db.delete(c).where(eq(c.id, id.parse(cartId))); }, { message: 'Carrinho apagado.' });
}

export async function markAlertsAction(alertIds: number[], notified: boolean) {
  return adminAction(async () => {
    await db.update(schema.stockAlerts).set({ notifiedAt: notified ? new Date() : null }).where(inArray(schema.stockAlerts.id, ids.parse(alertIds)));
  });
}

export async function deleteAlertAction(alertId: number) {
  return adminAction(async () => { await db.delete(schema.stockAlerts).where(eq(schema.stockAlerts.id, id.parse(alertId))); }, { message: 'Pedido de aviso apagado.' });
}
