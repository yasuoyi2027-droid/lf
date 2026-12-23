import 'server-only';
import { after } from 'next/server';
import { and, asc, eq, isNull, lt, or, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { db, schema } from '@/lib/db';
import { getSettings, payableMethods } from '@/lib/settings';
import { encrypt, decrypt, keyedHash, randomToken } from '@/lib/crypto';
import { brl, installments } from '@/lib/money';
import { tidyTitle } from '@/lib/colors';
import { readAttribution } from '@/lib/analytics';
import { cleanError, queueAlert } from '@/lib/alerts';
import { sendOrderEmail } from '@/lib/email/order-emails';
import { scheduleRecovery } from '@/lib/email/recovery';
import { addOrderEvent, expireOrder, markOrderPaid, reviveOrder } from '@/lib/orders';
import { getGateway, otherGateways, paymentMessage, paymentStatusLabel, PaymentError, resolveGateway, type PaymentGateway, type PaymentRequest, type PaymentResult } from '@/lib/payments';
import { reconcilePayment } from '@/lib/payments/apply';
import { queueUtmify } from '@/lib/integrations/utmify';
import { closeCartsForOrder, sendCartReminders } from '@/lib/carts';
import { queueOrderPurchase } from '@/lib/tracking';
import { captureCheckoutContext } from '@/lib/tracking/checkout';
import type { Address, PaymentData, ShippingChoice } from '@/lib/db/schema';
import { priceCart, publicLines, type Pricing } from './pricing';
import { InsufficientStockError, reserveStock } from './stock';
import { canRevive } from './revive';
import type { CreateOrderInput, PaymentInput } from './validation';

export type PaymentOutcome = { status: PaymentResult['status'] | 'error'; message: string };
export type CreateOrderResult =
  | { ok: true; token: string; number: number; payment: PaymentOutcome }
  | { ok: false; error: string; code: 'stock' | 'pricing_changed' | 'coupon' | 'shipping' | 'payment_method' | 'payments_unavailable' | 'invalid' | 'rate_limit'; pricing?: ReturnType<typeof pricingForClient> };

export function pricingForClient(p: Pricing) {
  return {
    /** cart lines only: the browser copies them back to the cart */
    lines: publicLines(p.lines.filter(l => !l.offer)),
    bumpLines: p.lines.filter(l => l.offer).map(l => ({ ...publicLines([l])[0], bumpId: l.offer!.replace(/^bump:/, '') })),
    offers: p.offers, goodsDiscountCents: p.goodsDiscountCents, warnings: p.warnings, subtotalCents: p.subtotalCents, coupon: p.coupon, couponError: p.couponError,
    couponDiscountCents: p.couponDiscountCents, shippingOptions: p.shippingOptions.map(o => ({ id: o.id, name: o.name, carrier: o.carrier, priceCents: o.priceCents, days: o.days, originalPriceCents: o.originalPriceCents, free: o.free })),
    shippingId: p.shipping?.id ?? null, shippingCents: p.shippingCents, pixDiscountPercent: p.pixDiscountPercent, pixDiscountCents: p.pixDiscountCents,
    discountCents: p.discountCents, totalCents: p.totalCents, totalPixCents: p.totalPixCents, maxInstallments: p.maxInstallments,
  };
}
export type ClientPricing = ReturnType<typeof pricingForClient>;

const splitName = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') || parts[0] };
};

const PIX_BUDGET_MS = 27_000; // for all the tries together (the routes stop at 45 s)
const PIX_TRY_MS = 12_000; // for one gateway while there is another one to try

function withLimit<T>(p: Promise<T>, ms: number, name: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new PaymentError(`${name}: não respondeu a tempo`)), ms); });
  return Promise.race([p, limit]).finally(() => clearTimeout(timer));
}

/**
 * Makes the Pix; when the gateway fails, tries the next one that is connected. The customer only ever sees the code that
 * worked, so a code left behind at the first gateway (a slow answer, for example) can never be paid.
 */
