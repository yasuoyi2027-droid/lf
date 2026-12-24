'use client';
// Browser side of the conversion tracking. Every fbq / ttq / gtag call goes through `pixel.track(event, data, eventId)`.
// Nothing third-party loads after a "Recusar", nor before the answer unless the owner chose so (Marketing > "Quando o pixel começa a contar"). The pixel ids come from /api/track/config/
// (public ids only, never tokens). Each event uses an event_id that the server copy (Conversions API) repeats, so the
// platforms count it once. See src/lib/tracking/ for the server side.
import { mayTrackWith, type Platform, type PublicTrackingConfig, type TrackData, type TrackEvent } from '@/lib/tracking/types';
import { isSecretPath, scrubUrl } from '@/lib/tracking/url';

/* ---------------- consent (localStorage + cookie the server reads) ---------------- */

export type Consent = 'accepted' | 'declined';
const CONSENT_KEY = 'lf_consent_v1';
const CONSENT_COOKIE = 'lf_consent';
const listeners = new Set<() => void>();

export function readConsent(): Consent | null {
  try { const v = localStorage.getItem(CONSENT_KEY); return v === 'accepted' || v === 'declined' ? v : null; } catch { return null; }
}
function writeConsentCookie(v: Consent) {
  try { document.cookie = `${CONSENT_COOKIE}=${v}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`; } catch { /* ignore */ }
}
export function setConsent(v: Consent) {
  try { localStorage.setItem(CONSENT_KEY, v); } catch { /* ignore */ }
  writeConsentCookie(v);
  listeners.forEach(l => l());
  if (v === 'accepted') void pixel.init(); else pixel.drop();
}
export const subscribeConsent = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** Visitors who answered before the cookie existed: copy localStorage -> cookie so the server sees it. */
export function syncConsentCookie() {
  const v = readConsent();
  if (v && !document.cookie.split('; ').some(c => c === `${CONSENT_COOKIE}=${v}`)) writeConsentCookie(v);
}

/* ---------------- ids ---------------- */

export function newEventId(prefix: string): string {
  const rnd = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().replace(/-/g, '').slice(0, 16) : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now().toString(36)}_${rnd}`;
}

/* ---------------- loader ---------------- */

type W = Window & {
  fbq?: ((...a: unknown[]) => void) & { disablePushState?: boolean };
  ttq?: { page: () => void; track: (...a: unknown[]) => void; identify: (...a: unknown[]) => void; load: (id: string) => void };
  gtag?: (...a: unknown[]) => void;
  dataLayer?: unknown[];
};
// Order status / review pages carry a secret token in the URL: no browser pixel runs there (the vendor scripts read
// location.href by themselves); the server copy is sent with a scrubbed URL instead.
const onTokenPage = () => isSecretPath(location.pathname);
const safe = (s: string | null | undefined) => (s ?? '').replace(/[^A-Za-z0-9_-]/g, '');

let cfg: PublicTrackingConfig | null = null;
let state: 'idle' | 'loading' | 'ready' | 'off' = 'idle';
let asked: Promise<PublicTrackingConfig | null> | null = null;
/** Public ids + whether the pixels run before the cookie answer. Asked once per page load. */
const getConfig = () => (asked ??= fetch('/api/track/config/', { cache: 'no-store' }).then(r => (r.ok ? (r.json() as Promise<PublicTrackingConfig>) : null)).catch(() => null));

/** May this visitor be measured now? */
export async function mayTrack(): Promise<boolean> {
  const c = readConsent();
  return c ? c === 'accepted' : mayTrackWith(c, !!(await getConfig())?.beforeAnswer);
}
const queue: (() => void)[] = [];

// The page CSP is nonce-based: inline snippets carry the page's nonce (read from a Next.js script tag).
const pageNonce = () => (document.querySelector('script[nonce]') as HTMLScriptElement | null)?.nonce || '';
function inline(id: string, code: string) {
  if (document.getElementById(id)) return;
  const s = document.createElement('script');
  s.id = id; s.text = code;
  const n = pageNonce(); if (n) s.nonce = n;
  document.head.appendChild(s);
}
function external(id: string, src: string) {
  if (document.getElementById(id)) return;
  const s = document.createElement('script');
  s.id = id; s.async = true; s.src = src;
  document.head.appendChild(s);
}

function inject(c: PublicTrackingConfig) {
  const meta = safe(c.meta?.pixelId), tt = safe(c.tiktok?.pixelCode), ga = safe(c.google?.ga4Id), ads = safe(c.google?.adsId);
  if (meta) {
    // disablePushState: we send PageView ourselves on route changes (with an event_id), so fbevents must not add its own
    inline('lf-meta', `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq.disablePushState=true;fbq('init','${meta}');`);
  }
  if (tt) {
    inline('lf-tt', `!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e,n){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};var o=document.createElement("script");o.type="text/javascript";o.async=!0;o.src=i+"?sdkid="+e+"&lib="+t;var a=document.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${tt}');}(window,document,'ttq');`);
  }
  if (ga || ads) {
    external('lf-gtag-src', `https://www.googletagmanager.com/gtag/js?id=${ga || ads}`);
    inline('lf-gtag', `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}window.gtag=gtag;`
      + `gtag('consent','default',{ad_storage:'granted',ad_user_data:'granted',ad_personalization:'granted',analytics_storage:'granted'});gtag('js',new Date());`
      + (ga ? `gtag('config','${ga}');` : '') + (ads ? `gtag('config','${ads}',{allow_enhanced_conversions:true});` : ''));
  }
}

