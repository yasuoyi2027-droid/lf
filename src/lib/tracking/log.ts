import 'server-only';
import { eq, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { TRACK_LOG_KEY, type Delivery, type Platform } from './types';

const KEEP = 50;
export type TrackLog = Partial<Record<Platform, Delivery[]>>;

/** Prepends deliveries to settings 'admin.tracking.log' (last 50 per platform), atomically in one statement. */
export async function appendDeliveries(entries: { platform: Platform; delivery: Delivery }[]): Promise<void> {
  if (!entries.length) return;
  try {
    await db.transaction(async tx => {
      await tx.execute(sql`insert into settings (key, value) values (${TRACK_LOG_KEY}, '{}'::jsonb) on conflict (key) do nothing`);
      const [row] = await tx.select().from(schema.settings).where(eq(schema.settings.key, TRACK_LOG_KEY)).for('update');
      const log = { ...((row?.value ?? {}) as TrackLog) };
      for (const { platform, delivery } of entries) log[platform] = [delivery, ...(log[platform] ?? [])].slice(0, KEEP);
      await tx.update(schema.settings).set({ value: log, updatedAt: new Date() }).where(eq(schema.settings.key, TRACK_LOG_KEY));
    });
  } catch (e) { console.error('[tracking] log', e); }
}

export async function readDeliveries(): Promise<TrackLog> {
  const [row] = await db.select().from(schema.settings).where(eq(schema.settings.key, TRACK_LOG_KEY));
  return (row?.value ?? {}) as TrackLog;
}

/** Order timeline entry (order_events type 'tracking', data.kind 'conversion'). */
export async function logOrderDelivery(orderId: number, platform: Platform, d: Delivery): Promise<void> {
  const name = platform === 'meta' ? 'Meta' : platform === 'tiktok' ? 'TikTok' : 'Google';
  try {
    await db.insert(schema.orderEvents).values({
      orderId, type: 'tracking', actor: 'system',
      message: d.ok ? `${name}: ${d.event} enviado pela API de conversões` : `${name}: falha ao enviar ${d.event}: ${d.message}`,
      data: { kind: 'conversion', platform, event: d.event, eventId: d.eventId, ok: d.ok, status: d.status ?? null, attempts: d.attempts ?? null, ...(d.ok ? {} : { error: d.message }) },
    });
  } catch (e) { console.error('[tracking] order event', e); }
}
