import 'server-only';
// Recovery of a Pix that was made and not paid. The reminders are SCHEDULED at Resend the moment the Pix is made (Vercel Hobby
// only runs a cron once a day) and cancelled when the order is paid, cancelled or the customer asks to stop.
// Each run is one order_events row: type 'email', data { kind: 'recovery', mails: [{ step, id, at }], stopped?: ISO }.
import { and, eq, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { loadIntegration } from '@/lib/integrations/config';
import { getSettings } from '@/lib/settings';
import { recoveryOffer } from '@/lib/checkout/recovery-coupon';
import { reviveUntil } from '@/lib/checkout/revive';
import { cancelScheduledEmail, sendEmailResult } from './index';
import { loadOrderEmail, stopUrl } from './order-emails';
import { recoveryPlan, type RecoveryStep } from './recovery-plan';

type Mail = { step: RecoveryStep; id: string; at: string };
type Run = { kind: 'recovery'; mails: Mail[]; stopped?: string };
const ev = schema.orderEvents;

const stillWaiting = async (orderId: number) => {
  const [o] = await db.select({ status: schema.orders.status, paidAt: schema.orders.paidAt }).from(schema.orders).where(eq(schema.orders.id, orderId)).limit(1);
  return !!o && o.status === 'pending' && !o.paidAt;
};

export async function remindersOff(orderId: number): Promise<boolean> {
  const [r] = await db.select({ id: ev.id }).from(ev).where(and(eq(ev.orderId, orderId), eq(ev.type, 'recovery'), sql`${ev.data}->>'kind' = 'off'`)).limit(1);
  return !!r;
}

/** Cancels what has not left yet: this order and, with `sameCustomer`, every other order of the same e-mail. */
export async function stopRecovery(orderId: number, opts: { sameCustomer?: boolean } = {}): Promise<number> {
  const rows = await db.execute<{ id: number; data: Run; created_at: string }>(sql`
    update order_events set data = data || jsonb_build_object('stopped', now()::text) where id in (
      select e.id from order_events e join orders o on o.id = e.order_id
      where e.type = 'email' and e.data->>'kind' = 'recovery' and e.data->>'stopped' is null and e.created_at > now() - interval '6 days'
        and ${opts.sameCustomer ? sql`lower(o.email) = (select lower(email) from orders where id = ${orderId})` : sql`o.id = ${orderId}`})
    returning id, data, created_at`);
  let n = 0;
  for (const r of rows) {
    for (const m of r.data.mails ?? []) {
      if (Date.parse(m.at) <= Date.now()) continue;
      if (await cancelScheduledEmail(m.id)) n++;
    }
  }
  return n;
}

/** Schedules the reminders of the Pix that is on the order now. Replaces the ones of an older Pix. Never throws. */
export async function scheduleRecovery(orderId: number): Promise<void> {
  try {
    // one sequence per customer: the older unpaid orders of this e-mail go quiet
    await stopRecovery(orderId, { sameCustomer: true });
    if (!(await loadIntegration('resend')).configured) return;
    const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId)).limit(1);
    if (!o || o.status !== 'pending' || o.paidAt || o.paymentMethod !== 'pix' || o.parentOrderId || !o.paymentData.pixQrCode) return;
    if (await remindersOff(orderId)) return;
    const expires = o.paymentData.pixExpiresAt ? Date.parse(o.paymentData.pixExpiresAt) : Date.now() + 30 * 60_000;
    const plan = recoveryPlan(expires, reviveUntil(o.createdAt).getTime());
    if (!plan.length) return;

    // the coupon starts to count when the first e-mail that has it leaves, never before
    const { recovery } = (await getSettings()).offers;
    const withCoupon = (step: RecoveryStep) => step === 'pix_last' || (step === 'pix_day' && recovery.when === 'day');
    const firstCoupon = plan.find(s => withCoupon(s.step));
    const coupon = firstCoupon ? await recoveryOffer(orderId, { startsAt: new Date(firstCoupon.at - 5 * 60_000) }) : null;

    // saved before the first one leaves and after each one, so nothing scheduled is ever lost track of
    const mails: Mail[] = [];
    const [row] = await db.insert(ev).values({ orderId, type: 'email', actor: 'system', message: 'Recuperação do Pix ligada', data: { kind: 'recovery', mails } satisfies Run }).returning({ id: ev.id });
    let error = '';
    for (const s of plan) {
      const m = (await stillWaiting(orderId)) && await loadOrderEmail(s.step, orderId, { coupon: withCoupon(s.step) ? coupon : null });
      if (!m) break;
      const r = await sendEmailResult({ ...m, scheduledAt: new Date(s.at).toISOString(), unsubscribeUrl: stopUrl(o.publicToken) });
      if (!r.ok || !r.id) { error = r.error ?? 'sem número'; break; }
      mails.push({ step: s.step, id: r.id, at: new Date(s.at).toISOString() });
      // `||` keeps a "stopped" written meanwhile by a payment
      await db.update(ev).set({
        message: `Recuperação do Pix ligada: ${mails.length} ${mails.length === 1 ? 'lembrete agendado' : 'lembretes agendados'} (param sozinhos quando ela pagar)`,
        data: sql`${ev.data} || ${JSON.stringify({ mails })}::jsonb`,
      }).where(eq(ev.id, row.id));
    }
    if (error) await db.insert(ev).values({ orderId, type: 'email', actor: 'system', message: `Falha ao agendar lembrete do Pix: ${error}`, data: { kind: 'recovery_error' } });
    // paid (or cancelled) while they were being scheduled: the ones created after that stop also have to go
    if (!(await stillWaiting(orderId))) for (const m of mails) await cancelScheduledEmail(m.id);
  } catch (e) {
    console.error('[email] recuperação do Pix', orderId, e instanceof Error ? e.message : e);
  }
}

/** True when the "Pix venceu" e-mail of this order is already on its way (or left): no second one when the order expires. */
export async function hasExpiredEmail(orderId: number): Promise<boolean> {
  const [r] = await db.execute<{ n: number }>(sql`select count(*)::int as n from order_events
    where order_id = ${orderId} and type = 'email' and ((data->>'kind' = 'recovery' and data->'mails' @> '[{"step":"pix_expired"}]'::jsonb) or (data->>'kind' = 'pix_expired' and data->>'ok' = 'true'))`);
  return Number(r?.n ?? 0) > 0;
}
