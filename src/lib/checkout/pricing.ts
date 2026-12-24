import 'server-only';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { variantLabel } from '@/lib/colors';
import { brl, installments } from '@/lib/money';
import { quoteShipping, type Parcel, type QuotedOption } from '@/lib/shipping';
import type { CartItem } from '@/lib/cart/store';
import { activePromos } from '@/lib/offers';
import { applyPromos, barAgainst, barState, goalDiscount } from '@/lib/offers/engine';
import { goalLabel, type CartOffers } from '@/lib/offers/types';
import { onlyDigits, type PaymentMethod } from './validation';

export const MAX_QTY = 99;

export type CouponInfo = { code: string; type: 'percent' | 'fixed' | 'free_shipping'; value: number; label: string };
/** `offer`: line added by a checkout offer (order bump), at its special price */
export type PricingLine = CartItem & { sku: string | null; parcel: Parcel; offer?: string };

export type Pricing = {
  lines: PricingLine[];
  warnings: string[];
  /** variantId -> problem, used by the order creation to refuse instead of silently changing the cart */
  problems: { variantId: number; title: string; kind: 'gone' | 'stock'; available: number }[];
  subtotalCents: number;
  coupon: CouponInfo | null;
  couponError: string | null;
  couponDiscountCents: number;
  offers: CartOffers;
  /** promotions + bar + coupon (everything but Pix) */
  goodsDiscountCents: number;
  shippingOptions: QuotedOption[];
  shipping: QuotedOption | null;
  shippingCents: number;
  pixDiscountPercent: number;
  pixDiscountCents: number; // for the given payment method (0 unless pix)
  discountCents: number; // goods + pix
  totalCents: number;
  totalPixCents: number; // what the total would be paying with Pix
  maxInstallments: number; // interest-free, for the card total
};

type Input = {
  items: { variantId: number; quantity: number; priceCents?: number }[];
  /** checkout offers the customer ticked */
  bumps?: { id: string; variantId: number }[];
  couponCode?: string | null;
  cep?: string | null;
  shippingId?: string | null;
  paymentMethod?: PaymentMethod | null;
};

export function mergeItems<T extends { variantId: number; quantity: number }>(items: T[]): T[] {
  const map = new Map<number, T>();
  for (const it of items) {
    const prev = map.get(it.variantId);
    map.set(it.variantId, prev ? { ...prev, quantity: Math.min(MAX_QTY, prev.quantity + it.quantity) } : { ...it });
  }
  return [...map.values()];
}

/** Loads coupon and checks every rule. Never throws. */
export async function evaluateCoupon(codeInput: string, subtotalCents: number, now = new Date()): Promise<{ coupon: CouponInfo | null; error: string | null }> {
  const code = codeInput.trim().toUpperCase();
  if (!code) return { coupon: null, error: null };
  const [c] = await db.select().from(schema.coupons).where(eq(schema.coupons.code, code)).limit(1);
  if (!c || !c.isActive) return { coupon: null, error: 'Cupom inválido' };
  if (c.startsAt && c.startsAt > now) return { coupon: null, error: 'Este cupom ainda não está valendo' };
  if (c.endsAt && c.endsAt < now) return { coupon: null, error: 'Este cupom expirou' };
  if (c.maxUses != null && c.usedCount >= c.maxUses) return { coupon: null, error: 'Este cupom já foi totalmente utilizado' };
  if (subtotalCents < c.minSubtotalCents) return { coupon: null, error: `Cupom válido para compras a partir de ${brl(c.minSubtotalCents)}` };
  const label = c.type === 'percent' ? `${c.value}% de desconto` : c.type === 'fixed' ? `${brl(c.value)} de desconto` : 'Frete grátis';
  return { coupon: { code: c.code, type: c.type, value: c.value, label }, error: null };
}

/**
 * Authoritative pricing: lines from the DB (active products only, stock-capped), coupon, shipping quote,
 * Pix discount and total. Every amount the customer pays comes from here.
 */
