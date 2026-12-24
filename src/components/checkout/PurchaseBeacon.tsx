'use client';
import { useEffect } from 'react';
import { pixel, type PixelUser } from '@/components/store/pixel';
import { PURCHASE_PATHS } from '@/lib/tracking/url';
import type { Platform, TrackData } from '@/lib/tracking/types';

export type PurchaseMessage = { eventId: string; data: TrackData; user: PixelUser; only: Platform[] };
const READY = 'zalie:purchase-ready', SEND = 'zalie:purchase', DONE = 'zalie:purchase-done';

/** Order page: fires the browser Purchase from a hidden page without the token in its address. Resolves when it was fired. */
export function sendPurchase(stage: keyof typeof PURCHASE_PATHS, purchase: PurchaseMessage): Promise<void> {
  return new Promise((resolve, reject) => {
    const f = document.createElement('iframe');
    f.src = PURCHASE_PATHS[stage];
    f.referrerPolicy = 'no-referrer';
    f.hidden = true; f.tabIndex = -1; f.title = 'Medição da compra';
    const end = (ok: boolean) => { window.removeEventListener('message', on); clearTimeout(t); if (ok) resolve(); else { f.remove(); reject(new Error('purchase')); } };
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== f.contentWindow) return;
      if (e.data?.type === READY) f.contentWindow?.postMessage({ type: SEND, purchase }, location.origin);
      else if (e.data?.type === DONE) end(true); // stays in the page: the pixels still finish their requests
    };
    const t = setTimeout(() => end(false), 20_000);
    window.addEventListener('message', on);
    document.body.appendChild(f);
  });
}

/** The hidden page itself. */
export function PurchaseBeacon() {
  useEffect(() => {
    if (window.parent === window) { location.replace('/'); return; } // someone opened the address by hand
    const parent = window.parent;
    const on = async (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== parent || e.data?.type !== SEND) return;
      window.removeEventListener('message', on);
      const p = e.data.purchase as PurchaseMessage;
      await pixel.init();
      pixel.track('Purchase', p.data, p.eventId, p.user, p.only);
      parent.postMessage({ type: DONE }, location.origin);
    };
    window.addEventListener('message', on);
    parent.postMessage({ type: READY }, location.origin);
    return () => window.removeEventListener('message', on);
  }, []);
  return null;
}