async function pixWithFallback(first: PaymentGateway, req: PaymentRequest): Promise<{ provider: PaymentGateway; result: PaymentResult }> {
  const line = [first, ...(first.id === 'simulated' ? [] : await otherGateways('pix', first.id))];
  const deadline = Date.now() + PIX_BUDGET_MS;
  for (const [i, provider] of line.entries()) {
    const next = line[i + 1];
    const left = deadline - Date.now();
    try {
      const result = await withLimit(provider.createPix(req), next ? Math.min(PIX_TRY_MS, left) : left, provider.name);
      if (!next || !['rejected', 'cancelled'].includes(result.status)) return { provider, result };
      throw new PaymentError(`${provider.name}: Pix ${paymentStatusLabel(result.status).toLowerCase()}`);
    } catch (e) {
      if (!next || deadline - Date.now() < 3_000) throw e;
      const msg = e instanceof Error ? e.message : String(e);
      console.error('[checkout] pix falhou, tentando outro gateway', req.orderId, `${provider.id} -> ${next.id}`, msg);
      queueAlert({ title: `🟠 ${provider.name} não gerou um Pix`, lines: [`A loja tentou sozinha com ${next.name}.`, `Motivo: ${cleanError(msg)}`], key: `gateway:${provider.id}`, every: 1800, path: `/admin/pedidos/${req.orderId}/` });
      await addOrderEvent(req.orderId, 'payment', `${provider.name} não gerou o Pix (${msg}). Tentando com ${next.name}.`, 'system').catch(() => {});
    }
  }
  throw new PaymentError('Nenhum gateway de Pix');
}

/** A customer wanted to pay and could not: the owner hears right away, with the order to call her. */
function pixAlert(o: { id: number; number: number; totalCents: number }, why: string) {
  queueAlert({ title: '🔴 O Pix não foi gerado', lines: [`Pedido #${o.number} · ${brl(o.totalCents)}`, `Motivo: ${why}`, 'A cliente ficou sem pagar. Chame ela no WhatsApp.'], key: `pix:${o.id}`, every: 600, path: `/admin/pedidos/${o.id}/` });
}

/** Creates the payment at the provider for an existing pending order and stores the result. Never throws. */
export async function attemptPayment(orderId: number, payment: PaymentInput, actor = 'cliente', ctx: { ip?: string | null; gateway?: PaymentGateway } = {}): Promise<PaymentOutcome> {
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId)).limit(1);
  if (!o) return { status: 'error', message: 'Pedido não encontrado' };
  const items = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, orderId)).orderBy(asc(schema.orderItems.id));
  let cpf = '';
  try { cpf = o.cpfEncrypted ? decrypt(o.cpfEncrypted) : ''; } catch { cpf = ''; }
  const { firstName, lastName } = splitName(o.name);
  try {
    const chosen = ctx.gateway ?? getGateway(o.paymentProvider);
    const req: PaymentRequest = {
      orderId: o.id, orderNumber: o.number, amountCents: o.totalCents, method: payment.method,
      // the real product name, never "Pedido #N": ParadisePag checks this text and refuses the charge (tested 2026-12-23)
      description: items[0] ? `${tidyTitle(items[0].title)}${items.length > 1 ? ` e mais ${items.length - 1}` : ''}` : `Pedido #${o.number}`,
      payer: { email: o.email, firstName, lastName, name: o.name, cpf, phone: o.phone, address: o.shippingAddress, ip: ctx.ip ?? null },
      utm: o.utm ?? {},
      items: items.map(i => ({ id: String(i.variantId ?? i.id), title: i.variantTitle ? `${i.title} (${i.variantTitle})` : i.title, quantity: i.quantity, unitPriceCents: i.priceCents })),
      card: payment.method === 'credit_card' ? { token: payment.token, installments: payment.installments, paymentMethodId: payment.paymentMethodId, issuerId: payment.issuerId, deviceId: payment.deviceId, holderName: payment.holderName } : undefined,
      idempotencyKey: `order-${o.id}-${randomUUID()}`,
    };
    const { provider, result: r } = payment.method === 'pix' ? await pixWithFallback(chosen, req)
      : { provider: chosen, result: payment.method === 'boleto' ? await chosen.createBoleto(req) : await chosen.createCard(req) };
    const paymentStatus = r.status === 'approved' ? 'pending' : r.status === 'refunded' ? 'pending' : r.status; // approved is set by markOrderPaid
    await db.update(schema.orders).set({
      paymentId: r.paymentId, paymentProvider: provider.id, paymentData: { ...r.data, statusDetail: r.statusDetail ?? undefined } as PaymentData, paymentStatus, updatedAt: new Date(),
    }).where(eq(schema.orders.id, orderId));
    const label = payment.method === 'pix' ? 'Pix' : payment.method === 'boleto' ? 'Boleto' : `Cartão${r.data.cardLast4 ? ` final ${r.data.cardLast4}` : ''} em ${payment.method === 'credit_card' ? payment.installments : 1}x`;
    await addOrderEvent(orderId, 'payment', `${label}: ${paymentStatusLabel(r.status)}${r.status === 'rejected' || r.status === 'in_process' ? ` – ${r.message}` : ''} · ${brl(o.totalCents)}${r.note ? ` (${provider.name}: ${r.note})` : ''}`, actor,
      { paymentId: r.paymentId, status: r.status, statusDetail: r.statusDetail, provider: provider.id });
    if (r.status === 'approved') await markOrderPaid(orderId, provider.id);
    else if (payment.method === 'pix' && r.data.pixQrCode) queueOrderPurchase(orderId); // ads may count the purchase here (Marketing > "Quando contar a venda")
    if (r.status === 'rejected') queueUtmify(orderId, 'refused');
    if (payment.method === 'pix' && r.status !== 'approved' && !r.data.pixQrCode) pixAlert(o, `${provider.name} respondeu “${paymentStatusLabel(r.status)}” e não mandou o código`);
    return { status: r.status, message: r.message };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('[checkout] pagamento falhou', orderId, msg);
    if (payment.method === 'pix') pixAlert(o, cleanError(msg));
    await addOrderEvent(orderId, 'payment', `Falha ao criar pagamento: ${msg}`, 'system').catch(() => {});
    return { status: 'error', message: e instanceof PaymentError ? e.publicMessage : 'Não foi possível processar o pagamento. Tente novamente.' };
  }
}

