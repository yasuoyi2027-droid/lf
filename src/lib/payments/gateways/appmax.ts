import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { isTrue, loadIntegration } from '@/lib/integrations/config';
import { onlyDigits } from '@/lib/checkout/validation';
import { paymentMessage } from '../messages';
import { brtIso, testFailure } from '../http';
import { PaymentError, type PaymentGateway, type PaymentRequest, type PaymentResult, type PaymentStatus, type RemotePayment } from '../types';
import { apiOverride } from '@/lib/env';

// Appmax API v1 (OAuth2 client_credentials), written from https://docs.appmax.com.br. EXPERIMENTAL: never run against the
// real API. Flow: POST /v1/customers -> POST /v1/orders -> POST /v1/payments/{pix|boleto|credit-card}. Amounts in centavos.
// Card data is tokenized in the browser by https://scripts.appmax.com.br/appmax.min.js (AppmaxScripts.init + onTokenize).
// Our payment id is the Appmax ORDER id (GET /v1/orders/{id} is the status endpoint).

const cfg = () => loadIntegration('appmax');
const hosts = (sandbox: boolean) => sandbox
  ? { auth: 'https://auth.sandboxappmax.com.br', api: 'https://api.sandboxappmax.com.br', script: 'https://scripts.sandboxappmax.com.br/appmax.min.js' }
  : { auth: 'https://auth.appmax.com.br', api: 'https://api.appmax.com.br', script: 'https://scripts.appmax.com.br/appmax.min.js' };

async function env() {
  const c = await cfg();
  const sandbox = isTrue(c.values.sandbox);
  const v = c.values;
  return {
    clientId: v.clientId, clientSecret: v.clientSecret, externalId: v.externalId, webhookSecret: v.webhookSecret, sandbox, script: hosts(sandbox).script,
    api: apiOverride(process.env.APPMAX_API_BASE, hosts(sandbox).api), auth: apiOverride(process.env.APPMAX_AUTH_BASE, hosts(sandbox).auth),
  };
}

const tokens = new Map<string, { token: string; exp: number }>();
async function accessToken(): Promise<string> {
  const e = await env();
  if (!e.clientId || !e.clientSecret) throw new PaymentError('Appmax não configurada (Client ID / Client Secret)');
  const key = `${e.auth}|${e.clientId}`;
  const hit = tokens.get(key);
  if (hit && hit.exp > Date.now() + 60_000) return hit.token;
  const res = await fetch(`${e.auth}/oauth2/token`, {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(15_000),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: e.clientId, client_secret: e.clientSecret }),
  });
  const j = (await res.json().catch(() => null)) as { access_token?: string; expires_in?: number } | null;
  if (!res.ok || !j?.access_token) throw new PaymentError(`Appmax OAuth: HTTP ${res.status}`, undefined, res.status);
  tokens.set(key, { token: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 });
  return j.access_token;
}

type AxError = { errors?: { message?: string; reason?: string; outcome?: string } | Record<string, unknown>; message?: string };
class AppmaxHttpError extends PaymentError {
  constructor(message: string, status: number, public body: AxError | null) { super(message, undefined, status); }
}

