import 'server-only';
import { and, eq, gte, inArray, isNotNull } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import type { ShippingChoice } from '@/lib/db/schema';
import { onlyDigits } from '@/lib/checkout/validation';
import { addOrderEvent, markOrderDelivered, markOrderShipped } from '@/lib/orders';
import { decrypt } from '@/lib/crypto';
import { meCalculate, meFetch, meToken, meTrackingUrl, MelhorEnvioError, type MeProduct, type MeTracking } from './melhorenvio';

/** Public shape (contract with the storefront product page). */
export type ShippingOption = { id: string; name: string; carrier: string; priceCents: number; days: number | null };
/** Internal shape: what we need to store the choice on the order. */
export type QuotedOption = ShippingOption & { provider: ShippingChoice['provider']; serviceId: string; originalPriceCents: number; free: boolean };

export type Parcel = { id: string; quantity: number; unitPriceCents: number; weightGrams: number | null; heightCm: number | null; widthCm: number | null; lengthCm: number | null };

const DEFAULT_DIMS = { weightGrams: 300, heightCm: 4, widthCm: 25, lengthCm: 30 };
// Correios minimums (cm) so the API never rejects a tiny box
const MIN = { h: 2, w: 11, l: 16 };

const quoteCache = new Map<string, { at: number; options: QuotedOption[] }>();
const CACHE_MS = 10 * 60 * 1000;

function toMeProducts(parcels: Parcel[]): MeProduct[] {
  return parcels.map(p => ({
    id: p.id,
    height: Math.max(MIN.h, p.heightCm ?? DEFAULT_DIMS.heightCm),
    width: Math.max(MIN.w, p.widthCm ?? DEFAULT_DIMS.widthCm),
    length: Math.max(MIN.l, p.lengthCm ?? DEFAULT_DIMS.lengthCm),
    weight: Math.max(0.05, (p.weightGrams ?? DEFAULT_DIMS.weightGrams) / 1000),
    insurance_value: p.unitPriceCents / 100,
    quantity: p.quantity,
  }));
}

function manualOptions(rates: { name: string; priceCents: number; days: number }[], handlingDays: number): QuotedOption[] {
  return rates.map((r, i) => ({
    id: `manual:${i}`, name: r.name, carrier: /pac|sedex|correios|mini/i.test(r.name) ? 'Correios' : 'Entrega',
    priceCents: r.priceCents, originalPriceCents: r.priceCents, days: r.days + handlingDays,
    provider: 'manual' as const, serviceId: String(i), free: false,
  }));
}

/**
 * Shipping quote: Melhor Envio when MELHOR_ENVIO_TOKEN and the origin CEP are set, otherwise (or when the API fails)
 * the manual rates from settings. Adds handlingDays. Free shipping (threshold or coupon) makes the cheapest option R$0.
 * Threshold: null = never free, 0 = free on every order.
 */
