import 'server-only';
import { createHash } from 'node:crypto';
import type { Customer } from './types';

// Normalization + SHA-256 for the conversion APIs (Meta CAPI, TikTok Events API, GA4 user-provided data).
// Rules from the official docs: lowercase + trim, phone with country code (Brazil = 55), city/state without spaces or
// punctuation, CEP digits only, country ISO-2 lowercase. Plain values never leave the server; only the hashes do.

export const sha256hex = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const h = (s: string | null | undefined) => (s ? sha256hex(s) : undefined);

const stripAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

export const norm = {
  email: (s?: string | null) => (s ? s.trim().toLowerCase() || undefined : undefined),
  /** E.164 digits without '+', Brazil by default: (11) 98888-7777 -> 5511988887777 */
  phoneDigits(s?: string | null): string | undefined {
    if (!s) return undefined;
    let d = s.replace(/\D/g, '').replace(/^0+/, '');
    if (!d) return undefined;
    if (d.length === 10 || d.length === 11) d = '55' + d; // DDD + number
    return d.length >= 12 && d.length <= 15 ? d : undefined;
  },
  /** first / last name: lowercase, no punctuation or digits (accents kept, UTF-8) */
  name: (s?: string | null) => {
    const v = (s ?? '').normalize('NFC').toLowerCase().replace(/[^\p{L}\s]/gu, '').replace(/\s+/g, ' ').trim();
    return v || undefined;
  },
  /** city for Meta/TikTok: a-z only, no spaces ("São Paulo" -> "saopaulo") */
  cityCompact: (s?: string | null) => {
    const v = stripAccents(s ?? '').toLowerCase().replace(/[^a-z]/g, '');
    return v || undefined;
  },
  state: (s?: string | null) => {
    const v = stripAccents(s ?? '').toLowerCase().replace(/[^a-z]/g, '');
    return v || undefined;
  },
  zip: (s?: string | null) => {
    const v = (s ?? '').toLowerCase().replace(/[^0-9a-z]/g, '');
    return v || undefined;
  },
};

export function splitName(full?: string | null): { first?: string; last?: string } {
  const parts = (full ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return {};
  return { first: parts[0], last: parts.length > 1 ? parts[parts.length - 1] : undefined };
}


/** Meta Conversions API user_data (hashed fields as arrays). */
export function metaUserHashes(c: Customer) {
  const { first, last } = splitName(c.name);
  const arr = (v?: string) => (v ? [sha256hex(v)] : undefined);
  return {
    em: arr(norm.email(c.email)),
    ph: arr(norm.phoneDigits(c.phone)),
    fn: arr(norm.name(first)),
    ln: arr(norm.name(last)),
    ct: arr(norm.cityCompact(c.city)),
    st: arr(norm.state(c.state)),
    zp: arr(norm.zip(c.zip)),
    country: arr(c.country === null ? undefined : (c.country ?? 'br').toLowerCase()),
    external_id: arr(c.externalId ?? undefined),
  };
}

/** TikTok Events API 2.0 user fields (email/phone E.164 with '+', external_id). */
export function tiktokUserHashes(c: Customer) {
  const ph = norm.phoneDigits(c.phone);
  return {
    email: h(norm.email(c.email)),
    phone: ph ? sha256hex('+' + ph) : undefined,
    external_id: h(c.externalId ?? undefined),
  };
}

/** GA4 Measurement Protocol / gtag enhanced conversions user-provided data. */
export function googleUserData(c: Customer) {
  let email = norm.email(c.email);
  if (email && /@(gmail|googlemail)\.com$/.test(email)) { const [u, d] = email.split('@'); email = `${u.replace(/\./g, '')}@${d}`; }
  const ph = norm.phoneDigits(c.phone);
  const { first, last } = splitName(c.name);
  const plain = (s?: string | null) => (s ?? '').toLowerCase().replace(/[^\p{L}\s]/gu, '').replace(/\s+/g, ' ').trim() || undefined;
  const address = {
    sha256_first_name: h(norm.name(first)), sha256_last_name: h(norm.name(last)),
    sha256_street: c.street ? h(c.street.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim()) : undefined,
    city: plain(c.city), region: plain(c.state), postal_code: c.zip ? c.zip.replace(/[^0-9a-zA-Z]/g, '') : undefined,
    country: (c.country ?? 'BR').toUpperCase(),
  };
  return {
    sha256_email_address: email ? [sha256hex(email)] : undefined,
    sha256_phone_number: ph ? [sha256hex('+' + ph)] : undefined,
    address: address.sha256_first_name || address.city ? [clean(address)] : undefined,
  };
}

/** Drops undefined/empty keys (the APIs reject empty arrays/strings on some fields). */
export function clean<T extends Record<string, unknown>>(o: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
    out[k] = v;
  }
  return out as T;
}