const GA4_EVENT: Record<TrackEvent, string> = {
  PageView: 'page_view', ViewContent: 'view_item', AddToCart: 'add_to_cart', InitiateCheckout: 'begin_checkout', AddPaymentInfo: 'add_payment_info', Purchase: 'purchase',
};

/** Hashed customer data for Purchase (from /api/track/purchase/): never plain e-mail/phone. */
export type PixelUser = {
  tiktok?: { email?: string; phone_number?: string; external_id?: string };
  google?: { sha256_email_address?: string[]; sha256_phone_number?: string[]; address?: Record<string, string>[] };
  meta?: { external_id?: string };
};

function compact<T extends Record<string, unknown>>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length))) as T;
}

function fire(event: TrackEvent, d: TrackData, eventId: string, user?: PixelUser, only?: Platform[]) {
  if (!cfg || onTokenPage()) return;
  const w = window as W;
  const value = d.valueCents != null ? Math.round(d.valueCents) / 100 : undefined;
  const currency = d.currency ?? 'BRL';
  const items = d.items ?? [];
  const order = d.orderNumber != null ? String(d.orderNumber) : undefined;
  const want = (p: Platform) => !only || only.includes(p);
  if (cfg.meta && w.fbq && want('meta')) {
    try {
      const params = event === 'PageView' ? {} : compact({
        value, currency, content_type: items.length ? 'product' : undefined, content_ids: items.map(i => i.id),
        contents: items.map(i => compact({ id: i.id, quantity: i.quantity, item_price: i.priceCents != null ? i.priceCents / 100 : undefined })),
        content_name: items.length === 1 ? items[0].name : undefined,
        num_items: event === 'InitiateCheckout' || event === 'Purchase' ? items.reduce((n, i) => n + i.quantity, 0) : undefined,
        order_id: order,
      });
      w.fbq('track', event, params, { eventID: eventId });
    } catch { /* never break the store */ }
  }
  if (cfg.tiktok && w.ttq && want('tiktok')) {
    try {
      if (event === 'PageView') w.ttq.page();
      else {
        const u = user?.tiktok ? compact(user.tiktok) : null;
        if (u && Object.keys(u).length) w.ttq.identify(u);
        w.ttq.track(event, compact({
          value, currency, content_type: items.length ? 'product' : undefined, order_id: order,
          contents: items.map(i => compact({ content_id: i.id, content_name: i.name, quantity: i.quantity, price: i.priceCents != null ? i.priceCents / 100 : undefined })),
        }), { event_id: eventId });
      }
    } catch { /* ignore */ }
  }
  if (cfg.google && w.gtag && want('google') && event !== 'PageView') { // GA4 sends page_view itself (also on route changes)
    try {
      const g = cfg.google;
      const params = compact({
        currency, value, transaction_id: order, payment_type: d.paymentType, event_id: eventId,
        items: items.map(i => compact({ item_id: i.id, item_name: i.name, price: i.priceCents != null ? i.priceCents / 100 : undefined, quantity: i.quantity })),
      });
      if (g.ga4Id) w.gtag('event', GA4_EVENT[event], { ...params, send_to: safe(g.ga4Id) });
      if (event === 'Purchase' && g.adsId && g.adsPurchaseLabel) {
        const ug = user?.google;
        if (ug) {
          w.gtag('set', 'user_data', compact({
            sha256_email_address: ug.sha256_email_address?.[0], sha256_phone_number: ug.sha256_phone_number?.[0], address: ug.address?.[0],
          }));
        }
        w.gtag('event', 'conversion', compact({ send_to: `${safe(g.adsId)}/${safe(g.adsPurchaseLabel)}`, value, currency, transaction_id: order }));
      }
    } catch { /* ignore */ }
  }
}

