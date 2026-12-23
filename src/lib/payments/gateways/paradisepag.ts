import 'server-only';
import { randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { loadIntegration } from '@/lib/integrations/config';
import { siteUrl } from '@/lib/checkout/site';
import { onlyDigits } from '@/lib/checkout/validation';
import { orderRef, readOrderRef } from '../order-ref';
import { paymentMessage } from '../messages';
import { fullThenRequired, gatewayFetch, pngToBase64, testFailure } from '../http';
import { PaymentError, type PaymentGateway, type PaymentRequest, type PaymentResult, type PaymentStatus, type RemotePayment } from '../types';
import { apiOverride } from '@/lib/env';

// ParadisePag, written from https://multi.paradisepags.com/documentation (read again 2026-12-23).
// Their examples now show another host (oferta-processamento.org.ua). Keep multi.paradisepags.com, their own domain: the key and the CPF go there.
// Only Pix (no card, no boleto). Auth: header X-API-Key. Amounts in centavos.
// Ids: the creation answers a number (238), the webhook and get_transaction may bring another code ("iupJA3D4U82"). The only
// thing that never changes is our own `reference`, so THAT is our payment id; the number is kept only for refunds.
// Webhooks carry no signature: they are only a hint; the transaction is always read again with our key.
// `tracking` (UTMs) is not sent: ParadisePag would report the sale to UTMify too, and the store already does it.

const cfg = () => loadIntegration('paradisepag');
async function base() {
  const c = await cfg();
  return { key: c.values.apiKey, url: apiOverride(process.env.PARADISEPAG_API_BASE, /^https:\/\/[^/]+/i.test(c.values.baseUrl || '') ? c.values.baseUrl : 'https://multi.paradisepags.com/api/v1') };
}
async function pp<T>(path: string, init: { method?: string; body?: unknown; timeoutMs?: number } = {}) {
  const b = await base();
  if (!b.key) throw new PaymentError('ParadisePag não configurada (Secret Key)');
  return gatewayFetch<T>(`ParadisePag ${path.split('?')[0]}`, b.url + path, { ...init, headers: { 'X-API-Key': b.key } });
}

export function mapParadiseStatus(s: string | undefined | null): { status: PaymentStatus; refundKind?: 'refunded' | 'charged_back' } {
  switch ((s ?? '').toLowerCase()) {
    case 'approved': case 'paid': return { status: 'approved' };
    case 'under_review': case 'processing': return { status: 'in_process' };
    // docs: failed = refused, cancelled OR expired. For a Pix all of them mean "make a new one"
    case 'failed': case 'refused': case 'cancelled': case 'canceled': case 'expired': return { status: 'cancelled' };
    case 'refunded': return { status: 'refunded', refundKind: 'refunded' };
    case 'chargeback': case 'chargedback': return { status: 'refunded', refundKind: 'charged_back' };
    default: return { status: 'pending' };
  }
}

/** "2026-12-17 10:30:00" (no timezone, Brasília assumed) or ISO. */
function parseDate(v: unknown): string | undefined {
  if (typeof v !== 'string' || !v) return undefined;
  const d = /[zZ]|[+-]\d\d:?\d\d$/.test(v) ? new Date(v) : new Date(`${v.replace(' ', 'T')}-03:00`);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

async function qrBase64(v: unknown): Promise<string | undefined> {
  if (typeof v !== 'string' || !v) return undefined;
  if (/^https?:\/\//.test(v)) return pngToBase64(v);
  return v.replace(/^data:image\/\w+;base64,/, '');
}

type PpTx = { transaction_id?: number | string; id?: number | string; status?: string; amount?: number | string; currency?: string; reference?: string; external_id?: string; qr_code?: string; qr_code_base64?: string; expires_at?: string; message?: string; error?: string };
const HALF_HOUR = 30 * 60_000;

async function createPix(req: PaymentRequest): Promise<PaymentResult> {
  const postback = siteUrl('/api/webhooks/paradisepag/');
  const a = req.payer.address;
  let reference = '';
  const full = {
    amount: req.amountCents, currency: 'BRL', payment_method: 'pix', description: req.description.slice(0, 120),
    postback_url: postback.startsWith('https://') ? postback : undefined,
    source: 'api_externa', // no product registered in their panel
    customer: { name: req.payer.name, email: req.payer.email, document: onlyDigits(req.payer.cpf), phone: onlyDigits(req.payer.phone) },
    address: { street: a.street, number: a.number, complement: a.complement || undefined, neighborhood: a.district, city: a.city, state: a.state, zipcode: onlyDigits(a.cep) },
  };
  const required = { amount: full.amount, description: full.description, source: full.source, customer: full.customer };
  const { r, note } = await fullThenRequired(only => {
    reference = `${orderRef(req.orderId)}-${randomBytes(4).toString('hex')}`; // one per attempt
    const body = { ...(only ? required : full), reference };
    const send = () => pp<PpTx & { data?: PpTx; transaction?: PpTx }>('/transaction', { body, timeoutMs: 12_000 });
    // the same reference never charges twice, so a slow or broken answer can be asked again
    return send().catch(e => { if (e instanceof PaymentError && (e.status ?? 0) < 500) throw e; return send(); });
  });
  const t = r.transaction ?? r.data ?? r;
  if (!t.qr_code) throw new PaymentError(`ParadisePag: resposta sem o código Pix${r.message || r.error ? ` (${r.message || r.error})` : ''}`);
  const expires = parseDate(t.expires_at);
  return {
    paymentId: reference, status: 'pending', statusDetail: 'pending', message: paymentMessage('pending'), note,
    data: {
      pixQrCode: t.qr_code, pixQrCodeBase64: await qrBase64(t.qr_code_base64), providerTx: { ref: reference, id: String(t.transaction_id ?? '') },
      pixExpiresAt: expires && Date.parse(expires) > Date.now() ? expires : new Date(Date.now() + HALF_HOUR).toISOString(),
    },
  };
}

/** By our reference (list_transactions) or, for anything else, by their id. */
async function find(id: string): Promise<PpTx> {
  if (!readOrderRef(id)) {
    const r = await pp<PpTx & { data?: PpTx; transaction?: PpTx }>(`/query?action=get_transaction&id=${encodeURIComponent(id)}`);
    return r.transaction ?? r.data ?? r;
  }
  const r = await pp<PpTx[] | { data?: PpTx[]; transactions?: PpTx[] }>(`/query?action=list_transactions&external_id=${encodeURIComponent(id)}`);
  const list = (Array.isArray(r) ? r : r?.data ?? r?.transactions ?? []).filter(t => (t.external_id ?? t.reference) === id);
  const t = list.find(x => mapParadiseStatus(x.status).status !== 'pending') ?? list[0];
  if (!t) throw new PaymentError('ParadisePag: transação não encontrada', undefined, 404);
  return t;
}

const unsupported = async (): Promise<PaymentResult> => { throw new PaymentError('ParadisePag: método não suportado pela API', 'Forma de pagamento indisponível.'); };

export const paradisePagGateway: PaymentGateway = {
  id: 'paradisepag',
  name: 'ParadisePag',
  configured: async () => (await cfg()).configured,
  capabilities: async () => ({ methods: ['pix'], maxInstallments: 1, cardTokenization: null }),
  createPix,
  createCard: unsupported,
  createBoleto: unsupported,
  async getPayment(id) {
    const t = await find(id);
    const m = mapParadiseStatus(t.status);
    const ref = t.external_id ?? t.reference ?? null;
    const order = readOrderRef(ref);
    return {
      id: order && ref ? ref : String(t.transaction_id ?? t.id ?? id), status: m.status, refundKind: m.refundKind, statusDetail: t.status ?? null,
      amountCents: Math.round(Number(t.amount ?? 0)), currency: (t.currency || 'BRL').toUpperCase(), orderRef: order, method: 'pix',
    } satisfies RemotePayment;
  },
  async refund(id) {
    // the refund only takes their number: kept with the order when the Pix was made, else asked by our reference
    const [o] = await db.select({ data: schema.orders.paymentData }).from(schema.orders).where(and(eq(schema.orders.paymentProvider, 'paradisepag'), eq(schema.orders.paymentId, id))).limit(1);
    const saved = o?.data.providerTx?.ref === id ? o.data.providerTx.id : '';
    const tx = saved || String((await find(id)).id ?? '');
    const r = await pp<{ success?: boolean; message?: string }>('/refund', { body: { transaction_id: /^\d+$/.test(tx) ? Number(tx) : tx } });
    if (r?.success === false) throw new PaymentError(`ParadisePag: ${r.message || 'reembolso recusado'}`);
  },
  async cancel() { /* no cancel endpoint documented; an unpaid Pix expires */ },
  verifyWebhook: async () => true, // no signature in the docs: safe because getPayment() re-fetches with our key
  parseWebhook({ body }) {
    type B = { transaction_id?: string | number; id?: string | number; external_id?: string; store_reference?: string; status?: string };
    const b = (body ?? {}) as B & { data?: B };
    const t = b.data ?? b;
    const ref = t.external_id ?? t.store_reference;
    // a reference that is not ours: a sale of another store in the same ParadisePag account
    const id = ref ? (readOrderRef(ref) ? ref : null) : t.transaction_id ?? t.id;
    return { eventId: '', paymentId: id != null ? String(id) : null, relevant: id != null, type: t.status || 'postback' };
  },
  async test() {
    try {
      const r = await pp<{ name?: string; company_name?: string; data?: { name?: string } }>('/seller');
      const name = r.name ?? r.company_name ?? r.data?.name;
      return { ok: true, message: `Chave aceita pela ParadisePag${name ? ` (${name})` : ''}.` };
    } catch (e) {
      return { ok: false, message: e instanceof PaymentError && (e.status === 401 || e.status === 403) ? 'A ParadisePag recusou a chave.' : testFailure('ParadisePag', e) };
    }
  },
};
