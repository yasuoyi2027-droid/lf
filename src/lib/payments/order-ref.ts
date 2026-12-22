import 'server-only';
import { keyedHash, safeEqual } from '@/lib/crypto';

// Our order id as the gateway keeps it: "<id>-<tag>". The tag needs ENCRYPTION_KEY, so a payment of another store that
// uses the same gateway account (or a made-up reference) can never be taken as the payment of an order of this store.
const tag = (id: number | string) => keyedHash(`order-ref:${id}`).slice(0, 12);

export const orderRef = (id: number) => `${id}-${tag(id)}`;

/** The order id, only when the tag is ours. Anything after the tag (attempt suffix) is ignored. */
export function readOrderRef(ref: string | number | null | undefined): string | null {
  const m = /^(\d{1,12})-([0-9a-f]{12})(?:-|$)/.exec(String(ref ?? ''));
  return m && safeEqual(m[2], tag(m[1])) ? m[1] : null;
}
