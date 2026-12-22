import 'server-only';
import { siteUrl } from '@/lib/checkout/site';
import { onlyDigits } from '@/lib/checkout/validation';
import { paymentMessage } from '../messages';
import { brtIso, gatewayFetch, testFailure } from '../http';
import { orderRef, readOrderRef } from '../order-ref';
import { verifyMpSignature } from '../signature';
import { loadIntegration } from '@/lib/integrations/config';
import { PaymentError, type PaymentGateway, type PaymentRequest, type PaymentResult, type PaymentStatus, type RemotePayment } from '../types';
import { apiOverride } from '@/lib/env';

// Mercado Pago Checkout Transparente, REST Payments API. Card data is tokenized in the browser by MercadoPago.js v2 (CardForm).
// Docs: https://www.mercadopago.com.br/developers/pt/reference
const apiBase = () => apiOverride(process.env.MP_API_BASE, 'https://api.mercadopago.com');

export type MpPayment = {
  id: number; status: string; status_detail: string | null; external_reference: string | null;
  transaction_amount: number; currency_id: string; payment_method_id: string; payment_type_id: string; installments: number;
  date_of_expiration?: string | null;
  card?: { last_four_digits?: string | null };
  point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string; ticket_url?: string } };
  transaction_details?: { external_resource_url?: string | null; digitable_line?: string | null };
  barcode?: { content?: string | null };
};

const cfg = () => loadIntegration('mercadopago');

async function mp<T>(path: string, init: { method?: string; body?: unknown; idempotencyKey?: string; headers?: Record<string, string> } = {}) {
  const token = (await cfg()).values.accessToken;
  if (!token) throw new PaymentError('Mercado Pago não configurado (Access Token)');
  return gatewayFetch<T>(`Mercado Pago ${path}`, apiBase() + path, {
    method: init.method, body: init.body,
    headers: { Authorization: `Bearer ${token}`, ...(init.idempotencyKey ? { 'X-Idempotency-Key': init.idempotencyKey } : {}), ...init.headers },
  });
}

export function mapMpStatus(s: string): PaymentStatus {
  switch (s) {
    case 'approved': return 'approved';
    case 'authorized': case 'in_process': case 'in_mediation': return 'in_process';
    case 'rejected': return 'rejected';
    case 'cancelled': return 'cancelled';
    case 'refunded': case 'charged_back': return 'refunded';
    default: return 'pending';
  }
}

async function create(req: PaymentRequest): Promise<PaymentResult> {
  const notify = siteUrl('/api/webhooks/mercadopago/');
  const phone = onlyDigits(req.payer.phone);
  const a = req.payer.address;
  const body: Record<string, unknown> = {
    transaction_amount: Math.round(req.amountCents) / 100,
    description: req.description.slice(0, 250),
    external_reference: orderRef(req.orderId),
    statement_descriptor: ((await cfg()).values.statementDescriptor || '').slice(0, 13) || undefined,
    // MP only accepts public https URLs; ?source_news=webhooks -> only signed Webhooks (no legacy IPN)
    notification_url: notify.startsWith('https://') ? `${notify}?source_news=webhooks` : undefined,
    payer: {
      email: req.payer.email, first_name: req.payer.firstName, last_name: req.payer.lastName,
      identification: { type: 'CPF', number: onlyDigits(req.payer.cpf) },
      ...(req.method === 'boleto' ? { address: { zip_code: onlyDigits(a.cep), street_name: a.street, street_number: a.number, neighborhood: a.district, city: a.city, federal_unit: a.state } } : {}),
    },
    additional_info: {
      items: req.items.map(i => ({ id: i.id, title: i.title.slice(0, 250), quantity: i.quantity, unit_price: i.unitPriceCents / 100 })),
      payer: { first_name: req.payer.firstName, last_name: req.payer.lastName, ...(phone.length >= 10 ? { phone: { area_code: phone.slice(0, 2), number: phone.slice(2) } } : {}) },
      shipments: { receiver_address: { zip_code: onlyDigits(a.cep), street_name: a.street, street_number: a.number, city_name: a.city, state_name: a.state } },
    },
  };
  const headers: Record<string, string> = {};
  if (req.method === 'pix') {
    body.payment_method_id = 'pix';
    body.date_of_expiration = brtIso(new Date(Date.now() + 30 * 60_000));
  } else if (req.method === 'boleto') {
    body.payment_method_id = 'bolbradesco';
    body.date_of_expiration = brtIso(new Date(Date.now() + 3 * 86400_000));
  } else {
    if (!req.card) throw new PaymentError('card data missing', 'Dados do cartão incompletos.');
    body.token = req.card.token;
    body.installments = req.card.installments;
    body.payment_method_id = req.card.paymentMethodId;
    if (req.card.issuerId) body.issuer_id = Number(req.card.issuerId) || req.card.issuerId;
    if (req.card.deviceId) headers['X-meli-session-id'] = req.card.deviceId;
  }
  const p = await mp<MpPayment>('/v1/payments', { body, idempotencyKey: req.idempotencyKey, headers });
  const td = p.point_of_interaction?.transaction_data;
  return {
    paymentId: String(p.id), status: mapMpStatus(p.status), statusDetail: p.status_detail, message: paymentMessage(p.status, p.status_detail),
    data: req.method === 'pix'
      ? { pixQrCode: td?.qr_code, pixQrCodeBase64: td?.qr_code_base64, pixExpiresAt: p.date_of_expiration ?? (body.date_of_expiration as string) }
      : req.method === 'boleto'
        ? { boletoUrl: p.transaction_details?.external_resource_url ?? undefined, boletoBarcode: p.transaction_details?.digitable_line ?? p.barcode?.content ?? undefined, boletoExpiresAt: p.date_of_expiration ?? (body.date_of_expiration as string) }
        : { installments: p.installments, cardBrand: p.payment_method_id, cardLast4: p.card?.last_four_digits ?? undefined },
  };
}