export async function priceCart(input: Input): Promise<Pricing> {
  const settings = await getSettings();
  const items = mergeItems(input.items).slice(0, 50);
  const bumps = (input.bumps ?? []).slice(0, 5);
  const ids = [...new Set([...items, ...bumps].map(i => i.variantId))];
  const warnings: string[] = [];
  const problems: Pricing['problems'] = [];

  const rows = ids.length ? await db.select({
    variantId: schema.productVariants.id, productId: schema.products.id, handle: schema.products.handle, title: schema.products.title,
    status: schema.products.status, optionValues: schema.productVariants.optionValues, sku: schema.productVariants.sku,
    priceCents: schema.productVariants.priceCents, compareAtCents: schema.productVariants.compareAtCents,
    stock: schema.productVariants.stock, trackStock: schema.productVariants.trackStock, imagePosition: schema.productVariants.imagePosition,
    vWeight: schema.productVariants.weightGrams, pWeight: schema.products.weightGrams,
    heightCm: schema.products.heightCm, widthCm: schema.products.widthCm, lengthCm: schema.products.lengthCm,
  }).from(schema.productVariants).innerJoin(schema.products, eq(schema.products.id, schema.productVariants.productId))
    .where(inArray(schema.productVariants.id, ids)) : [];

  const productIds = [...new Set(rows.map(r => r.productId))];
  const images = productIds.length ? await db.select({ productId: schema.productImages.productId, url: schema.productImages.url, position: schema.productImages.position })
    .from(schema.productImages).where(inArray(schema.productImages.productId, productIds)).orderBy(asc(schema.productImages.position)) : [];

  const lines: PricingLine[] = [];
  for (const it of items) {
    const r = rows.find(x => x.variantId === it.variantId);
    if (!r || r.status !== 'active') {
      warnings.push(r ? `“${r.title}” não está mais disponível e saiu do carrinho` : 'Um produto não está mais disponível e saiu do carrinho');
      problems.push({ variantId: it.variantId, title: r?.title ?? 'Produto', kind: 'gone', available: 0 });
      continue;
    }
    const available = r.trackStock ? Math.max(0, r.stock) : MAX_QTY;
    const variantTitle = variantLabel(r.optionValues);
    const name = variantTitle ? `${r.title} (${variantTitle})` : r.title;
    if (available <= 0) {
      warnings.push(`“${name}” esgotou e saiu do carrinho`);
      problems.push({ variantId: r.variantId, title: name, kind: 'stock', available: 0 });
      continue;
    }
    let quantity = it.quantity;
    if (quantity > available) {
      warnings.push(available === 1 ? `Só resta 1 unidade de “${name}”` : `Só restam ${available} unidades de “${name}”`);
      problems.push({ variantId: r.variantId, title: name, kind: 'stock', available });
      quantity = available;
    }
    if (it.priceCents != null && it.priceCents !== r.priceCents) {
      warnings.push(`O preço de “${r.title}” mudou de ${brl(it.priceCents)} para ${brl(r.priceCents)}`);
    }
    const imgs = images.filter(i => i.productId === r.productId);
    const img = (r.imagePosition ? imgs[r.imagePosition - 1] : undefined) ?? imgs[0];
    lines.push({
      variantId: r.variantId, productId: r.productId, handle: r.handle, title: r.title, variantTitle,
      imageUrl: img?.url ?? null, priceCents: r.priceCents, compareAtCents: r.compareAtCents, quantity, maxStock: Math.min(available, MAX_QTY),
      sku: r.sku,
      parcel: { id: String(r.variantId), quantity, unitPriceCents: r.priceCents, weightGrams: r.vWeight ?? r.pWeight, heightCm: r.heightCm, widthCm: r.widthCm, lengthCm: r.lengthCm },
    });
  }

  // promotions and the bar look at the cart only, not at the checkout offers (those already have a special price)
  const cartLines = [...lines];
  const cartCents = cartLines.reduce((n, l) => n + l.priceCents * l.quantity, 0);

  for (const b of bumps) {
    const cfg = settings.offers.bumps.find(x => x.id === b.id && x.enabled);
    const r = rows.find(x => x.variantId === b.variantId);
    const same = cfg?.when === 'same'; // one more of a piece she is already taking
    const inCart = cartLines.some(l => l.productId === r?.productId);
    const taken = lines.some(l => l.offer === `bump:${b.id}`) || (!same && lines.some(l => l.productId === r?.productId));
    const used = lines.reduce((n, l) => n + (l.variantId === b.variantId ? l.quantity : 0), 0);
    if (!cfg || !r || r.status !== 'active' || r.productId !== cfg.productId || (same && !inCart) || (!taken && r.trackStock && r.stock < used + 1)) {
      warnings.push('A oferta especial não está mais disponível e saiu do pedido');
      problems.push({ variantId: b.variantId, title: r?.title ?? 'Oferta', kind: 'gone', available: 0 });
      continue;
    }
    if (taken) continue; // the same product is already in the order
    const imgs = images.filter(i => i.productId === r.productId);
    const img = (r.imagePosition ? imgs[r.imagePosition - 1] : undefined) ?? imgs[0];
    const priceCents = Math.min(cfg.priceCents, r.priceCents);
    lines.push({
      variantId: r.variantId, productId: r.productId, handle: r.handle, title: r.title, variantTitle: variantLabel(r.optionValues), imageUrl: img?.url ?? null,
      priceCents, compareAtCents: priceCents < r.priceCents ? r.priceCents : r.compareAtCents, quantity: 1, maxStock: 1, sku: r.sku, offer: `bump:${b.id}`,
      parcel: { id: `${r.variantId}${used ? '-oferta' : ''}`, quantity: 1, unitPriceCents: priceCents, weightGrams: r.vWeight ?? r.pWeight, heightCm: r.heightCm, widthCm: r.widthCm, lengthCm: r.lengthCm },
    });
  }

  const subtotalCents = lines.reduce((n, l) => n + l.priceCents * l.quantity, 0);

  /* ---------- offers: "leve 3 por X", cart bar and coupon ---------- */
  const active = cartLines.length ? await activePromos() : [];
  const promos = applyPromos(cartLines, active);
  let promoCents = promos.reduce((n, p) => n + p.discountCents, 0);
  const pieceCount = cartLines.reduce((n, l) => n + l.quantity, 0);
  const prices = cartLines.flatMap(l => Array.from({ length: l.quantity }, () => l.priceCents));
  const { state: bar, reached } = barState(settings.offers.bar, settings.offers.bar.basis === 'pieces' ? pieceCount : cartCents, prices);
  let goal = goalDiscount(reached, settings.offers.stack ? cartCents - promoCents : cartCents, prices, settings.offers.stack ? promoCents : 0);
  // "leve 3 por X" in the bar and as a promotion is the same offer to her: no "the discounts do not add up" note
  if (goal.goal?.reward === 'bundle' && promoCents >= goal.cents) goal = { cents: 0, goal: null };
  const goalFreeShipping = reached.some(g => g.reward === 'free_shipping');

  let coupon: CouponInfo | null = null;
  let couponError: string | null = null;
  if (input.couponCode) ({ coupon, error: couponError } = await evaluateCoupon(input.couponCode, subtotalCents));
  const couponBase = settings.offers.stack ? subtotalCents - promoCents - goal.cents : subtotalCents;
  let couponDiscountCents = !coupon ? 0
    : coupon.type === 'percent' ? Math.min(couponBase, Math.round((couponBase * Math.min(100, coupon.value)) / 100))
    : coupon.type === 'fixed' ? Math.min(couponBase, coupon.value) : 0;
  let note: string | null = null;
  let shownPromos = promos, goalLost = false;
  if (!settings.offers.stack && [promoCents, goal.cents, couponDiscountCents].filter(c => c > 0).length > 1) {
    // discounts do not add up: the customer gets the biggest one
    const best = Math.max(promoCents, goal.cents, couponDiscountCents);
    const winner = promoCents === best ? 'promo' : goal.cents === best ? 'goal' : 'coupon';
    if (winner !== 'coupon' && couponDiscountCents > 0) { coupon = null; couponDiscountCents = 0; couponError = 'Seu carrinho já tem um desconto maior que o deste cupom'; }
    // what lost is not shown as won: no "promoção aplicada" nor "você ganhou" for a discount that is not in the total
    if (winner !== 'promo' && promoCents > 0) { promoCents = 0; shownPromos = promos.filter(p => p.times === 0); }
    if (winner !== 'goal' && goal.cents > 0) { goal = { cents: 0, goal: null }; goalLost = true; }
    note = 'Os descontos não somam: aplicamos o maior para você.';
  }
  const won = promos.filter(p => p.discountCents > 0);
  // the bar never leaves the screen: while another discount is worth more, it says so instead of promising a smaller prize
  const shownBar = !bar || settings.offers.stack ? bar
    : couponDiscountCents > 0 ? barAgainst(bar, settings.offers.bar, cartCents, { name: 'Seu cupom', cents: couponDiscountCents })
    : promoCents > 0 ? barAgainst(bar, settings.offers.bar, cartCents, { name: won.length === 1 ? won[0].name : 'Promoções', cents: promoCents }) : bar;
  const discounts: CartOffers['discounts'] = [
    ...(promoCents ? won.map(p => ({ kind: 'promo' as const, id: p.id, label: p.times > 1 && active.find(a => a.id === p.id)?.kind !== 'percent' ? `${p.name} (${p.times}x)` : p.name, cents: p.discountCents })) : []),
    ...(goal.goal && goal.cents ? [{ kind: 'goal' as const, label: `Prêmio do carrinho: ${goalLabel(goal.goal)}`, cents: goal.cents }] : []),
    ...(coupon && couponDiscountCents ? [{ kind: 'coupon' as const, label: `Cupom ${coupon.code}`, cents: couponDiscountCents }] : []),
  ];
  const offers: CartOffers = { bar: shownBar, promos: shownPromos.filter(p => active.find(a => a.id === p.id)?.kit.inCart), discounts, note, earned: goalLost && !goalFreeShipping ? 0 : reached.length, confetti: settings.offers.confetti };
  const goodsDiscountCents = Math.min(subtotalCents, promoCents + goal.cents + couponDiscountCents);

  let shippingOptions: QuotedOption[] = [];
  const cep = onlyDigits(input.cep);
  if (cep.length === 8 && lines.length) {
    ({ options: shippingOptions } = await quoteShipping({ cep, parcels: lines.map(l => l.parcel), subtotalCents, freeShipping: coupon?.type === 'free_shipping' || goalFreeShipping }));
  }
  const shipping = shippingOptions.find(o => o.id === input.shippingId) ?? null;
  const shippingCents = shipping?.priceCents ?? 0;

  const pct = Math.max(0, Math.min(100, settings.payments.methods.includes('pix') ? settings.payments.pixDiscountPercent : 0));
  const pixBase = subtotalCents - goodsDiscountCents;
  const pixOff = Math.floor((pixBase * pct) / 100);
  const pixDiscountCents = input.paymentMethod === 'pix' ? pixOff : 0;
  const baseTotal = subtotalCents - goodsDiscountCents + shippingCents;
  const totalCents = Math.max(0, baseTotal - pixDiscountCents);
  const cardTotal = Math.max(0, baseTotal);
  const inst = installments(cardTotal, settings.payments.methods.includes('credit_card') ? settings.payments.maxInstallments : 1, settings.payments.minInstallmentCents);

  return {
    lines, warnings, problems, subtotalCents, coupon, couponError, couponDiscountCents, offers, goodsDiscountCents,
    shippingOptions, shipping, shippingCents,
    pixDiscountPercent: pct, pixDiscountCents, discountCents: goodsDiscountCents + pixDiscountCents,
    totalCents, totalPixCents: Math.max(0, baseTotal - pixOff), maxInstallments: inst?.n ?? 1,
  };
}

/** Strips internal fields for the browser. */
export function publicLines(lines: PricingLine[]): CartItem[] {
  return lines.map(({ sku: _sku, parcel: _parcel, offer: _offer, ...l }) => { void _sku; void _parcel; void _offer; return l; });
}

/** Coupon brute-force guard: reads the failure counter without incrementing it. */
export async function couponBlocked(ip: string): Promise<boolean> {
  const rows = await db.select({ count: schema.rateLimits.count }).from(schema.rateLimits)
    .where(and(eq(schema.rateLimits.key, `coupon-fail:${ip}`), sql`${schema.rateLimits.windowStart} > now() - interval '15 minutes'`)).limit(1);
  return (rows[0]?.count ?? 0) >= COUPON_FAIL_LIMIT;
}
export const COUPON_FAIL_LIMIT = 10;