export async function quoteShipping(opts: { cep: string; parcels: Parcel[]; subtotalCents: number; freeShipping?: boolean }): Promise<{ options: QuotedOption[]; source: 'melhorenvio' | 'manual' }> {
  const { shipping } = await getSettings();
  const cep = onlyDigits(opts.cep);
  const origin = onlyDigits(shipping.originCep);
  let options: QuotedOption[] = [];
  let source: 'melhorenvio' | 'manual' = 'manual';

  if (cep.length === 8 && opts.parcels.length) {
    if (origin.length === 8 && (await meToken())) {
      const products = toMeProducts(opts.parcels);
      const key = `${origin}>${cep}:${JSON.stringify(products)}`;
      const hit = quoteCache.get(key);
      if (hit && Date.now() - hit.at < CACHE_MS) { options = hit.options.map(o => ({ ...o })); source = 'melhorenvio'; }
      else {
        try {
          const quotes = await meCalculate(origin, cep, products);
          options = quotes
            .filter(q => !q.error && (q.custom_price ?? q.price))
            .map(q => {
              const cents = Math.round(Number(q.custom_price ?? q.price) * 100);
              const days = (q.custom_delivery_time ?? q.delivery_time ?? null);
              return {
                id: `me:${q.id}`, name: q.name, carrier: q.company?.name ?? 'Transportadora', priceCents: cents, originalPriceCents: cents,
                days: days == null ? null : days + shipping.handlingDays, provider: 'melhorenvio' as const, serviceId: String(q.id), free: false,
              };
            })
            .filter(o => Number.isFinite(o.priceCents) && o.priceCents >= 0);
          if (options.length) { source = 'melhorenvio'; quoteCache.set(key, { at: Date.now(), options: options.map(o => ({ ...o })) }); }
        } catch (e) {
          console.error('[shipping] Melhor Envio falhou, usando tabela manual:', e instanceof Error ? e.message : e);
        }
      }
    }
    if (!options.length) options = manualOptions(shipping.manualRates, shipping.handlingDays);
  }

  options.sort((a, b) => a.priceCents - b.priceCents || (a.days ?? 99) - (b.days ?? 99));
  options = options.slice(0, 6);

  const threshold = shipping.freeShippingMinCents;
  const free = !!opts.freeShipping || (threshold != null && opts.subtotalCents >= threshold);
  if (free && options.length) { options[0] = { ...options[0], priceCents: 0, free: true }; }
  return { options, source };
}

export const publicOption = (o: QuotedOption): ShippingOption => ({ id: o.id, name: o.name, carrier: o.carrier, priceCents: o.priceCents, days: o.days });

export type CepInfo = { cep: string; street: string; district: string; city: string; state: string; complement: string };

/** Address autofill via ViaCEP. Returns null when the CEP does not exist. Throws on network errors. */
export async function lookupCep(cepInput: string): Promise<CepInfo | null> {
  const cep = onlyDigits(cepInput);
  if (cep.length !== 8) return null;
  const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: AbortSignal.timeout(5000), next: { revalidate: 86400 } });
  if (!res.ok) { if (res.status === 400) return null; throw new Error(`ViaCEP HTTP ${res.status}`); }
  const j = await res.json() as { erro?: boolean | string; logradouro?: string; bairro?: string; localidade?: string; uf?: string; complemento?: string };
  if (j.erro) return null;
  return { cep, street: j.logradouro ?? '', district: j.bairro ?? '', city: j.localidade ?? '', state: j.uf ?? '', complement: j.complemento ?? '' };
}

/* ---------------- labels (admin "Gerar etiqueta") ---------------- */

type MeUser = {
  firstname?: string; lastname?: string; email?: string; document?: string; company_document?: string;
  phone?: { phone?: string } | string;
  address?: { address?: string; number?: string; complement?: string; district?: string; postal_code?: string; city?: { city?: string; state?: { state_abbr?: string } } };
};

async function senderAddress() {
  const { store, contact, shipping } = await getSettings();
  const me = await meFetch<MeUser>('/api/v2/me').catch(() => ({} as MeUser));
  const originCep = onlyDigits(shipping.originCep) || onlyDigits(me.address?.postal_code);
  const via = originCep ? await lookupCep(originCep).catch(() => null) : null;
  const numberFromContact = contact.address.match(/,\s*(\d+)/)?.[1];
  const phone = typeof me.phone === 'string' ? me.phone : me.phone?.phone;
  return {
    name: store.name || [me.firstname, me.lastname].filter(Boolean).join(' '),
    phone: onlyDigits(phone || contact.whatsapp).replace(/^55(?=\d{10,11}$)/, ''),
    email: me.email || contact.email,
    document: onlyDigits(me.document) || undefined,
    company_document: onlyDigits(me.company_document) || undefined,
    address: me.address?.address || via?.street || '',
    complement: me.address?.complement || '',
    number: me.address?.number || numberFromContact || 'S/N',
    district: me.address?.district || via?.district || '',
    city: me.address?.city?.city || via?.city || '',
    state_abbr: me.address?.city?.state?.state_abbr || via?.state || '',
    country_id: 'BR',
    postal_code: originCep,
  };
}

