// When each reminder of an unpaid Pix leaves. Pure, so it can be tested.
export type RecoveryStep = 'pix_soon' | 'pix_expired' | 'pix_day' | 'pix_last';
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const BRT = -3 * HOUR;

/** Moves to between 9h and 20h of Brasília: nobody wants a shop e-mail at dawn. */
export function daytime(t: number): number {
  const local = t + BRT;
  const midnight = Math.floor(local / DAY) * DAY;
  const h = (local - midnight) / HOUR;
  if (h < 9) return midnight + 9 * HOUR - BRT;
  if (h >= 20) return midnight + DAY + 9 * HOUR - BRT;
  return t;
}

/** `expires` = end of the Pix code; `limit` = last moment the order can be paid again in one click. */
export function recoveryPlan(expires: number, limit: number, now = Date.now()): { step: RecoveryStep; at: number }[] {
  return [
    { step: 'pix_soon' as const, at: expires - 12 * MIN },
    { step: 'pix_expired' as const, at: expires + 4 * MIN },
    { step: 'pix_day' as const, at: daytime(expires + 20 * HOUR) },
    { step: 'pix_last' as const, at: daytime(expires + 3 * DAY) },
  ].filter(s => s.at > now + 3 * MIN && s.at < limit - 6 * HOUR);
}
