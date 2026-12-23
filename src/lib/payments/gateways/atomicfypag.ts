import 'server-only';
import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { and, eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { loadIntegration } from '@/lib/integrations/config';
import { siteUrl } from '@/lib/checkout/site';
import { onlyDigits } from '@/lib/checkout/validation';
import { apiOverride } from '@/lib/env';
import { orderRef, readOrderRef } from '../order-ref';
import { paymentMessage } from '../messages';
import { fullThenRequired, gatewayFetch, testFailure } from '../http';
import { PaymentError, type PaymentGateway, type PaymentRequest, type PaymentResult, type PaymentStatus, type RemotePayment } from '../types';

// AtomicfyPag, written from https://atomicfypag.com/api/v1/docs/ai.md (read 2026-12-23). EXPERIMENTAL until the first real Pix.
// Only Pix. Auth: header x-api-key. Amounts in centavos.
// The docs give app.atomicfypay.com as the address, but that one is switched off (402); atomicfypag.com answers the same API.
// Our own `externalRef` is the payment id (they accept it in the lookup); their number is kept only for refunds.
// The webhook is only a hint: the transaction is always read again with our key, so its signature is not needed.
// UTMs are not sent: they would report the sale to UTMify too, and the store already does it.

const cfg = () => loadIntegration('atomicfypag');
const base = () => apiOverride(process.env.ATOMICFYPAG_API_BASE, 'https://atomicfypag.com/api/v1');
async function af<T>(path: string, init: { method?: string; body?: unknown; timeoutMs?: number; headers?: Record<string, string> } = {}) {
  const key = (await cfg()).values.apiKey;
  if (!key) throw new PaymentError('AtomicfyPag não configurada (Secret Key)');
  return gatewayFetch<T>(`AtomicfyPag ${path.split('?')[0]}`, base() + path, { ...init, headers: { ...init.headers, 'x-api-key': key } });
}

export function mapAtomicStatus(s: string | undefined | null): { status: PaymentStatus; refundKind?: 'refunded' | 'charged_back' } {
  switch ((s ?? '').toLowerCase()) {
    case 'paid': case 'completed': case 'approved': return { status: 'approved' };
    case 'processing': return { status: 'in_process' };
    // for a Pix all of them mean "make a new one"
    case 'refused': case 'failed': case 'cancelled': case 'canceled': case 'expired': return { status: 'cancelled' };
    case 'refunded': return { status: 'refunded', refundKind: 'refunded' };
    case 'chargeback': case 'chargedback': return { status: 'refunded', refundKind: 'charged_back' };
    default: return { status: 'pending' }; // waiting_payment
  }
}

type Tx = { id?: number | string; amount?: number; currency?: string; paymentMethod?: string; status?: string; externalRef?: string | null; pix?: { qrcode?: string } | null };
type Envelope = { objectId?: string; data?: Tx; message?: string };

async function createPix(req: PaymentRequest): Promise<PaymentResult> {
  const postback = siteUrl('/api/webhooks/atomicfypag/');
  const a = req.payer.address;
  let reference = '';
  const title = req.description.slice(0, 120);
  const customer = { name: req.payer.name, email: req.payer.email, phone: onlyDigits(req.payer.phone) || undefined, document: { type: 'cpf', number: onlyDigits(req.payer.cpf) } };
  const full = () => ({
    postbackUrl: postback.startsWith('https://') ? postback : undefined,
    // one line with the whole order: the total already has discounts and shipping
    items: [{ title, quantity: 1, tangible: true, unitPrice: req.amountCents, externalRef: reference }],
    customer: {
      ...customer,
      address: { street: a.street, streetNumber: a.number, complement: a.complement || undefined, zipCode: onlyDigits(a.cep), neighborhood: a.district, city: a.city, state: a.state, country: 'BR' },
    },
  });
  const { r, note } = await fullThenRequired(only => {
    reference = `${orderRef(req.orderId)}-${randomBytes(4).toString('hex')}`; // one per attempt
    const body = { amount: req.amountCents, paymentMethod: 'pix', externalRef: reference, ...(only ? { customer } : full()) };
    const send = () => af<Envelope>('/transactions', { body, timeoutMs: 12_000, headers: { 'x-idempotency-key': reference } });
    // the same key never charges twice, so a slow or broken answer can be asked again
    return send().catch(e => { if (e instanceof PaymentError && (e.status ?? 0) < 500) throw e; return send(); });
  });
  const emv = r?.data?.pix?.qrcode;
  if (!emv) throw new PaymentError(`AtomicfyPag: resposta sem o código Pix${r?.message ? ` (${r.message})` : ''}`);
  return {
    paymentId: reference, status: 'pending', statusDetail: 'pending', message: paymentMessage('pending'), note,
    data: {
      // they send only the text code: the picture is drawn here
      pixQrCode: emv, pixQrCodeBase64: (await QRCode.toBuffer(emv, { errorCorrectionLevel: 'M', margin: 2, width: 440 })).toString('base64'),
      providerTx: { ref: reference, id: String(r.data?.id ?? r.objectId ?? '') },
      // theirs is only a day ("2026-11-08"); the store keeps the piece for half an hour
      pixExpiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    },
  };
}

async function find(id: string): Promise<Tx> {
  const t = (await af<Envelope>(`/transactions/${encodeURIComponent(id)}`))?.data;
  if (!t || (readOrderRef(id) && t.externalRef !== id)) throw new PaymentError('AtomicfyPag: transação não encontrada', undefined, 404);
  return t;
}

const unsupported = async (): Promise<PaymentResult> => { throw new PaymentError('AtomicfyPag: método não suportado pela API', 'Forma de pagamento indisponível.'); };

export const atomicfyPagGateway: PaymentGateway = {
  id: 'atomicfypag',
  name: 'AtomicfyPag',
  configured: async () => (await cfg()).configured,
  capabilities: async () => ({ methods: ['pix'], maxInstallments: 1, cardTokenization: null }),
  createPix,
  createCard: unsupported,
  createBoleto: unsupported,
  async getPayment(id) {
    const t = await find(id);
    const m = mapAtomicStatus(t.status);
    const order = readOrderRef(t.externalRef);
    return {
      id: order && t.externalRef ? t.externalRef : String(t.id ?? id), status: m.status, refundKind: m.refundKind, statusDetail: t.status ?? null,
      amountCents: Math.round(Number(t.amount ?? 0)), currency: (t.currency || 'BRL').toUpperCase(), orderRef: order, method: 'pix',
    } satisfies RemotePayment;
  },
  async refund(id, idempotencyKey) {
    // the refund takes their number: kept with the order when the Pix was made, else asked by our reference
    const [o] = await db.select({ data: schema.orders.paymentData }).from(schema.orders).where(and(eq(schema.orders.paymentProvider, 'atomicfypag'), eq(schema.orders.paymentId, id))).limit(1);
    const saved = o?.data.providerTx?.ref === id ? o.data.providerTx.id : '';
    const tx = saved || String((await find(id)).id ?? id);
    const r = await af<{ success?: boolean; message?: string }>(`/transactions/${encodeURIComponent(tx)}/refund`, { method: 'POST', body: {}, headers: { 'x-idempotency-key': idempotencyKey } });
    if (r?.success === false) throw new PaymentError(`AtomicfyPag: ${r.message || 'reembolso recusado'}`);
  },
  async cancel() { /* no cancel endpoint documented; an unpaid Pix expires */ },
  verifyWebhook: async () => true, // safe because getPayment() re-fetches with our key
  parseWebhook({ body }) {
    const b = (body ?? {}) as { type?: string; event?: string; data?: Tx };
    const ref = b.data?.externalRef;
    // no reference of ours: a withdrawal, or a sale of another store in the same AtomicfyPag account
    const id = readOrderRef(ref) && ref ? ref : null;
    return { eventId: '', paymentId: id, relevant: !!id, type: b.event || b.data?.status || 'postback' };
  },
  async test() {
    try {
      await af('/balance/available');
      return { ok: true, message: 'Chave aceita pela AtomicfyPag.' };
    } catch (e) {
      return { ok: false, message: e instanceof PaymentError && (e.status === 401 || e.status === 403) ? 'A AtomicfyPag recusou a chave.' : testFailure('AtomicfyPag', e) };
    }
  },
};
