import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { and, asc, eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { getSettings, payableMethods } from '@/lib/settings';
import { decrypt, maskCpf } from '@/lib/crypto';
import { installments } from '@/lib/money';
import { canRevive } from '@/lib/checkout/revive';
import { paymentMessage, paymentSetup, simulatedAllowed } from '@/lib/payments';
import { thankYouOffer } from '@/lib/offers';
import { demoCart, offerProducts } from '@/lib/offers';
import { upsellFor } from '@/lib/checkout/upsell';
import { getStoreTheme } from '@/lib/theme/store';
import { HomeSections } from '@/components/store/sections/HomeSections';
import OrderStatusClient, { type OrderView, type ThanksTexts } from '@/components/checkout/OrderStatusClient';

export const metadata: Metadata = { title: 'Seu pedido', robots: { index: false, follow: false } };

export default async function OrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { doc, preview } = await getStoreTheme();
  const texts = doc.templates.thanks as ThanksTexts;
  const bottom = doc.areas['thanks.bottom'].some(x => x.visible) ? <HomeSections sections={doc.areas['thanks.bottom']} preview={preview} compact /> : undefined;
  if (preview && token === 'exemplo') return <div data-section-id="thanks" data-section-label="Página de obrigado"><OrderStatusClient order={await sampleOrder(texts)} bottom={bottom} preview /></div>;
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) notFound();
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.publicToken, token)).limit(1);
  if (!o) notFound();
  const [items, [created], settings] = await Promise.all([
    db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, o.id)).orderBy(asc(schema.orderItems.id)),
    db.select({ data: schema.orderEvents.data }).from(schema.orderEvents).where(and(eq(schema.orderEvents.orderId, o.id), eq(schema.orderEvents.type, 'created'))).limit(1),
    getSettings(),
  ]);
  // a problem in the offer must never hide the order
  const [offer, upsell] = await Promise.all([
    // a 1-click purchase belongs to another order, which already has its own coupon
    o.parentOrderId ? null : thankYouOffer(o, items.flatMap(i => (i.productId ? [i.productId] : []))).catch(e => { console.error('[pedido] oferta de obrigado', e); return null; }),
    upsellFor(o, items).catch(e => { console.error('[pedido] oferta de 1 clique', e); return null; }),
  ]);

  let cpfMasked: string | null = null;
  try { cpfMasked = o.cpfEncrypted ? maskCpf(decrypt(o.cpfEncrypted)) : null; } catch { cpfMasked = null; }

  // totals for "tentar novamente" with another method (Pix discount)
  const d = (created?.data ?? {}) as { couponDiscountCents?: number; goodsDiscountCents?: number; pixDiscountPercent?: number };
  const couponDiscount = d.goodsDiscountCents ?? d.couponDiscountCents ?? o.discountCents;
  const goods = o.subtotalCents - couponDiscount;
  const baseTotal = goods + o.shippingCents;
  const pixTotal = baseTotal - Math.floor((goods * (d.pixDiscountPercent ?? 0)) / 100);
  const setup = await paymentSetup();
  const retryMethods = payableMethods(settings.payments).filter(m => setup.methods.includes(m));

  const view: OrderView = {
    token: o.publicToken, number: o.number, status: o.status, paymentStatus: o.paymentStatus, paymentMethod: o.paymentMethod,
    paymentProvider: o.paymentProvider, paid: !!o.paidAt, createdAt: o.createdAt.toISOString(),
    name: o.name, email: o.email, cpfMasked, address: o.shippingAddress, shipping: o.shipping,
    subtotalCents: o.subtotalCents, discountCents: o.discountCents, shippingCents: o.shippingCents, totalCents: o.totalCents, couponCode: o.couponCode, discounts: o.discounts,
    payment: {
      pixQrCode: o.paymentData.pixQrCode ?? null, pixQrCodeBase64: o.paymentData.pixQrCodeBase64 ?? null, pixExpiresAt: o.paymentData.pixExpiresAt ?? null,
      boletoUrl: o.paymentData.boletoUrl ?? null, boletoBarcode: o.paymentData.boletoBarcode ?? null, boletoExpiresAt: o.paymentData.boletoExpiresAt ?? null,
      installments: o.paymentData.installments ?? null, cardBrand: o.paymentData.cardBrand ?? null, cardLast4: o.paymentData.cardLast4 ?? null,
      message: paymentMessage(o.paymentStatus, o.paymentData.statusDetail),
    },
    trackingCode: o.trackingCode, trackingUrl: o.trackingUrl,
    items: items.map(i => ({ id: i.id, title: i.title, variantTitle: i.variantTitle, imageUrl: i.imageUrl, priceCents: i.priceCents, quantity: i.quantity, bump: !!i.offer })),
    simulated: o.paymentProvider === 'simulated' && simulatedAllowed(),
    retry: {
      methods: retryMethods, cardUnavailable: settings.payments.methods.includes('credit_card') && !retryMethods.includes('credit_card'), pixDiscountPercent: d.pixDiscountPercent ?? 0,
      card: retryMethods.includes('credit_card') ? setup.card : null, pixTotalCents: pixTotal, totalCents: baseTotal,
      maxInstallments: installments(baseTotal, Math.min(settings.payments.maxInstallments, setup.cardMaxInstallments), settings.payments.minInstallmentCents)?.n ?? 1,
    },
    whatsapp: settings.contact.whatsapp, canExchange: settings.exchanges.enabled, offer, upsell, texts, canRevive: canRevive(o) && retryMethods.includes('pix'),
  };
  return <OrderStatusClient order={view} bottom={bottom} />;
}

/** What the theme editor shows as "Página de obrigado": a made-up paid order, nothing is saved. */
async function sampleOrder(texts: ThanksTexts): Promise<OrderView> {
  const [items, s] = await Promise.all([demoCart(), getSettings()]);
  const subtotal = items.reduce((n, i) => n + i.priceCents, 0);
  const t = s.offers.thanks;
  const now = new Date();
  return {
    token: 'exemplo', number: 1024, status: 'paid', paymentStatus: 'approved', paymentMethod: 'pix', paymentProvider: 'simulated', paid: true, createdAt: now.toISOString(),
    name: 'Maria Exemplo', email: 'maria@email.com', cpfMasked: null,
    address: { name: 'Maria Exemplo', cep: '01001000', street: 'Praça da Sé', number: '100', complement: '', district: 'Sé', city: 'São Paulo', state: 'SP' } as OrderView['address'],
    shipping: null, subtotalCents: subtotal, discountCents: 0, shippingCents: 0, totalCents: subtotal, couponCode: null, discounts: [],
    offer: t.enabled ? { code: 'EXEMPLO', percent: t.percent, endsAt: new Date(now.getTime() + t.hours * 3_600_000).toISOString(), title: t.title, text: t.text, items: await offerProducts(items.map(i => i.productId)) } : null,
    upsell: null, texts,
    payment: { pixQrCode: null, pixQrCodeBase64: null, pixExpiresAt: null, boletoUrl: null, boletoBarcode: null, boletoExpiresAt: null, installments: null, cardBrand: null, cardLast4: null, message: '' },
    trackingCode: null, trackingUrl: null,
    items: items.map((i, k) => ({ id: k, title: i.title, variantTitle: i.variantTitle, imageUrl: i.imageUrl, priceCents: i.priceCents, quantity: 1, bump: false })),
    simulated: false, retry: { methods: [], pixDiscountPercent: 0, card: null, pixTotalCents: 0, totalCents: 0, maxInstallments: 1 }, whatsapp: s.contact.whatsapp, canExchange: false, canRevive: false,
  };
}