const MANUAL_SERVICE_IDS: [RegExp, number][] = [[/sedex/i, 2], [/mini/i, 17], [/pac/i, 1]];

/**
 * Buys a Melhor Envio label for the order: cart -> checkout (pays from the ME wallet) -> generate -> print.
 * Saves orders.shipping_label_id and the tracking code (when Correios already assigned one). Idempotent: when the
 * order already has a label, it only re-prints it.
 */
export async function buyShippingLabel(orderId: number, actor: string): Promise<{ labelUrl: string; trackingCode: string | null }> {
  if (!(await meToken())) throw new Error('Etiquetas indisponíveis: cole o token do Melhor Envio em Admin > Integrações > Melhor Envio (Melhor Envio > Configurações > Permissões de acesso > Gerar token).');
  const [order] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId)).limit(1);
  if (!order) throw new Error('Pedido não encontrado.');
  if (!['paid', 'processing', 'shipped'].includes(order.status)) throw new Error('Só é possível gerar etiqueta de pedido pago.');

  let labelId = order.shippingLabelId;
  try {
    if (!labelId) {
      let service = order.shipping?.provider === 'melhorenvio' ? Number(order.shipping.serviceId) : NaN;
      if (!Number.isFinite(service)) service = MANUAL_SERVICE_IDS.find(([re]) => re.test(order.shipping?.name ?? ''))?.[1] ?? NaN;
      if (!Number.isFinite(service)) throw new Error(`O frete "${order.shipping?.name ?? '?'}" não é do Melhor Envio. Gere a etiqueta direto no painel do Melhor Envio.`);

      const items = await db.select({
        title: schema.orderItems.title, quantity: schema.orderItems.quantity, priceCents: schema.orderItems.priceCents,
        weightGrams: schema.products.weightGrams, heightCm: schema.products.heightCm, widthCm: schema.products.widthCm, lengthCm: schema.products.lengthCm,
      }).from(schema.orderItems).leftJoin(schema.products, eq(schema.products.id, schema.orderItems.productId)).where(eq(schema.orderItems.orderId, orderId));

      const prods = toMeProducts(items.map((it, i) => ({ id: String(i), quantity: it.quantity, unitPriceCents: it.priceCents, weightGrams: it.weightGrams, heightCm: it.heightCm, widthCm: it.widthCm, lengthCm: it.lengthCm })));
      const volume = {
        height: Math.min(100, prods.reduce((n, p) => n + p.height * p.quantity, 0)),
        width: Math.max(...prods.map(p => p.width)),
        length: Math.max(...prods.map(p => p.length)),
        weight: Math.round(prods.reduce((n, p) => n + p.weight * p.quantity, 0) * 1000) / 1000,
      };
      const a = order.shippingAddress;
      let cpf: string | undefined;
      try { cpf = order.cpfEncrypted ? decrypt(order.cpfEncrypted) : undefined; } catch { cpf = undefined; }
      const productsValue = order.subtotalCents / 100;

      const cart = await meFetch<{ id: string }>('/api/v2/me/cart', {
        body: {
          service,
          from: await senderAddress(),
          to: {
            name: a.name || order.name, phone: onlyDigits(order.phone), email: order.email, document: cpf,
            address: a.street, complement: a.complement ?? '', number: a.number, district: a.district, city: a.city,
            state_abbr: a.state, country_id: 'BR', postal_code: onlyDigits(a.cep),
          },
          products: items.map(it => ({ name: it.title, quantity: it.quantity, unitary_value: it.priceCents / 100 })),
          volumes: [volume],
          options: {
            insurance_value: productsValue, receipt: false, own_hand: false, reverse: false, non_commercial: true,
            platform: 'Loja', tags: [{ tag: `Pedido #${order.number}`, url: null }],
          },
        },
      });
      labelId = cart.id;
      await db.update(schema.orders).set({ shippingLabelId: labelId, updatedAt: new Date() }).where(eq(schema.orders.id, orderId));
      await addOrderEvent(orderId, 'shipping', 'Etiqueta adicionada ao carrinho do Melhor Envio', actor, { labelId, service });
      await meFetch('/api/v2/me/shipment/checkout', { body: { orders: [labelId] } });
      await meFetch('/api/v2/me/shipment/generate', { body: { orders: [labelId] } });
      await addOrderEvent(orderId, 'shipping', 'Etiqueta comprada e gerada no Melhor Envio', actor, { labelId });
    }

    const printed = await meFetch<{ url: string }>('/api/v2/me/shipment/print', { body: { mode: 'public', orders: [labelId] } });
    let trackingCode: string | null = order.trackingCode;
    try {
      const t = await meFetch<MeTracking>('/api/v2/me/shipment/tracking', { body: { orders: [labelId] } });
      trackingCode = t[labelId!]?.tracking || trackingCode;
    } catch { /* tracking code comes later; the cron syncs it */ }
    if (trackingCode && trackingCode !== order.trackingCode) {
      await db.update(schema.orders).set({ trackingCode, trackingUrl: meTrackingUrl(trackingCode), updatedAt: new Date() }).where(eq(schema.orders.id, orderId));
      await addOrderEvent(orderId, 'tracking', `Código de rastreio: ${trackingCode}`, actor, { trackingCode });
    }
    return { labelUrl: printed.url, trackingCode };
  } catch (e) {
    const msg = e instanceof MelhorEnvioError || e instanceof Error ? e.message : String(e);
    await addOrderEvent(orderId, 'shipping', `Falha ao gerar etiqueta: ${msg}`, actor);
    if (/saldo|balance|insufficient/i.test(msg)) throw new Error('Saldo insuficiente na carteira do Melhor Envio. Adicione saldo e tente de novo.');
    throw new Error(msg.startsWith('Melhor Envio') || msg.startsWith('O frete') ? msg : `Melhor Envio: ${msg}`);
  }
}