/** Gateway for a new payment of this method; checks that a card token came from that gateway's SDK. */
async function gatewayFor(payment: PaymentInput): Promise<{ gateway: PaymentGateway } | { error: string; code: 'payments_unavailable' | 'payment_method' }> {
  const gateway = await resolveGateway(payment.method);
  if (!gateway) queueAlert({ title: '🔴 Uma cliente não conseguiu pagar', lines: ['Nenhum gateway está ligado para a forma que ela escolheu.'], key: 'no-gateway', every: 1800, path: '/admin/integracoes/' });
  if (!gateway) return { code: 'payments_unavailable', error: 'Esta forma de pagamento está indisponível no momento. Escolha outra ou fale com a gente pelo WhatsApp.' };
  if (payment.method === 'credit_card') {
    const tk = (await gateway.capabilities()).cardTokenization;
    if (!tk) return { code: 'payment_method', error: 'Pagamento com cartão indisponível no momento' };
    if (payment.gateway && payment.gateway !== tk.kind) return { code: 'payment_method', error: 'A forma de pagamento foi atualizada. Recarregue a página e digite o cartão de novo.' };
  }
  return { gateway };
}

/** "Finalizar pedido" sent twice (double click, slow network retry): the order already created for this attempt key. */
async function orderForAttempt(ex: Pick<typeof db, 'execute'>, key: string): Promise<CreateOrderResult | null> {
  const [o] = await ex.execute<{ number: number; public_token: string; payment_status: string; paid_at: Date | null }>(sql`
    select o.number, o.public_token, o.payment_status, o.paid_at from order_events e join orders o on o.id = e.order_id
    where e.type = 'created' and e.data->>'attemptKey' = ${key} and e.created_at > now() - interval '1 day'
    order by e.id desc limit 1`);
  if (!o) return null;
  const status: PaymentOutcome['status'] = o.paid_at ? 'approved' : o.payment_status === 'rejected' ? 'rejected' : o.payment_status === 'in_process' ? 'in_process' : 'pending';
  return { ok: true, token: o.public_token, number: Number(o.number), payment: { status, message: paymentMessage(status) } };
}
const MAX_UNITS_PER_VARIANT = 10;
const MAX_OPEN_PER_PERSON = 3; // unpaid orders per e-mail or CPF (24 h)
const MAX_OPEN_PER_IP = 5;

class DuplicateAttemptError extends Error { constructor(public result: CreateOrderResult) { super('duplicate checkout attempt'); } }

