import 'server-only';
import { cookies, headers } from 'next/headers';
import { mayTrackWith, type BrowserContext } from './types';
import { scrubUrl } from './url';

// Reads the browser identifiers the conversion APIs use to match a server event to the person who clicked the ad.
// Only with consent: without it we keep just IP + user agent (needed by Meta for website events) and the page URL.
export const CONSENT_COOKIE = 'lf_consent';

type CookieJar = { get(name: string): { value: string } | undefined; getAll(): { name: string; value: string }[] };

const clip = (s: string | null | undefined, n = 500) => (s ? s.slice(0, n) : undefined);

/** GA client id from the _ga cookie: "GA1.1.123456789.1700000000" -> "123456789.1700000000" */
export function gaClientIdFromCookie(v?: string): string | undefined {
  if (!v) return undefined;
  const m = /^GA\d\.\d+\.(\d+\.\d+)$/.exec(v.trim());
  return m?.[1];
}

/** GA session id from the _ga_<ID> cookie (GS1.1.<sid>.… or GS2.1.s<sid>$o1$…) */
export function gaSessionIdFromCookie(v?: string): string | undefined {
  if (!v) return undefined;
  const gs2 = /^GS2\.\d+\.s(\d+)/.exec(v);
  if (gs2) return gs2[1];
  const gs1 = /^GS1\.\d+\.(\d+)\./.exec(v);
  return gs1?.[1];
}

/** fbc built from a fbclid when the _fbc cookie is missing: fb.1.<creation ms>.<fbclid> */
export const buildFbc = (fbclid: string, at = Date.now()) => `fb.1.${at}.${fbclid}`;

export function consentFrom(jar: CookieJar): BrowserContext['consent'] {
  const v = jar.get(CONSENT_COOKIE)?.value;
  return v === 'accepted' ? 'accepted' : v === 'declined' ? 'declined' : 'pending';
}

export function contextFromJar(jar: CookieJar, h: Headers, opts: { ga4Id?: string | null; url?: string | null; beforeAnswer?: boolean } = {}): BrowserContext {
  const consent = consentFrom(jar);
  const ip = (h.get('x-forwarded-for')?.split(',')[0] ?? h.get('x-real-ip') ?? '').trim() || undefined;
  const base: BrowserContext = {
    consent,
    ip: ip && ip !== 'unknown' ? ip : undefined,
    userAgent: clip(h.get('user-agent')),
    eventSourceUrl: scrubUrl(opts.url || h.get('referer')),
  };
  if (!mayTrackWith(consent, !!opts.beforeAnswer)) return base;
  let utm: { fbclid?: string; gclid?: string; ttclid?: string } = {};
  try { utm = JSON.parse(jar.get('lf_utm')?.value || '{}'); } catch { /* ignore */ }
  const fbp = jar.get('_fbp')?.value;
  const fbc = jar.get('_fbc')?.value || (utm.fbclid ? buildFbc(utm.fbclid) : undefined);
  const gaKey = opts.ga4Id ? `_ga_${opts.ga4Id.replace(/^G-/, '')}` : null;
  const gaSession = gaKey ? jar.get(gaKey)?.value : jar.getAll().find(c => /^_ga_[A-Z0-9]+$/.test(c.name))?.value;
  return {
    ...base,
    fbp: clip(fbp, 200), fbc: clip(fbc, 500),
    ttp: clip(jar.get('_ttp')?.value, 200), ttclid: clip(utm.ttclid || jar.get('ttclid')?.value, 500),
    gaClientId: gaClientIdFromCookie(jar.get('_ga')?.value), gaSessionId: gaSessionIdFromCookie(gaSession),
    gclid: clip(utm.gclid, 500),
  };
}

/** Context of the current request (route handlers / server actions). */
export async function readBrowserContext(opts: { ga4Id?: string | null; url?: string | null; beforeAnswer?: boolean } = {}): Promise<BrowserContext> {
  const [jar, h] = await Promise.all([cookies(), headers()]);
  return contextFromJar(jar, h, opts);
}

/** For orders.tracking (jsonb of strings/booleans). */
export function toOrderTracking(c: BrowserContext): Record<string, string | boolean | undefined> {
  const out: Record<string, string | boolean | undefined> = {};
  for (const [k, v] of Object.entries(c)) if (v !== undefined && v !== '') out[k] = v;
  return out;
}

export function fromOrderTracking(t: Record<string, unknown> | null | undefined): BrowserContext {
  const s = (k: string) => (typeof t?.[k] === 'string' ? (t[k] as string) : undefined);
  const consent = s('consent');
  return {
    consent: consent === 'accepted' || consent === 'declined' ? consent : 'pending',
    fbp: s('fbp'), fbc: s('fbc'), ttp: s('ttp'), ttclid: s('ttclid'), gaClientId: s('gaClientId'), gaSessionId: s('gaSessionId'), gclid: s('gclid'),
    ip: s('ip'), userAgent: s('userAgent'), eventSourceUrl: scrubUrl(s('eventSourceUrl')), referrer: scrubUrl(s('referrer')),
  };
}
