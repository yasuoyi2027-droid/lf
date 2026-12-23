import { eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { googleUserData, sha256hex, tiktokUserHashes } from '@/lib/tracking/hash';
import { isRecoveryCode } from '@/lib/checkout/revive';
import { alreadySent, orderTrackData } from '@/lib/tracking';
import { loadTrackingConfig } from '@/lib/tracking/config';
import { purchaseEventId, purchasePlatforms } from '@/lib/tracking/types';

// Data for the browser-side Purchase on the order page (/pedido/<token>/), same event_id as the server-side one.
// Only for paid orders (or a Pix just created, when Marketing says so), and only HASHED customer data (for TikTok identify / Google Ads enhanced conversions).
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get('token') ?? '';
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return Response.json({ ok: false }, { status: 400 });
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.publicToken, token)).limit(1);
  const platforms = o ? purchasePlatforms({ paid: !!o.paidAt, paymentMethod: o.paymentMethod, hasPix: !!o.paymentData.pixQrCode && o.status === 'pending' }, (await loadTrackingConfig()).options.purchaseWhen) : [];
  if (!o || !platforms.length) return Response.json({ ok: false }, { headers: { 'Cache-Control': 'no-store' } });
  // only recent purchases: an old order page reopened weeks later must not count again in the browser
  if (Date.now() - (o.paidAt ?? o.createdAt).getTime() > 7 * 86400_000) return Response.json({ ok: false, old: true }, { headers: { 'Cache-Control': 'no-store' } });
  // bought again with the coupon for who did not pay: Meta and TikTok already counted the first Pix
  const before = isRecoveryCode(o.couponCode) ? await alreadySent(o, true) : new Set();
  const left = platforms.filter(p => !before.has(p));
  if (!left.length) return Response.json({ ok: false }, { headers: { 'Cache-Control': 'no-store' } });
  const { data, customer } = await orderTrackData(o);
  const tt = tiktokUserHashes(customer);
  return Response.json({
    ok: true, eventId: purchaseEventId(o.number), platforms: left, data,
    user: {
      tiktok: { email: tt.email, phone_number: tt.phone, external_id: tt.external_id },
      google: googleUserData(customer),
      meta: { external_id: customer.externalId ? sha256hex(customer.externalId) : undefined },
    },
  }, { headers: { 'Cache-Control': 'no-store' } });
}
