import { ipBlock } from '@/lib/shield';
import { z } from 'zod';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { COUPON_FAIL_LIMIT, couponBlocked, priceCart } from '@/lib/checkout/pricing';
import { pricingForClient } from '@/lib/checkout/create-order';
import { BumpsSchema, CartItemsSchema, CouponCodeSchema, PAYMENT_METHODS } from '@/lib/checkout/validation';

// Cart drawer + checkout: re-prices the cart from the DB (prices, stock, coupon, shipping, total).
// Returns `lines` in the CartItem shape of src/lib/cart/store.ts (use cart.replace(lines)) and pt-BR `warnings`.
const Body = z.object({
  items: CartItemsSchema,
  bumps: BumpsSchema.optional(),
  couponCode: CouponCodeSchema.optional().nullable(),
  cep: z.string().max(12).optional().nullable(),
  shippingId: z.string().max(80).optional().nullable(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional().nullable(),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Dados inválidos' }, { status: 400 });
  const input = parsed.data;
  const ip = await clientIp();
  // with a CEP each call may quote shipping at Melhor Envio: 40 per minute per IP. Without it (cart drawer) it is only our DB.
  if (!(await rateLimit(input.cep ? `validate-cart:${ipBlock(ip)}` : `cart-price:${ipBlock(ip)}`, input.cep ? 40 : 120, 60))) return Response.json({ error: 'Muitas consultas. Aguarde 1 minuto.' }, { status: 429 });

  let couponCode = input.couponCode || null;
  let blockedMsg: string | null = null;
  if (couponCode && (await couponBlocked(ip))) { blockedMsg = 'Muitas tentativas de cupom. Tente de novo em 15 minutos.'; couponCode = null; }

  const pricing = await priceCart({ ...input, couponCode });
  if (couponCode && !pricing.coupon) await rateLimit(`coupon-fail:${ipBlock(ip)}`, COUPON_FAIL_LIMIT, 15 * 60);
  const out = pricingForClient(pricing);
  if (blockedMsg) out.couponError = blockedMsg;
  return Response.json(out, { headers: { 'Cache-Control': 'no-store' } });
}
