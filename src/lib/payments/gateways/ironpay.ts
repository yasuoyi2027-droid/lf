import 'server-only';
import { loadIntegration } from '@/lib/integrations/config';
import { siteUrl } from '@/lib/checkout/site';
import { onlyDigits } from '@/lib/checkout/validation';
import { paymentMessage } from '../messages';
import { gatewayFetch, pngToBase64, testFailure } from '../http';
import { PaymentError, type PaymentGateway, type PaymentRequest, type PaymentResult, type PaymentStatus, type RemotePayment } from '../types';
import { apiOverride } from '@/lib/env';

// IronPay public API v1, written from https://docs.ironpayapp.com.br. EXPERIMENTAL: never run against the real API.
// Auth: ?api_token=. Amounts in centavos. Pix and boleto ("billet") only: IronPay's card API takes the raw card number,
// which must never touch our server, so card is not offered. The transaction "hash" is our payment id; the API has no
// field for our order id, so orders are found by payment id. Postbacks carry no signature: always re-fetched.

const cfg = () => loadIntegration('ironpay');
const apiBase = () => apiOverride(process.env.IRONPAY_API_BASE, 'https://api.ironpayapp.com.br/api/public/v1');

async function ip<T>(path: string, init: { method?: string; body?: unknown } = {}) {
  const token = (await cfg()).values.apiToken;
  if (!token) throw new PaymentError('IronPay não configurada (API Token)');
  const sep = path.includes('?') ? '&' : '?';
  return gatewayFetch<T>(`IronPay ${path.split('?')[0]}`, `${apiBase()}${path}${sep}api_token=${encodeURIComponent(token)}`, init);
}

export function mapIronStatus(s: string | undefined | null): { status: PaymentStatus; refundKind?: 'refunded' | 'charged_back' } {
  switch ((s ?? '').toLowerCase()) {
    case 'paid': case 'approved': return { status: 'approved' };
    case 'authorized': case 'processing': case 'in_analysis': return { status: 'in_process' };
    case 'refused': case 'failed': return { status: 'rejected' };
    case 'canceled': case 'cancelled': case 'expired': return { status: 'cancelled' };
    case 'refunded': return { status: 'refunded', refundKind: 'refunded' };
    case 'chargeback': case 'chargedback': return { status: 'refunded', refundKind: 'charged_back' };
    default: return { status: 'pending' }; // pending, waiting_payment…
  }
}

type IronTx = {
  hash?: string; transaction_hash?: string; status?: string; payment_status?: string; amount?: number | string; payment_method?: string;
  pix?: { pix_url?: string; pix_qr_code?: string; expiration_date?: string };
  billet?: { boleto_url?: string; boleto_barcode?: string; boleto_expiration_date?: string };
};