export async function createOrder(input: CreateOrderInput, ctx: { ip?: string | null } = {}): Promise<CreateOrderResult> {
  if (input.attemptKey) {
    const prev = await orderForAttempt(db, input.attemptKey);
    if (prev) return prev;
  }
  const settings = await getSettings();
  if (!payableMethods(settings.payments).includes(input.payment.method)) return { ok: false, code: 'payment_method', error: 'Forma de pagamento indisponível' };
  const gw = await gatewayFor(input.payment);
  if ('error' in gw) return { ok: false, code: gw.code, error: gw.error };
  const providerName = gw.gateway.id;

  const pricing = await priceCart({
    items: input.items, bumps: input.bumps, couponCode: input.couponCode, cep: input.address.cep, shippingId: input.shippingId, paymentMethod: input.payment.method,
  });
  const fail = (code: Extract<CreateOrderResult, { ok: false }>['code'], error: string): CreateOrderResult => ({ ok: false, code, error, pricing: pricingForClient(pricing) });
  const problem = pricing.problems[0];
  if (problem) return fail('stock', problem.kind === 'gone' ? `“${problem.title}” não está mais disponível` : problem.available > 0 ? `Estoque insuficiente para ${problem.title}: só restam ${problem.available}` : `Estoque insuficiente para ${problem.title}`);
  if (!pricing.lines.length) return fail('stock', 'Seu carrinho está vazio');
  if (input.couponCode && !pricing.coupon) return fail('coupon', pricing.couponError ?? 'Cupom inválido');
  if (!pricing.shipping) return fail('shipping', 'Escolha uma opção de frete');
  if (input.payment.method === 'credit_card' && input.payment.installments > pricing.maxInstallments) return fail('invalid', `Parcelamento máximo: ${pricing.maxInstallments}x sem juros`);
  if (input.expectedTotalCents != null && input.expectedTotalCents !== pricing.totalCents) return fail('pricing_changed', `O total foi atualizado para ${brl(pricing.totalCents)}. Confira e finalize de novo.`);
  if (pricing.totalCents < 100) return fail('invalid', 'Valor do pedido inválido');
  // Anti stock-hoarding (unpaid Pix/boleto orders hold stock): units per product per order, and open unpaid orders per
  // e-mail / CPF / IP in the last 24 h. Paid orders never count.
  if (pricing.lines.some(l => l.quantity > MAX_UNITS_PER_VARIANT)) return fail('invalid', `No máximo ${MAX_UNITS_PER_VARIANT} unidades de cada produto por pedido. Para atacado, fale com a gente pelo WhatsApp.`);
  {
    const cpfHash = keyedHash(`cpf:${input.customer.cpf.replace(/\D/g, '')}`);
    const [open] = await db.execute<{ by_email: string; by_ip: string; by_cpf: string }>(sql`
      select count(*) filter (where lower(email) = lower(${input.customer.email})) as by_email,
             count(*) filter (where ${ctx.ip ?? ''} <> '' and tracking->>'ip' = ${ctx.ip ?? ''}) as by_ip,
             count(*) filter (where tracking->>'cpfHash' = ${cpfHash}) as by_cpf
      from orders where status = 'pending' and paid_at is null and parent_order_id is null and created_at > now() - interval '24 hours'
        -- a Pix that already ran out must not keep her from buying again
        and (payment_method <> 'pix' or coalesce((payment_data->>'pixExpiresAt')::timestamptz, created_at + interval '30 minutes') > now())`);
    if (Number(open?.by_email) >= MAX_OPEN_PER_PERSON || Number(open?.by_cpf) >= MAX_OPEN_PER_PERSON || Number(open?.by_ip) >= MAX_OPEN_PER_IP) {
      return fail('rate_limit', 'Você já tem pedidos aguardando pagamento. Pague um deles, espere o Pix vencer para fazer outro ou fale com a gente pelo WhatsApp.');
    }
  }

  const { sessionId, utm } = await readAttribution().catch(() => ({ sessionId: null, utm: {} }));
  const tracking = { ...(await captureCheckoutContext()), cpfHash: keyedHash(`cpf:${input.customer.cpf.replace(/\D/g, '')}`) }; // fbp/fbc/_ttp/_ga/IP/UA for the server-side Purchase (src/lib/tracking); cpfHash only for the open-orders limit
  const c = input.customer;
  const cpfEncrypted = encrypt(c.cpf);
  const address: Address = { ...input.address, name: c.name, phone: c.phone };
  const ship = pricing.shipping;
  const shipping: ShippingChoice = { provider: ship.provider, serviceId: ship.serviceId, carrier: ship.carrier, name: ship.name, priceCents: ship.priceCents, days: ship.days };
  const publicToken = randomToken();

  let created: { id: number; number: number };
  try {
    created = await db.transaction(async tx => {
      if (input.attemptKey) {
        // two requests with the same key: the second waits here for the first to commit, then returns its order
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`checkout:${input.attemptKey}`}))`);
        const prev = await orderForAttempt(tx, input.attemptKey);
        if (prev) throw new DuplicateAttemptError(prev);
      }
      const [customer] = await tx.insert(schema.customers).values({ email: c.email, name: c.name, phone: c.phone, cpfEncrypted, acceptsMarketing: c.acceptsMarketing })
        .onConflictDoUpdate({
          target: schema.customers.email,
          // B2: anyone can type someone else's e-mail at checkout, so an existing customer's name/phone/CPF are only filled
          // when empty (each order keeps its own copy of what was typed).
          set: {
            name: sql`coalesce(nullif(${schema.customers.name}, ''), ${c.name})`, phone: sql`coalesce(nullif(${schema.customers.phone}, ''), ${c.phone})`,
            cpfEncrypted: sql`coalesce(${schema.customers.cpfEncrypted}, ${cpfEncrypted})`,
            acceptsMarketing: sql`${schema.customers.acceptsMarketing} or ${c.acceptsMarketing}`,
          },
        }).returning({ id: schema.customers.id });
      const [{ n }] = await tx.execute<{ n: string }>(sql`select nextval('order_number_seq') as n`);
      const [order] = await tx.insert(schema.orders).values({
        number: Number(n), publicToken, customerId: customer.id, email: c.email, name: c.name, phone: c.phone, cpfEncrypted,
        shippingAddress: address, status: 'pending', paymentStatus: 'pending', paymentMethod: input.payment.method, paymentProvider: providerName,
        subtotalCents: pricing.subtotalCents, discountCents: pricing.discountCents, shippingCents: pricing.shippingCents, totalCents: pricing.totalCents,
        couponCode: pricing.coupon?.code ?? null, discounts: pricing.offers.discounts, shipping, stockReserved: true, customerNote: input.note || null, utm, sessionId, tracking,
      }).returning({ id: schema.orders.id, number: schema.orders.number });
      await tx.insert(schema.orderItems).values(pricing.lines.map(l => ({
        orderId: order.id, productId: l.productId, variantId: l.variantId, title: l.title, variantTitle: l.variantTitle || null, sku: l.sku,
        imageUrl: l.imageUrl, priceCents: l.priceCents, quantity: l.quantity, offer: l.offer ?? null,
      })));
      await reserveStock(tx, pricing.lines.map(l => ({ variantId: l.variantId, quantity: l.quantity, title: l.variantTitle ? `${l.title} (${l.variantTitle})` : l.title })));
      if (pricing.coupon) {
        const used = await tx.update(schema.coupons).set({ usedCount: sql`${schema.coupons.usedCount} + 1` })
          .where(and(eq(schema.coupons.code, pricing.coupon.code), or(isNull(schema.coupons.maxUses), lt(schema.coupons.usedCount, schema.coupons.maxUses))))
          .returning({ id: schema.coupons.id });
        if (!used.length) throw new CouponExhaustedError();
      }
      await tx.insert(schema.orderEvents).values({
        orderId: order.id, type: 'created', actor: 'cliente',
        message: `Pedido criado · ${brl(pricing.totalCents)} · ${input.payment.method === 'pix' ? 'Pix' : input.payment.method === 'boleto' ? 'Boleto' : 'Cartão'}`,
        data: {
          couponDiscountCents: pricing.couponDiscountCents, goodsDiscountCents: pricing.goodsDiscountCents, pixDiscountCents: pricing.pixDiscountCents, pixDiscountPercent: pricing.pixDiscountPercent,
          shipping: ship.id, provider: providerName, ...(input.attemptKey ? { attemptKey: input.attemptKey } : {}),
        },
      });
      await tx.insert(schema.orderEvents).values({ orderId: order.id, type: 'stock', actor: 'system', message: 'Estoque reservado' });
      if (c.acceptsMarketing) await tx.insert(schema.newsletterSubscribers).values({ email: c.email, source: 'checkout' }).onConflictDoNothing();
      return order;
    });
  } catch (e) {
    if (e instanceof InsufficientStockError) return fail('stock', e.message);
    if (e instanceof CouponExhaustedError) return fail('coupon', 'Este cupom acabou de esgotar');
    if (e instanceof DuplicateAttemptError) return e.result;
    throw e;
  }

  queueUtmify(created.id, 'waiting_payment', { ip: ctx.ip });
  const payment = await attemptPayment(created.id, input.payment, 'cliente', ctx);
  const sendReceived = input.payment.method !== 'credit_card' || payment.status === 'in_process';
  await closeCartsForOrder(created.id, c.email, sessionId).catch(e => console.error('[checkout] carrinho salvo', e));
  runAfter(async () => {
    if (sendReceived) await sendOrderEmail('received', created.id);
    if (input.payment.method === 'pix') await scheduleRecovery(created.id);
    await expireStaleOrders(20);
    await sendCartReminders(10);
  });
  return { ok: true, token: publicToken, number: created.number, payment };
}

class CouponExhaustedError extends Error {}

export function runAfter(fn: () => Promise<unknown>) {
  const run = () => fn().catch(e => console.error('[checkout] after()', e));
  try { after(run); } catch { void run(); }
}

/**
 * Retry / change the payment of a pending order from its status page (rejected card, expired Pix…).
 * Recomputes the total when switching to/from Pix (Pix discount).
 */
export async function retryPayment(token: string, payment: PaymentInput, ctx: { ip?: string | null } = {}): Promise<{ ok: boolean; error?: string; payment?: PaymentOutcome }> {
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.publicToken, token)).limit(1);
  if (!o) return { ok: false, error: 'Pedido não encontrado' };
  const back = payment.method === 'pix' && canRevive(o); // expired, she came back to pay
  if (!back && (o.status !== 'pending' || o.paidAt)) return { ok: false, error: 'Este pedido não está aguardando pagamento' };
  if (!back && o.paymentStatus === 'in_process') return { ok: false, error: 'Seu pagamento está em análise. Aguarde o resultado por e-mail.' };
  const settings = await getSettings();
  if (!payableMethods(settings.payments).includes(payment.method)) return { ok: false, error: 'Forma de pagamento indisponível' };
  const gw = await gatewayFor(payment);
  if ('error' in gw) return { ok: false, error: gw.error };

  const [created] = await db.select({ data: schema.orderEvents.data }).from(schema.orderEvents)
    .where(and(eq(schema.orderEvents.orderId, o.id), eq(schema.orderEvents.type, 'created'))).limit(1);
  const d = (created?.data ?? {}) as { couponDiscountCents?: number; goodsDiscountCents?: number; pixDiscountPercent?: number };
  const couponDiscount = d.goodsDiscountCents ?? d.couponDiscountCents ?? o.discountCents;
  const pct = d.pixDiscountPercent ?? 0;
  const pixDiscount = payment.method === 'pix' ? Math.floor(((o.subtotalCents - couponDiscount) * pct) / 100) : 0;
  const total = Math.max(0, o.subtotalCents - couponDiscount + o.shippingCents - pixDiscount);

  if (payment.method === 'credit_card') {
    const cap = Math.min(settings.payments.maxInstallments, (await gw.gateway.capabilities()).maxInstallments);
    const max = installments(total, cap, settings.payments.minInstallmentCents)?.n ?? 1;
    if (payment.installments > max) return { ok: false, error: `Parcelamento máximo: ${max}x sem juros` };
  }

  if (back) {
    try {
      if (!(await reviveOrder(o.id))) return { ok: false, error: 'Este pedido não pode mais ser pago por aqui. Faça um novo pedido ou fale com a gente pelo WhatsApp.' };
    } catch (e) {
      if (e instanceof InsufficientStockError) return { ok: false, error: `${tidyTitle(e.title)} acabou enquanto o pedido esperava. Fale com a gente no WhatsApp ou escolha outra peça.` };
      throw e;
    }
  }

  // the previous Pix/boleto must not be payable anymore
  if (o.paymentId && o.paymentProvider !== 'simulated' && o.paymentStatus === 'pending') {
    try { await getGateway(o.paymentProvider).cancel(o.paymentId); } catch (e) { console.warn('[checkout] cancelar pagamento anterior', e instanceof Error ? e.message : e); }
  }
  await db.update(schema.orders).set({ paymentMethod: payment.method, discountCents: couponDiscount + pixDiscount, totalCents: total, updatedAt: new Date() })
    .where(eq(schema.orders.id, o.id));
  await addOrderEvent(o.id, 'payment', `Nova tentativa de pagamento (${payment.method === 'pix' ? 'Pix' : payment.method === 'boleto' ? 'Boleto' : 'Cartão'}) · ${brl(total)}`, 'cliente');
  // the order keeps its old gateway until the new payment exists: the number and the gateway must always match
  const result = await attemptPayment(o.id, payment, 'cliente', { ...ctx, gateway: gw.gateway });
  if (payment.method !== 'credit_card' && result.status === 'pending') runAfter(async () => {
    await sendOrderEmail('received', o.id);
    await scheduleRecovery(o.id); // Pix only; replaces the reminders of the old code
  });
  return { ok: result.status !== 'error', error: result.status === 'error' ? result.message : undefined, payment: result };
}

/**
 * Cancels unpaid orders whose payment window ended (and releases their stock):
 * Pix 30 min after the QR expired, boleto after 4 days, card pending/rejected after 2 h (in analysis: 3 days).
 */
export async function expireStaleOrders(limit = 100): Promise<{ expired: number; ids: number[] }> {
  const rows = await db.execute<{ id: number }>(sql`
    select id from orders
    where status = 'pending' and paid_at is null and (
      (payment_method = 'pix' and coalesce((payment_data->>'pixExpiresAt')::timestamptz, created_at + interval '30 minutes') < now() - interval '30 minutes')
      or (payment_method = 'boleto' and created_at < now() - interval '4 days')
      or (payment_method = 'credit_card' and payment_status <> 'in_process' and created_at < now() - interval '2 hours')
      or (payment_method = 'credit_card' and payment_status = 'in_process' and created_at < now() - interval '3 days')
    )
    order by created_at asc
    limit ${limit}`);
  const ids: number[] = [];
  for (const r of rows) {
    // last look at the bank: the notice of a paid Pix may have been lost
    if (await reconcilePayment(Number(r.id)).catch(() => false)) continue;
    try { if (await expireOrder(Number(r.id))) ids.push(Number(r.id)); } catch (e) { console.error('[expire] pedido', r.id, e); }
  }
  return { expired: ids.length, ids };
}

/** Review reminder N days after delivery (once per order). */
export const REVIEW_REMINDER_DAYS = 7;
export async function sendReviewReminders(limit = 100): Promise<{ sent: number }> {
  const rows = await db.execute<{ id: number }>(sql`
    select o.id from orders o
    where o.status = 'delivered'
      and o.delivered_at < now() - make_interval(days => ${REVIEW_REMINDER_DAYS})
      and o.delivered_at > now() - make_interval(days => ${REVIEW_REMINDER_DAYS + 14})
      and not exists (select 1 from order_events e where e.order_id = o.id and e.type = 'email' and e.data->>'kind' = 'review_request')
      and not exists (select 1 from reviews r where r.order_id = o.id)
    limit ${limit}`);
  let sent = 0;
  for (const r of rows) if (await sendOrderEmail('review_request', Number(r.id))) sent++;
  return { sent };
}

/** The Pix of this order ran out and she is back to buy again: closes it now, without waiting the 30 minutes of the general rule. */
export async function expireIfOver(orderId: number): Promise<void> {
  const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId)).limit(1);
  if (!o || o.status !== 'pending' || o.paidAt || o.paymentMethod !== 'pix') return;
  const ends = o.paymentData.pixExpiresAt ? Date.parse(o.paymentData.pixExpiresAt) : o.createdAt.getTime() + 30 * 60_000;
  if (ends > Date.now() - 60_000) return;
  if (await reconcilePayment(o.id).catch(() => false)) return; // paid at the last second
  await expireOrder(o.id);
}
