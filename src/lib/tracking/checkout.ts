import 'server-only';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { loadTrackingConfig } from './config';
import { consentFrom, readBrowserContext, toOrderTracking } from './context';
import { queueConversion } from './index';
import { mayTrackWith, type TrackEvent } from './types';
import { scrubUrl } from './url';

/** Called by createOrder (inside the checkout request): browser context saved in orders.tracking. Never throws. */
export async function captureCheckoutContext(): Promise<Record<string, string | boolean | undefined>> {
  try {
    const cfg = await loadTrackingConfig();
    return toOrderTracking(await readBrowserContext({ ga4Id: cfg.google?.ga4Id, beforeAnswer: cfg.options.pixelWhen === 'visit' }));
  } catch (e) {
    console.error('[tracking] contexto do checkout', e);
    return {};
  }
}

/* ---------------- browser -> server events (/api/t and /api/track) ---------------- */

const Item = z.object({ id: z.string().max(64), name: z.string().max(200).optional(), priceCents: z.number().int().nonnegative().max(100_000_000).optional(), quantity: z.number().int().positive().max(999) });
export const BrowserEventSchema = z.object({
  event: z.enum(['PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout', 'AddPaymentInfo']),
  eventId: z.string().regex(/^[A-Za-z0-9_.:-]{6,100}$/),
  url: z.string().url().max(1000).optional(),
  referrer: z.string().max(1000).optional(),
  data: z.object({
    valueCents: z.number().int().nonnegative().max(100_000_000).optional(),
    items: z.array(Item).max(50).optional(),
    paymentType: z.enum(['pix', 'credit_card', 'boleto']).optional(),
  }).optional(),
});
export type BrowserEventInput = z.infer<typeof BrowserEventSchema>;

const sameOrigin = (url: string | undefined, req: Request) => {
  if (!url) return undefined;
  try { return new URL(url).host === new URL(req.url).host || new URL(url).host === req.headers.get('host') ? url : undefined; } catch { return undefined; }
};

/**
 * Validates one browser event and queues the server copy (same event_id). Never after a "Recusar"; before the answer only when the owner chose so (pixelWhen).
 * Also makes sure the first-party _fbp/_fbc cookies exist (Meta recommends setting them server-side when the pixel is blocked).
 * Returns cookies to set on the response.
 */
export async function handleBrowserEvent(req: Request, input: BrowserEventInput): Promise<{ queued: boolean; setCookies: { name: string; value: string }[] }> {
  const jar = await cookies();
  if (consentFrom(jar) === 'declined') return { queued: false, setCookies: [] };
  const ua = req.headers.get('user-agent') || '';
  if (/bot|crawl|spider|preview|lighthouse|headless/i.test(ua)) return { queued: false, setCookies: [] };
  const cfg = await loadTrackingConfig();
  if (!cfg.meta && !cfg.tiktok && !cfg.google) return { queued: false, setCookies: [] };
  const beforeAnswer = cfg.options.pixelWhen === 'visit';
  if (!mayTrackWith(consentFrom(jar), beforeAnswer)) return { queued: false, setCookies: [] };
  const browser = await readBrowserContext({ ga4Id: cfg.google?.ga4Id, url: sameOrigin(input.url, req), beforeAnswer });
  if (input.referrer) browser.referrer = scrubUrl(input.referrer);
  const setCookies: { name: string; value: string }[] = [];
  if (cfg.meta) {
    if (!browser.fbp) { browser.fbp = `fb.1.${Date.now()}.${Math.floor(1e9 + Math.random() * 9e9)}`; setCookies.push({ name: '_fbp', value: browser.fbp }); }
    if (browser.fbc && !jar.get('_fbc')) setCookies.push({ name: '_fbc', value: browser.fbc });
  }
  const d = input.data ?? {};
  queueConversion(input.event as TrackEvent, {
    eventId: input.eventId, browser,
    data: { valueCents: d.valueCents, currency: 'BRL', items: d.items, paymentType: d.paymentType },
  });
  return { queued: true, setCookies };
}

export const trackingCookieOptions = (req: Request) => ({
  maxAge: 60 * 60 * 24 * 90, httpOnly: false, sameSite: 'lax' as const, secure: new URL(req.url).protocol === 'https:', path: '/',
});
