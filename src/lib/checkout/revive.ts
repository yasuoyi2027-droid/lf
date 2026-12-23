import type { schema } from '@/lib/db';

/** Days a Pix order that expired can still be paid with one click (same pieces, same total), while there is stock. */
export const REVIVE_DAYS = 5;
export const MAX_REVIVALS = 5;

type O = Pick<typeof schema.orders.$inferSelect, 'status' | 'paymentStatus' | 'paymentMethod' | 'paidAt' | 'parentOrderId' | 'createdAt'>;
/** Only what expired by itself: an order cancelled by the store stays cancelled. */
export const canRevive = (o: O, now = Date.now()) =>
  o.status === 'cancelled' && o.paymentStatus === 'expired' && o.paymentMethod === 'pix' && !o.paidAt && !o.parentOrderId && now - o.createdAt.getTime() < REVIVE_DAYS * 86_400_000;
export const reviveUntil = (createdAt: Date) => new Date(createdAt.getTime() + REVIVE_DAYS * 86_400_000);

/** Codes of the coupon for who did not pay (recovery-coupon.ts). Manual coupons never have coupons.order_id. */
export const RECOVERY_CODE_SQL = '^PIX[A-Z2-9]{7}$';
export const isRecoveryCode = (code: string | null | undefined) => /^PIX[A-Z2-9]{7}$/.test(code ?? '');