async function ax<T>(path: string, init: { method?: string; body?: unknown; idempotencyKey?: string } = {}): Promise<T> {
  const e = await env();
  const res = await fetch(e.api + path, {
    method: init.method ?? (init.body !== undefined ? 'POST' : 'GET'), cache: 'no-store', signal: AbortSignal.timeout(25_000),
    headers: {
      Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json', Accept: 'application/json',
      ...(init.idempotencyKey ? { 'Idempotency-Key': init.idempotencyKey } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const text = await res.text();
  let json: unknown = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  if (!res.ok) {
    const b = json as AxError | null;
    const err = b?.errors as { message?: string } | undefined;
    throw new AppmaxHttpError(`Appmax ${path}: ${err?.message || b?.message || `HTTP ${res.status}`}`, res.status, b);
  }
  return json as T;
}

/** Appmax order status -> ours. pendente_integracao* / integrado happen after the payment was approved. */
export function mapAppmaxStatus(s: string | undefined | null): { status: PaymentStatus; refundKind?: 'refunded' | 'charged_back' } {
  const v = (s ?? '').toLowerCase();
  if (v === 'aprovado' || v === 'integrado' || v.startsWith('pendente_integracao')) return { status: 'approved' };
  if (v === 'autorizado' || v === 'em_analise' || v === 'analise') return { status: 'in_process' };
  if (v === 'estornado') return { status: 'refunded', refundKind: 'refunded' };
  if (v === 'chargeback_perdido') return { status: 'refunded', refundKind: 'charged_back' };
  if (v.startsWith('chargeback')) return { status: 'approved' }; // dispute still open (statusDetail carries it)
  if (v === 'recusado_por_risco' || v === 'recusado') return { status: 'rejected' };
  if (v === 'cancelado') return { status: 'cancelled' };
  return { status: 'pending' };
}

const brtPlain = (d: Date) => brtIso(d).slice(0, 19).replace('T', ' ');

async function createOrder(req: PaymentRequest): Promise<{ customerId: number; orderId: number }> {
  const a = req.payer.address;
  const phone = onlyDigits(req.payer.phone).slice(-11);
  const c = await ax<{ data: { customer: { id: number } } }>('/v1/customers', {
    body: {
      first_name: req.payer.firstName, last_name: req.payer.lastName, email: req.payer.email, phone, ip: req.payer.ip || '127.0.0.1',
      document_number: onlyDigits(req.payer.cpf) || undefined,
      address: { postcode: onlyDigits(a.cep), street: a.street, number: a.number, complement: a.complement || '', district: a.district, city: a.city, state: a.state },
    },
  });
  const itemsSum = req.items.reduce((s, i) => s + i.unitPriceCents * i.quantity, 0);
  const diff = req.amountCents - itemsSum; // shipping (>0) or discounts (<0), so the Appmax total equals ours exactly
  const o = await ax<{ data: { order: { id: number } } }>('/v1/orders', {
    idempotencyKey: req.idempotencyKey,
    body: {
      customer_id: c.data.customer.id,
      products: req.items.map(i => ({ sku: i.id, name: i.title.slice(0, 100), quantity: i.quantity, unit_value: i.unitPriceCents, type: 'physical' })),
      shipping_value: diff > 0 ? diff : 0,
      discount_value: diff < 0 ? -diff : 0,
    },
  });
  return { customerId: c.data.customer.id, orderId: o.data.order.id };
}

async function createPix(req: PaymentRequest): Promise<PaymentResult> {
  const { orderId } = await createOrder(req);
  const exp = new Date(Date.now() + 30 * 60_000);
  const r = await ax<{ data: { payment?: { pix_qrcode?: string; pix_emv?: string; pix_expiration_date?: string } } }>('/v1/payments/pix', {
    body: { order_id: orderId, payment_data: { pix: { document_number: onlyDigits(req.payer.cpf), expiration_date: brtPlain(exp) } } },
  });
  const p = r.data.payment ?? {};
  const expiresAt = p.pix_expiration_date ? new Date(`${p.pix_expiration_date.replace(' ', 'T')}-03:00`) : exp;
  return {
    paymentId: String(orderId), status: 'pending', statusDetail: 'pendente', message: paymentMessage('pending'),
    data: { pixQrCode: p.pix_emv, pixQrCodeBase64: p.pix_qrcode?.replace(/^data:image\/\w+;base64,/, ''), pixExpiresAt: (Number.isNaN(expiresAt.getTime()) ? exp : expiresAt).toISOString() },
  };
}

async function createBoleto(req: PaymentRequest): Promise<PaymentResult> {
  const { orderId } = await createOrder(req);
  const r = await ax<{ data: { boleto?: { pdf_url?: string; digitable_line?: string; due_date?: string } } }>('/v1/payments/boleto', {
    body: { order_id: orderId, payment_data: { boleto: { document_number: onlyDigits(req.payer.cpf) } } },
  });
  const b = r.data.boleto ?? {};
  return {
    paymentId: String(orderId), status: 'pending', statusDetail: 'pendente', message: paymentMessage('pending'),
    data: { boletoUrl: b.pdf_url, boletoBarcode: b.digitable_line, boletoExpiresAt: b.due_date ? new Date(`${b.due_date.slice(0, 10)}T23:59:59-03:00`).toISOString() : new Date(Date.now() + 3 * 86400_000).toISOString() },
  };
}

async function createCard(req: PaymentRequest): Promise<PaymentResult> {
  if (!req.card?.token) throw new PaymentError('card token missing', 'Dados do cartão incompletos.');
  const { orderId, customerId } = await createOrder(req);
  try {
    const r = await ax<{ data?: { order?: { status?: string }; outcome?: string; payment?: { card?: { brand?: string; number?: string } } } }>('/v1/payments/credit-card', {
      body: {
        order_id: orderId, customer_id: customerId,
        payment_data: { credit_card: { token: req.card.token, holder_name: req.card.holderName || req.payer.name, holder_document_number: onlyDigits(req.payer.cpf), installments: req.card.installments, soft_descriptor: undefined } },
      },
    });
    const raw = r.data?.order?.status || 'em_analise'; // no status in the answer: never assume it was paid, the webhook tells
    const { status } = mapAppmaxStatus(raw);
    const last4 = r.data?.payment?.card?.number?.replace(/\D/g, '').slice(-4) || undefined;
    return {
      paymentId: String(orderId), status, statusDetail: raw, message: status === 'approved' ? paymentMessage('approved') : status === 'in_process' ? paymentMessage('in_process') : paymentMessage(status),
      data: { installments: req.card.installments, cardBrand: r.data?.payment?.card?.brand || req.card.paymentMethodId || undefined, cardLast4: last4, statusDetail: raw },
    };
  } catch (e) {
    if (e instanceof AppmaxHttpError && e.status && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 403) {
      const err = (e.body?.errors ?? {}) as { message?: string; reason?: string };
      const detail = err.reason || 'recusado';
      return {
        paymentId: String(orderId), status: 'rejected', statusDetail: detail,
        message: err.message ? `Pagamento recusado: ${err.message}` : paymentMessage('rejected', 'cc_rejected_other_reason'),
        data: { installments: req.card.installments, statusDetail: detail },
      };
    }
    throw e;
  }
}

type AxOrder = { data?: { order?: { id?: number; status?: string; total?: number; total_paid?: number; total_value?: number }; payment?: { method?: string; installments?: number; card?: { brand?: string; number?: string } } } };

export const appmaxGateway: PaymentGateway = {
  id: 'appmax',
  name: 'Appmax',
  experimental: true,
  configured: async () => (await cfg()).configured,
  async capabilities() {
    const e = await env();
    return {
      methods: e.externalId ? ['pix', 'credit_card', 'boleto'] : ['pix', 'boleto'],
      maxInstallments: 12,
      cardTokenization: e.externalId ? { kind: 'appmax', script: e.script, externalId: e.externalId } : null,
    };
  },
  createPix, createCard, createBoleto,
  async getPayment(id) {
    const r = await ax<AxOrder>(`/v1/orders/${encodeURIComponent(id)}`);
    const o = r.data?.order ?? {};
    const pay = r.data?.payment ?? {};
    const m = mapAppmaxStatus(o.status);
    const method = (pay.method ?? '').toLowerCase();
    return {
      id: String(o.id ?? id), status: m.status, refundKind: m.refundKind, statusDetail: o.status ?? null,
      amountCents: Math.round(Number(o.total_paid || o.total || o.total_value || 0)), currency: 'BRL', orderRef: null,
      method: method.includes('pix') ? 'pix' : method.includes('boleto') || method.includes('billet') ? 'boleto' : method.includes('card') || method.includes('credit') ? 'credit_card' : undefined,
      card: pay.card ? { brand: pay.card.brand, last4: pay.card.number?.replace(/\D/g, '').slice(-4), installments: pay.installments } : undefined,
    } satisfies RemotePayment;
  },
  async refund(id) { await ax('/v1/orders/refund-request', { body: { order_id: Number(id) || id, type: 'total' } }); },
  async cancel() { /* the v1 docs have no cancel endpoint; an unpaid Pix/boleto simply expires */ },
  async verifyWebhook({ headers, rawBody }) {
    const secret = (await cfg()).values.webhookSecret;
    if (!secret) return true; // unsigned: safe because the order is always re-fetched from the API with our credentials
    const got = (headers.get('signature') || headers.get('x-signature') || '').replace(/^sha256=/, '').trim().toLowerCase();
    const want = createHmac('sha256', secret).update(rawBody).digest('hex');
    return got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
  },
  parseWebhook({ body }) {
    const b = (body ?? {}) as { event?: string; data?: { id?: number | string; order_id?: number | string; status?: string } };
    const id = b.data?.order_id ?? b.data?.id;
    const event = String(b.event ?? 'unknown');
    return { eventId: '', paymentId: id != null ? String(id) : null, relevant: id != null && /order|payment|pix|boleto|charge|refund/i.test(event), type: event };
  },
  async test() {
    try {
      await accessToken();
      const e = await env();
      const warn = [!e.externalId && 'sem External ID (cartão desativado)', !e.webhookSecret && 'sem segredo do webhook'].filter(Boolean);
      return { ok: true, message: `Credenciais aceitas pela Appmax${e.sandbox ? ' (sandbox)' : ''}.${warn.length ? ` Atenção: ${warn.join('; ')}.` : ''}` };
    } catch (e) {
      return { ok: false, message: e instanceof PaymentError && (e.status === 400 || e.status === 401) ? 'A Appmax recusou o Client ID / Client Secret.' : testFailure('Appmax', e) };
    }
  },
};
