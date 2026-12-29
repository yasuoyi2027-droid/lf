import 'server-only';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { INTEGRATION_FIELDS } from '@/lib/integrations/catalog';
import { loadIntegration } from '@/lib/integrations/config';
import { siteUrl } from '@/lib/checkout/site';
import type { PaymentMethod } from '@/lib/checkout/validation';
import { mercadoPagoGateway } from './gateways/mercadopago';
import { appmaxGateway } from './gateways/appmax';
import { paradisePagGateway } from './gateways/paradisepag';
import { atomicfyPagGateway } from './gateways/atomicfypag';
import { beehiveGateway } from './gateways/beehive';
import { ironPayGateway } from './gateways/ironpay';
import { simulatedAllowed, simulatedGateway } from './gateways/simulated';
import type { CardTokenization, GatewayId, PaymentGateway } from './types';

export * from './types';
export { paymentMessage, paymentStatusLabel } from './messages';
export { simulatedAllowed };

export const GATEWAYS: Record<GatewayId, PaymentGateway> = {
  mercadopago: mercadoPagoGateway,
  appmax: appmaxGateway,
  paradisepag: paradisePagGateway,
  atomicfypag: atomicfyPagGateway,
  ironpay: ironPayGateway,
  beehive: beehiveGateway,
  simulated: simulatedGateway,
};
/** Fallback order when the routing has no (usable) gateway for a method. Simulated only in dev. */
const FALLBACK_ORDER: GatewayId[] = ['mercadopago', 'appmax', 'ironpay', 'paradisepag', 'atomicfypag', 'beehive'];
const METHODS: PaymentMethod[] = ['pix', 'credit_card', 'boleto'];

export const isGatewayId = (id: string): id is GatewayId => Object.prototype.hasOwnProperty.call(GATEWAYS, id);

/** Gateway by id (for an existing order: refunds, webhooks, retries). Throws for unknown ids and for simulated in production. */
export function getGateway(id: string): PaymentGateway {
  if (!isGatewayId(id)) throw new Error(`Gateway de pagamento desconhecido: ${id}`);
  if (id === 'simulated' && !simulatedAllowed()) throw new Error('Pagamento simulado desativado em produção');
  return GATEWAYS[id];
}

export const ROUTING_KEY = 'admin.payments.routing';
/** Per-method routing saved by the admin, e.g. { pix: 'mercadopago', credit_card: 'appmax', boleto: 'ironpay' }. */
export async function getRouting(): Promise<Partial<Record<PaymentMethod, string>>> {
  try {
    const [row] = await db.select({ value: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, ROUTING_KEY)).limit(1);
    const v = row?.value;
    return v && typeof v === 'object' ? (v as Partial<Record<PaymentMethod, string>>) : {};
  } catch { return {}; }
}

async function usable(g: PaymentGateway, method: PaymentMethod): Promise<boolean> {
  if (g.id === 'simulated') return false; // never through routing
  try { return (await g.configured()) && (await g.capabilities()).methods.includes(method); } catch { return false; }
}

/**
 * Gateway for a NEW payment: the routed one if it has credentials and supports the method, else the first configured
 * gateway that does, else simulated (dev only), else null. A gateway without credentials is never selected.
 */
export async function resolveGateway(method: PaymentMethod, routing?: Partial<Record<PaymentMethod, string>>): Promise<PaymentGateway | null> {
  const r = routing ?? (await getRouting());
  const wanted = r[method];
  if (wanted && isGatewayId(wanted) && (await usable(GATEWAYS[wanted], method))) return GATEWAYS[wanted];
  for (const id of FALLBACK_ORDER) if (id !== wanted && (await usable(GATEWAYS[id], method))) return GATEWAYS[id];
  return simulatedAllowed() ? simulatedGateway : null;
}

/** The other gateways that can take this method now, in order: used when the chosen one fails to make a Pix. */
export async function otherGateways(method: PaymentMethod, except: string): Promise<PaymentGateway[]> {
  const ids = FALLBACK_ORDER.filter(id => id !== except);
  const ok = await Promise.all(ids.map(id => usable(GATEWAYS[id], method)));
  return ids.filter((_, i) => ok[i]).map(id => GATEWAYS[id]);
}

/** What the checkout/order page needs (no secrets: only public keys / external ids). */
export type PaymentSetup = {
  /** methods some gateway can take now (the page still intersects with the store settings) */
  methods: PaymentMethod[];
  gateways: Partial<Record<PaymentMethod, GatewayId>>;
  /** how the browser tokenizes the card, for the gateway routed to credit_card */
  card: CardTokenization | null;
  cardMaxInstallments: number;
};
export async function paymentSetup(): Promise<PaymentSetup> {
  const routing = await getRouting();
  const out: PaymentSetup = { methods: [], gateways: {}, card: null, cardMaxInstallments: 1 };
  for (const m of METHODS) {
    const g = await resolveGateway(m, routing);
    if (!g) continue;
    if (m === 'credit_card') {
      const caps = await g.capabilities();
      if (!caps.cardTokenization) continue;
      out.card = caps.cardTokenization;
      out.cardMaxInstallments = caps.maxInstallments;
    }
    out.methods.push(m);
    out.gateways[m] = g.id;
  }
  return out;
}

export type GatewayInfo = {
  id: GatewayId; name: string; configured: boolean; methods: PaymentMethod[]; maxInstallments: number;
  /** settings that are missing for some method (e.g. MP public key for cards) */
  notes: string[];
  envVars: string[]; fields: { key: string; label: string; secret: boolean; required: boolean; help: string }[];
  webhookUrl: string | null; docsUrl: string | null;
  routedMethods: PaymentMethod[];
};
/** For the admin: every real gateway, whether it has credentials, what it can take and where its webhook points. */
export async function listGateways(): Promise<GatewayInfo[]> {
  const routing = await getRouting();
  const active: Partial<Record<PaymentMethod, GatewayId>> = {};
  for (const m of METHODS) { const g = await resolveGateway(m, routing); if (g) active[m] = g.id; }
  const ids: GatewayId[] = ['mercadopago', 'appmax', 'paradisepag', 'atomicfypag', 'ironpay', 'beehive'];
  return Promise.all(ids.map(async id => {
    const g = GATEWAYS[id];
    const def = INTEGRATION_FIELDS[id as keyof typeof INTEGRATION_FIELDS];
    const [configured, caps, loaded] = await Promise.all([g.configured(), g.capabilities(), loadIntegration(id as keyof typeof INTEGRATION_FIELDS)]);
    const notes: string[] = [];
    if (id === 'mercadopago' && !loaded.values.publicKey) notes.push('Sem Public Key: cartão desativado.');
    if (id === 'mercadopago' && !loaded.values.webhookSecret) notes.push('Sem assinatura secreta do webhook: pagamentos não serão confirmados automaticamente.');
    if (id === 'appmax' && !loaded.values.externalId) notes.push('Sem External ID: cartão desativado.');
    if (loaded.disabled) notes.push('Desativado no painel.');
    return {
      id, name: g.name, configured, methods: caps.methods, maxInstallments: caps.maxInstallments, notes,
      envVars: def.fields.map(f => f.env).filter((e): e is string => !!e),
      fields: def.fields.map(f => ({ key: f.key, label: f.label, secret: f.secret, required: f.required, help: f.help })),
      webhookUrl: def.webhookPath ? siteUrl(def.webhookPath) : null, docsUrl: def.docsUrl,
      routedMethods: METHODS.filter(m => active[m] === id),
    };
  }));
}
