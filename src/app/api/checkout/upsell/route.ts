import { ipBlock } from '@/lib/shield';
import { z } from 'zod';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { buyUpsell, declineUpsell } from '@/lib/checkout/upsell';

// "EU QUERO" on the offer page shown after the payment: creates the linked order and its Pix. The browser only says which offer and which size.
export const maxDuration = 30;
const Token = z.string().regex(/^[A-Za-z0-9_-]{20,100}$/);
const No = z.object({ token: Token, decline: z.literal(true) });
const Body = z.object({ token: Token, itemId: z.string().regex(/^[a-z0-9]{4,20}$/), variantId: z.number().int().positive() });

export async function POST(req: Request) {
  const ip = await clientIp();
  const body = await req.json().catch(() => null);
  const no = No.safeParse(body);
  if (no.success) {
    if (!(await rateLimit(`upsell-no:${ipBlock(ip)}`, 60, 3600))) return Response.json({ ok: false }, { status: 429 });
    await declineUpsell(no.data.token);
    return Response.json({ ok: true });
  }
  const parsed = Body.safeParse(body);
  if (!parsed.success) return Response.json({ ok: false, error: 'Dados inválidos. Recarregue a página e tente de novo.' }, { status: 400 });
  if (!(await rateLimit(`upsell:${ipBlock(ip)}`, 20, 3600)) || !(await rateLimit(`upsell:${parsed.data.token}`, 12, 3600))) return Response.json({ ok: false, error: 'Muitas tentativas. Aguarde um pouco.' }, { status: 429 });
  const r = await buyUpsell(parsed.data, { ip: ip === 'unknown' ? null : ip });
  return Response.json(r, { status: r.ok ? 200 : 409, headers: { 'Cache-Control': 'no-store' } });
}
