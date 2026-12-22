import 'server-only';
import { cookies, headers } from 'next/headers';
import { db, schema } from './db';

// First-party, anonymous analytics for the conversion test. No personal data is stored.
// Cookies (set by src/proxy.ts on the first visit):
//   lf_sid  random anonymous session id (1 year)
//   lf_utm  JSON attribution {source, medium, campaign, content, term, referrer, src, sck, fbclid, gclid, ttclid} (30 days; a new campaign click overrides)
export const SID_COOKIE = 'lf_sid';
export const UTM_COOKIE = 'lf_utm';

export type EventType = 'page_view' | 'product_view' | 'add_to_cart' | 'begin_checkout' | 'purchase';
export type Utm = {
  source?: string; medium?: string; campaign?: string; content?: string; term?: string; referrer?: string;
  src?: string; sck?: string; fbclid?: string; gclid?: string; ttclid?: string; // UTMify / ad click ids
};

export async function readAttribution(): Promise<{ sessionId: string | null; utm: Utm }> {
  const c = await cookies();
  let utm: Utm = {};
  try { utm = JSON.parse(c.get(UTM_COOKIE)?.value || '{}'); } catch {}
  return { sessionId: c.get(SID_COOKIE)?.value ?? null, utm };
}

export async function track(type: EventType, data: { path?: string; productId?: number; orderId?: number; valueCents?: number } = {}) {
  try {
    const { sessionId, utm } = await readAttribution();
    if (!sessionId) return;
    const ua = (await headers()).get('user-agent') || '';
    if (/bot|crawl|spider|preview|lighthouse|headless/i.test(ua)) return;
    await db.insert(schema.analyticsEvents).values({
      type, sessionId, path: data.path?.slice(0, 500), productId: data.productId, orderId: data.orderId, valueCents: data.valueCents,
      utmSource: utm.source, utmMedium: utm.medium, utmCampaign: utm.campaign, referrer: utm.referrer?.slice(0, 500),
      device: /mobile|android|iphone/i.test(ua) ? 'mobile' : 'desktop',
    });
  } catch (e) { console.error('[analytics]', e); }
}