export const mercadoPagoGateway: PaymentGateway = {
  id: 'mercadopago',
  name: 'Mercado Pago',
  experimental: false,
  configured: async () => (await cfg()).configured,
  async capabilities() {
    const pk = (await cfg()).values.publicKey;
    return {
      methods: pk ? ['pix', 'credit_card', 'boleto'] : ['pix', 'boleto'],
      maxInstallments: 12,
      cardTokenization: pk ? { kind: 'mercadopago', script: 'https://sdk.mercadopago.com/js/v2', publicKey: pk } : null,
    };
  },
  createPix: create,
  createCard: create,
  createBoleto: create,
  async getPayment(id) {
    const p = await mp<MpPayment>(`/v1/payments/${encodeURIComponent(id)}`);
    return {
      id: String(p.id), status: mapMpStatus(p.status), refundKind: p.status === 'charged_back' ? 'charged_back' : p.status === 'refunded' ? 'refunded' : undefined,
      statusDetail: p.status_detail, amountCents: Math.round(Number(p.transaction_amount) * 100), currency: p.currency_id || 'BRL', orderRef: readOrderRef(p.external_reference),
      method: p.payment_method_id === 'pix' ? 'pix' : p.payment_type_id === 'ticket' ? 'boleto' : p.payment_type_id === 'credit_card' ? 'credit_card' : undefined,
      card: p.payment_type_id === 'credit_card' ? { last4: p.card?.last_four_digits ?? undefined, brand: p.payment_method_id, installments: p.installments } : undefined,
    } satisfies RemotePayment;
  },
  async refund(id, idempotencyKey) { await mp(`/v1/payments/${encodeURIComponent(id)}/refunds`, { body: {}, idempotencyKey }); },
  async cancel(id) { await mp(`/v1/payments/${encodeURIComponent(id)}`, { method: 'PUT', body: { status: 'cancelled' } }); },
  async verifyWebhook({ url, headers, body }) {
    const b = body as { data?: { id?: string | number } } | null;
    const dataId = url.searchParams.get('data.id') ?? (b?.data?.id != null ? String(b.data.id) : null);
    const secret = (await cfg()).values.webhookSecret;
    if (!secret) console.error('[webhook:mercadopago] assinatura secreta não configurada: rejeitando');
    // replay window: generous (72 h) so Mercado Pago's own retries of an old notification are never refused;
    // the payment is re-read from the MP API anyway, so a replay can only repeat a true status.
    return !!dataId && verifyMpSignature({ xSignature: headers.get('x-signature'), xRequestId: headers.get('x-request-id'), dataId, secret, maxAgeSeconds: 72 * 3600 });
  },
  parseWebhook({ url, headers, body }) {
    const b = body as { type?: string; data?: { id?: string | number } } | null;
    const dataId = url.searchParams.get('data.id') ?? (b?.data?.id != null ? String(b.data.id) : null);
    const type = url.searchParams.get('type') ?? b?.type ?? 'unknown';
    return { eventId: headers.get('x-request-id') || `${dataId}:${headers.get('x-signature')}`, paymentId: dataId, relevant: type === 'payment', type };
  },
  async test() {
    try {
      const me = await mp<{ id: number; nickname?: string; site_id?: string }>('/users/me');
      const c = await cfg();
      const warn = [!c.values.publicKey && 'sem Public Key (cartão desativado)', !c.values.webhookSecret && 'sem assinatura do webhook (pagamentos não serão confirmados)'].filter(Boolean);
      return { ok: true, message: `Conectado à conta ${me.nickname ?? me.id}${warn.length ? ` · Atenção: ${warn.join('; ')}` : ''}` };
    } catch (e) { return { ok: false, message: testFailure('Mercado Pago', e) }; }
  },
};