export const pixel = {
  /** Loads the pixels (once). Only after consent. */
  async init(): Promise<void> {
    if (state === 'loading' || state === 'ready' || readConsent() === 'declined' || onTokenPage()) return;
    state = 'loading';
    cfg = await getConfig();
    const now = readConsent(); // she may have answered meanwhile
    if (!mayTrackWith(now, !!cfg?.beforeAnswer)) { state = now === 'declined' ? 'off' : 'idle'; return; }
    if (now === null) flushServerCopies();
    if (!cfg || (!cfg.meta && !cfg.tiktok && !cfg.google)) { state = 'ready'; queue.length = 0; return; }
    inject(cfg);
    if (now === 'accepted') (window as W).fbq?.('consent', 'grant'); // she had refused and changed her mind
    state = 'ready';
    queue.splice(0).forEach(f => f());
  },
  /** Browser pixel call. Queued until the pixels load; dropped when the visitor refused cookies. */
  track(event: TrackEvent, data: TrackData, eventId: string, user?: PixelUser, only?: Platform[]) {
    if (state === 'off' || readConsent() === 'declined') return;
    const run = () => fire(event, data, eventId, user, only);
    if (state === 'ready') run(); else if (queue.length < 50) queue.push(run);
  },
  drop() {
    try { if (state === 'ready') (window as W).fbq?.('consent', 'revoke'); } catch { /* ignore */ } // it was already running
    state = 'off'; queue.length = 0;
  },
};

/* ---------------- server copy (Conversions API) ---------------- */

export type ServerCopy = { event: Exclude<TrackEvent, 'Purchase'>; eventId: string; url: string; referrer?: string; data?: TrackData };

const pendingServer: ServerCopy[] = [];
export function postServerCopy(body: ServerCopy) {
  try {
    const json = JSON.stringify(body);
    if (navigator.sendBeacon?.('/api/track/', new Blob([json], { type: 'application/json' }))) return;
    fetch('/api/track/', { method: 'POST', body: json, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => {});
  } catch { /* ignore */ }
}
/**
 * Decides what to do with the server copy of an event: 'now' (consent given: caller sends it, possibly inside its own beacon),
 * queued until the visitor answers the cookie notice, or dropped (refused).
 */
export function serverCopyMode(body: ServerCopy): 'now' | 'queued' | 'dropped' {
  const c = readConsent();
  if (c === 'accepted') return 'now';
  if (c === 'declined') return 'dropped';
  if (cfg?.beforeAnswer) return 'now';
  if (pendingServer.length < 20) pendingServer.push(body);
  return 'queued';
}
const flushServerCopies = () => pendingServer.splice(0).forEach(postServerCopy);
subscribeConsentInternal();
function subscribeConsentInternal() {
  if (typeof window === 'undefined') return;
  listeners.add(() => {
    const c = readConsent();
    if (c === 'accepted') flushServerCopies();
    else if (c === 'declined') pendingServer.length = 0;
  });
}

/** Browser pixel + server copy with the same event_id. Returns the event id. */
export function trackEvent(event: Exclude<TrackEvent, 'Purchase'>, data: TrackData = {}, opts: { eventId?: string } = {}): string {
  const eventId = opts.eventId ?? newEventId(event.replace(/[a-z]/g, '').toLowerCase() || 'ev');
  pixel.track(event, data, eventId);
  const body: ServerCopy = { event, eventId, url: scrubUrl(location.href) ?? `${location.origin}/`, referrer: scrubUrl(document.referrer), data };
  if (serverCopyMode(body) === 'now') postServerCopy(body);
  return eventId;
}
