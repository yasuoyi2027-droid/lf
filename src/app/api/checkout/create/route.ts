import { cleanError, queueAlert } from '@/lib/alerts';
import { ipBlock } from '@/lib/shield';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { createOrder } from '@/lib/checkout/create-order';
import { cpfFromOrder } from '@/lib/checkout/recovery-coupon';
import { CreateOrderSchema, firstIssue } from '@/lib/checkout/validation';

// "Finalizar pedido": validates everything again, creates customer + order, reserves stock, creates the payment.
export const maxDuration = 45;

export async function POST(req: Request) {
  const ip = await clientIp();
  if (!(await rateLimit(`checkout:${ipBlock(ip)}`, 10, 3600))) {
    return Response.json({ ok: false, code: 'rate_limit', error: 'Muitas tentativas. Aguarde um pouco ou fale com a gente pelo WhatsApp.' }, { status: 429 });
  }
  const body = await req.json().catch(() => null) as { fromOrder?: unknown; customer?: { cpf?: string; email?: unknown; phone?: unknown } } | null;
  // she came back with the coupon link: the CPF is the one of the order that was not paid (it never went to the browser)
  if (body && typeof body.fromOrder === 'string' && body.customer && !body.customer.cpf) {
    const cpf = await cpfFromOrder(body.fromOrder, body.customer);
    if (!cpf) return Response.json({ ok: false, code: 'cpf', error: 'Digite seu CPF para continuar.' }, { status: 400 });
    body.customer.cpf = cpf;
  }
  const parsed = CreateOrderSchema.safeParse(body);
  if (!parsed.success) return Response.json({ ok: false, code: 'invalid', error: firstIssue(parsed.error) }, { status: 400 });
  try {
    const r = await createOrder(parsed.data, { ip: ip === 'unknown' ? null : ip });
    return Response.json(r, { status: r.ok ? 200 : 409, headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[checkout] criar pedido', e instanceof Error ? e.message : e);
    queueAlert({ title: '🔴 Uma cliente não conseguiu finalizar o pedido', lines: [`O que deu: ${cleanError(e)}`], key: 'create-order', every: 600 });
    return Response.json({ ok: false, code: 'error', error: 'Não conseguimos finalizar agora. Tente de novo em instantes.' }, { status: 500 });
  }
}