/** Cron: pulls Melhor Envio tracking for orders with a label; marks shipped (posted) and delivered. */
export async function syncTracking(): Promise<{ checked: number; shipped: number; delivered: number }> {
  const out = { checked: 0, shipped: 0, delivered: 0 };
  if (!(await meToken())) return out;
  const since = new Date(Date.now() - 90 * 86400_000);
  const rows = await db.select({ id: schema.orders.id, status: schema.orders.status, labelId: schema.orders.shippingLabelId, trackingCode: schema.orders.trackingCode })
    .from(schema.orders)
    .where(and(inArray(schema.orders.status, ['paid', 'processing', 'shipped']), isNotNull(schema.orders.shippingLabelId), gte(schema.orders.createdAt, since)))
    .limit(200);
  for (let i = 0; i < rows.length; i += 50) {
    const chunk = rows.slice(i, i + 50);
    let data: MeTracking;
    try { data = await meFetch<MeTracking>('/api/v2/me/shipment/tracking', { body: { orders: chunk.map(r => r.labelId) } }); }
    catch (e) { console.error('[tracking]', e); continue; }
    for (const r of chunk) {
      const t = data[r.labelId!];
      if (!t) continue;
      out.checked++;
      const code = t.tracking || r.trackingCode;
      try {
        if (t.status === 'delivered') {
          if (r.status !== 'shipped' && code) await markOrderShipped(r.id, code, meTrackingUrl(code), 'melhorenvio');
          await markOrderDelivered(r.id, 'melhorenvio');
          out.delivered++;
        } else if (t.status === 'posted' && r.status !== 'shipped' && code) {
          await markOrderShipped(r.id, code, meTrackingUrl(code), 'melhorenvio');
          out.shipped++;
        } else if (code && code !== r.trackingCode) {
          await db.update(schema.orders).set({ trackingCode: code, trackingUrl: meTrackingUrl(code), updatedAt: new Date() }).where(eq(schema.orders.id, r.id));
          await addOrderEvent(r.id, 'tracking', `Código de rastreio: ${code}`, 'melhorenvio', { trackingCode: code });
        }
      } catch (e) { console.error('[tracking] pedido', r.id, e); }
    }
  }
  return out;
}