const isEmv = (v?: string) => !!v && v.startsWith('000201');
async function imageBase64(v?: string): Promise<string | undefined> {
  if (!v || isEmv(v)) return undefined;
  if (/^https?:\/\//.test(v)) return /\.(png|jpe?g)(\?|$)/i.test(v) || /qr/i.test(v) ? pngToBase64(v) : undefined;
  if (v.startsWith('data:image')) return v.replace(/^data:image\/\w+;base64,/, '');
  return /^iVBOR/.test(v) ? v : undefined;
}

async function create(req: PaymentRequest, method: 'pix' | 'billet'): Promise<PaymentResult> {
  const c = (await cfg()).values;
  if (!c.offerHash || !c.productHash) throw new PaymentError('IronPay: faltam os hashes de oferta/produto');
  const a = req.payer.address;
  const postback = siteUrl('/api/webhooks/ironpay/');
  const u = req.utm ?? {};
  const r = await ip<IronTx & { data?: IronTx }>('/transactions', {
    body: {
      amount: req.amountCents, offer_hash: c.offerHash, payment_method: method, installments: 1,
      customer: {
        name: req.payer.name, email: req.payer.email, phone_number: onlyDigits(req.payer.phone), document: onlyDigits(req.payer.cpf),
        street_name: a.street, number: a.number, complement: a.complement || '', neighborhood: a.district, city: a.city, state: a.state, zip_code: onlyDigits(a.cep),
      },
      // a single line with the whole order (IronPay validates the cart against the amount)
      cart: [{ product_hash: c.productHash, title: req.description.slice(0, 100), cover: null, price: req.amountCents, quantity: 1, operation_type: 1, tangible: true }],
      expire_in_days: 3,
      postback_url: postback.startsWith('https://') ? postback : undefined,
      tracking: { src: u.src ?? '', utm_source: u.source ?? '', utm_medium: u.medium ?? '', utm_campaign: u.campaign ?? '', utm_term: u.term ?? '', utm_content: u.content ?? '' },
    },
  });
  const t = r.data ?? r;
  const hash = t.hash ?? t.transaction_hash;
  if (!hash) throw new PaymentError('IronPay: resposta sem hash da transação');
  const m = mapIronStatus(t.payment_status ?? t.status);
  if (method === 'pix') {
    const emv = [t.pix?.pix_qr_code, t.pix?.pix_url].find(isEmv) ?? t.pix?.pix_qr_code;
    return {
      paymentId: hash, status: m.status === 'approved' ? 'approved' : 'pending', statusDetail: t.payment_status ?? t.status ?? 'waiting_payment', message: paymentMessage('pending'),
      data: { pixQrCode: emv, pixQrCodeBase64: (await imageBase64(t.pix?.pix_url)) ?? (await imageBase64(t.pix?.pix_qr_code)), pixExpiresAt: new Date(Date.now() + 30 * 60_000).toISOString() },
    };
  }
  const due = t.billet?.boleto_expiration_date;
  return {
    paymentId: hash, status: 'pending', statusDetail: t.payment_status ?? t.status ?? 'waiting_payment', message: paymentMessage('pending'),
    data: { boletoUrl: t.billet?.boleto_url, boletoBarcode: t.billet?.boleto_barcode, boletoExpiresAt: due ? new Date(`${due.slice(0, 10)}T23:59:59-03:00`).toISOString() : new Date(Date.now() + 3 * 86400_000).toISOString() },
  };
}

export const ironPayGateway: PaymentGateway = {
  id: 'ironpay',
  name: 'IronPay',
  experimental: true,
  configured: async () => (await cfg()).configured,
  capabilities: async () => ({ methods: ['pix', 'boleto'], maxInstallments: 1, cardTokenization: null }),
  createPix: req => create(req, 'pix'),
  createBoleto: req => create(req, 'billet'),
  async createCard() { throw new PaymentError('IronPay: cartão desativado (exige dados do cartão no servidor)', 'Forma de pagamento indisponível.'); },
  async getPayment(id) {
    const r = await ip<IronTx & { data?: IronTx }>(`/transactions/${encodeURIComponent(id)}`);
    const t = r.data ?? r;
    const m = mapIronStatus(t.payment_status ?? t.status);
    const pm = (t.payment_method ?? '').toLowerCase();
    return {
      id: t.hash ?? t.transaction_hash ?? id, status: m.status, refundKind: m.refundKind, statusDetail: t.payment_status ?? t.status ?? null,
      amountCents: Math.round(Number(t.amount ?? 0)), currency: 'BRL', orderRef: null,
      method: pm === 'pix' ? 'pix' : pm === 'billet' || pm === 'boleto' ? 'boleto' : undefined,
    } satisfies RemotePayment;
  },
  async refund(id) { await ip(`/transactions/${encodeURIComponent(id)}/refund`, { method: 'POST', body: {} }); },
  async cancel() { /* no cancel endpoint documented */ },
  verifyWebhook: async () => true, // no signature in the docs: safe because getPayment() re-fetches with our token
  parseWebhook({ body }) {
    const b = (body ?? {}) as IronTx & { data?: IronTx; transaction?: IronTx };
    const t = b.transaction ?? b.data ?? b;
    const id = t.hash ?? t.transaction_hash ?? b.hash ?? b.transaction_hash;
    const status = t.payment_status ?? t.status ?? '';
    return { eventId: '', paymentId: id ?? null, relevant: !!id, type: status || 'postback' };
  },
  async test() {
    try {
      await ip('/balance');
      const c = (await cfg()).values;
      return { ok: true, message: `Token aceito pela IronPay.${!c.offerHash || !c.productHash ? ' Atenção: faltam os hashes de oferta/produto.' : ''}` };
    } catch (e) {
      return { ok: false, message: e instanceof PaymentError && (e.status === 401 || e.status === 403) ? 'A IronPay recusou o token.' : testFailure('IronPay', e) };
    }
  },
};
