import { z } from 'zod';
import { rateLimit, ipKey } from '@/lib/rate-limit';
import { findTrackableOrder, publicTracking } from '@/lib/checkout/tracking';

// GET /api/checkout/track/?number=1001&email=cliente@x.com  or  ?code=AB123456789BR
// -> { ok: true, order: PublicTracking } | { ok: false, error }. Sanitized (no personal data). Rate limited per IP.
// By code: status/steps only (no items). By number + e-mail: also items with prices and the total.
const Query = z.union([
  z.object({ code: z.string().trim().regex(/^[A-Za-z0-9-]{6,40}$/, 'Código de rastreio inválido') }),
  z.object({ number: z.coerce.number().int().min(1).max(1e9), email: z.email('E-mail inválido').max(200) }),
]);

export async function GET(req: Request) {
  if (!(await rateLimit(`track:${await ipKey()}`, 30, 600))) {
    return Response.json({ ok: false, error: 'Muitas consultas. Aguarde alguns minutos.' }, { status: 429 });
  }
  const sp = new URL(req.url).searchParams;
  const raw = sp.get('code') ? { code: sp.get('code') } : { number: sp.get('number')?.replace(/\D/g, ''), email: sp.get('email') ?? '' };
  const parsed = Query.safeParse(raw);
  if (!parsed.success) return Response.json({ ok: false, error: 'Informe o número do pedido e o e-mail da compra, ou o código de rastreio.' }, { status: 400 });
  const o = await findTrackableOrder(parsed.data);
  if (!o) return Response.json({ ok: false, error: 'Pedido não encontrado. Confira o número e o e-mail usados na compra.' }, { status: 404 });
  // tracking codes are guessable (Correios format): by code only the status is shown; items/prices need number + e-mail
  return Response.json({ ok: true, order: await publicTracking(o, { withItems: !('code' in parsed.data) }) }, { headers: { 'Cache-Control': 'no-store' } });
}
