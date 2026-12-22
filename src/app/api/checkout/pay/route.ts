import { ipBlock } from '@/lib/shield';
import { z } from 'zod';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { retryPayment } from '@/lib/checkout/create-order';
import { firstIssue, PaymentInputSchema } from '@/lib/checkout/validation';

// "Tentar novamente": new payment attempt for a pending order (same order, same stock reservation).
export const maxDuration = 30;
const Body = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{20,100}$/), payment: PaymentInputSchema });

export async function POST(req: Request) {
  const ip = await clientIp();
  if (!(await rateLimit(`pay:${ipBlock(ip)}`, 20, 3600))) return Response.json({ ok: false, error: 'Muitas tentativas. Aguarde um pouco.' }, { status: 429 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: firstIssue(parsed.error) }, { status: 400 });
  const r = await retryPayment(parsed.data.token, parsed.data.payment, { ip: ip === 'unknown' ? null : ip });
  return Response.json(r, { status: r.ok ? 200 : 409 });
}
