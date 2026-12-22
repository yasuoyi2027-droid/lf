import { eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';

// Pix QR code as a real PNG (email clients block data: URIs). Only while the order awaits payment.
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get('token') ?? '';
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return new Response(null, { status: 404 });
  const [o] = await db.select({ status: schema.orders.status, data: schema.orders.paymentData })
    .from(schema.orders).where(eq(schema.orders.publicToken, token)).limit(1);
  const b64 = o?.status === 'pending' ? o.data.pixQrCodeBase64 : undefined;
  if (!b64) return new Response(null, { status: 404 });
  return new Response(Buffer.from(b64, 'base64'), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=3600' } });
}
