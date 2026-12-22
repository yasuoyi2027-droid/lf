'use client';
import { newEventId, pixel, serverCopyMode, trackEvent, type ServerCopy } from './pixel';

// First-party analytics beacon (see src/app/api/t/route.ts). Fire-and-forget; never throws.
// page_view / product_view also feed the ad pixels: browser pixel (after consent) + the server copy for the
// Conversions API, which rides in the same beacon (`pixel` field) with the same event_id.
export function beacon(type: 'page_view' | 'product_view' | 'add_to_cart', data: { path?: string; productId?: number; valueCents?: number; name?: string } = {}) {
  try {
    let px: ServerCopy | undefined;
    if (type === 'page_view' || type === 'product_view') {
      const event = type === 'page_view' ? 'PageView' : 'ViewContent';
      const eventId = newEventId(type === 'page_view' ? 'pv' : 'vc');
      const d = type === 'product_view' && data.productId
        ? { valueCents: data.valueCents, currency: 'BRL', items: [{ id: String(data.productId), name: data.name, priceCents: data.valueCents, quantity: 1 }] }
        : {};
      pixel.track(event, d, eventId);
      const copy: ServerCopy = { event, eventId, url: location.href, referrer: document.referrer || undefined, data: d };
      if (serverCopyMode(copy) === 'now') px = copy;
    }
    const { name: _name, ...rest } = data; void _name;
    const body = JSON.stringify({ type, path: data.path ?? location.pathname + location.search, ...rest, ...(px ? { pixel: px } : {}) });
    if (navigator.sendBeacon?.('/api/t/', new Blob([body], { type: 'application/json' }))) return;
    fetch('/api/t/', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => {});
  } catch {}
}

/** Add to cart for the ad pixels: browser pixel + Conversions API copy, same event_id. */
export function pixelAddToCart(valueCents: number, contentId: number, name: string) {
  try {
    trackEvent('AddToCart', { valueCents, currency: 'BRL', items: [{ id: String(contentId), name, priceCents: valueCents, quantity: 1 }] });
  } catch {}
}
