import 'server-only';
import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { loadIntegration } from '@/lib/integrations/config';
import { siteUrl } from '@/lib/checkout/site';
import { onlyDigits } from '@/lib/checkout/validation';
import { apiOverride } from '@/lib/env';
import { orderRef, readOrderRef } from '../order-ref';
import { paymentMessage } from '../messages';
import { gatewayFetch, testFailure } from '../http';
import { PaymentError, type PaymentGateway, type PaymentRequest, type PaymentResult, type PaymentStatus, type RemotePayment } from '../types';

// Beehive (Beehive Pay), written from https://docs.beehivehub.io (read 2026-12-29). EXPERIMENTAL until the first real Pix:
// the docs do not show the creation answer, so the Pix code is looked for in every place they mention.
// Only Pix. Auth: Basic base64(secretKey:x). Amounts in centavos. Their transaction id is the payment id.
// The webhook has no signature: it is only a hint, the transaction is always read again with our key.
// `traceable: true` lets the store send the tracking code later (PUT /transactions/{id}/delivery).

const cfg = () => loadIntegration('beehive');
const base = () => apiOverride(process.env.BEEHIVE_API_BASE, 'https://api.conta.paybeehive.com.br/v1');
async function bh<T>(path: string, init: { method?: string; body?: unknown; timeoutMs?: number } = {}) {
  const key = (await cfg()).values.apiKey;
  if (!key) throw new PaymentError('Beehive não configurada (Chave secreta)');
  return gatewayFetch<T>(`Beehive ${path.split('?')[0]}`, base() + path, { ...init, headers: { Authorization: `Basic ${Buffer.from(`${key}:x`).toString('base64')}` } });
}

export function mapBeehiveStatus(s: string | undefined | null): { status: PaymentStatus; refundKind?: 'refunded' | 'charged_back' } {
  switch ((s ?? '').toLowerCase()) {
    case 'paid': case 'in_protest': return { status: 'approved' };
    case 'processing': case 'authorized': return { status: 'in_process' };
    case 'refused': case 'canceled': case 'cancelled': case 'expired': return { status: 'cancelled' };
    case 'refunded': return { status: 'refunded', refundKind: 'refunded' };
    case 'chargedback': return { status: 'refunded', refundKind: 'charged_back' };
    default: return { status: 'pending' }; // waiting_payment, created
  }
}

type Tx = { id?: number | string; amount?: number; status?: string; externalRef?: string | null; qrCode?: string; qrcode?: string; message?: string; data?: Tx;
  pix?: string | { qrcode?: string; qrCode?: string } | null };

const pixCode = (t: Tx) => t.qrCode || t.qrcode || (typeof t.pix === 'string' ? t.pix : t.pix?.qrcode || t.pix?.qrCode) || '';

async function createPix(req: PaymentRequest): Promise<PaymentResult> {
  const postback = siteUrl('/api/webhooks/beehive/');
  const a = req.payer.address;
  const reference = `${orderRef(req.orderId)}-${randomBytes(4).toString('hex')}`; // one per attempt
  const body = {
    amount: req.amountCents, paymentMethod: 'pix', externalRef: reference, traceable: true, ip: req.payer.ip || '0.0.0.0',
    postbackUrl: postback.startsWith('https://') ? postback : undefined,
    pix: { expiresInSeconds: 30 * 60 },
    // one line with the whole order: the total already has discounts and shipping
    items: [{ title: req.description.slice(0, 120), unitPrice: req.amountCents, quantity: 1, tangible: true }],
    customer: {
      name: req.payer.name, email: req.payer.email, phone: onlyDigits(req.payer.phone) || undefined, document: { type: 'cpf', number: onlyDigits(req.payer.cpf) },
      address: { street: a.street, streetNumber: a.number, complement: a.complement || undefined, zipCode: onlyDigits(a.cep), neighborhood: a.district, city: a.city, state: a.state, country: 'BR' },
    },
    metadata: { provider: 'zalie', user_email: req.payer.email, order_id: String(req.orderNumber), checkout_url: siteUrl('/checkout/'), shop_url: siteUrl('/') },
  };
  // no automatic second try: they document no way to stop the same request charging twice
  const r = await bh<Tx>('/transactions', { body, timeoutMs: 12_000 });
  const t = r.data ?? r;
  const emv = pixCode(t);
  if (!emv || t.id == null) throw new PaymentError(`Beehive: resposta sem o código Pix (campos: ${Object.keys(t).join(', ').slice(0, 200)})`);
  return {
    paymentId: String(t.id), status: 'pending', statusDetail: 'pending', message: paymentMessage('pending'),
    data: {
      pixQrCode: emv, pixQrCodeBase64: (await QRCode.toBuffer(emv, { errorCorrectionLevel: 'M', margin: 2, width: 440 })).toString('base64'),
      pixExpiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    },
  };
}

const unsupported = async (): Promise<PaymentResult> => { throw new PaymentError('Beehive: método não suportado pela loja', 'Forma de pagamento indisponível.'); };
const one = (id: string) => `/transactions/${encodeURIComponent(id)}`;

export const beehiveGateway: PaymentGateway = {
  id: 'beehive',
  name: 'Beehive',
  configured: async () => (await cfg()).configured,
  capabilities: async () => ({ methods: ['pix'], maxInstallments: 1, cardTokenization: null }),
  createPix,
  createCard: unsupported,
  createBoleto: unsupported,
  async getPayment(id) {
    const r = await bh<Tx>(one(id));
    const t = r.data ?? r;
    const m = mapBeehiveStatus(t.status);
    return {
      id: String(t.id ?? id), status: m.status, refundKind: m.refundKind, statusDetail: t.status ?? null,
      amountCents: Math.round(Number(t.amount ?? 0)), currency: 'BRL', orderRef: readOrderRef(t.externalRef), method: 'pix',
    } satisfies RemotePayment;
  },
  async refund(id) { await bh(`${one(id)}/refund`, { method: 'POST', body: {} }); },
  async cancel() { /* no cancel endpoint documented; an unpaid Pix expires */ },
  async delivery(id, status, trackingCode) {
    await bh(`${one(id)}/delivery`, { method: 'PUT', body: { status, trackingCode: trackingCode || undefined }, timeoutMs: 12_000 });
  },
  verifyWebhook: async () => true, // safe because getPayment() re-fetches with our key
  parseWebhook({ body }) {
    const b = (body ?? {}) as { type?: string; data?: Tx };
    const id = b.type === 'transaction' && b.data?.id != null ? String(b.data.id) : null;
    return { eventId: '', paymentId: id, relevant: !!id, type: b.data?.status || b.type || 'postback' };
  },
  async test() {
    try {
      await bh('/company');
      return { ok: true, message: 'Chave aceita pela Beehive.' };
    } catch (e) {
      return { ok: false, message: e instanceof PaymentError && (e.status === 401 || e.status === 403) ? 'A Beehive recusou a chave.' : testFailure('Beehive', e) };
    }
  },
};
