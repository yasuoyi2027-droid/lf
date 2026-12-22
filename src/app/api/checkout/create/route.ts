import { ipBlock } from '@/lib/shield';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { createOrder } from '@/lib/checkout/create-order';
import { CreateOrderSchema, firstIssue } from '@/lib/checkout/validation';

// "Finalizar pedido": validates everything again, creates customer + order, reserves stock, creates the payment.
export const maxDuration = 30;

export async function POST(req: Request) {
  const ip = await clientIp();
  if (!(await rateLimit(`checkout:${ipBlock(ip)}`, 10, 3600))) {
    return Response.json({ ok: false, code: 'rate_limit', error: 'Muitas tentativas. Aguarde um pouco ou fale com a gente pelo WhatsApp.' }, { status: 429 });
  }
  const parsed = CreateOrderSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, code: 'invalid', error: firstIssue(parsed.error) }, { status: 400 });
  try {
    const r = await createOrder(parsed.data, { ip: ip === 'unknown' ? null : ip });
    return Response.json(r, { status: r.ok ? 200 : 409, headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[checkout] criar pedido', e instanceof Error ? e.message : e);
    return Response.json({ ok: false, code: 'error', error: 'Não conseguimos finalizar agora. Tente de novo em instantes.' }, { status: 500 });
  }
}
