import 'server-only';
import { randomBytes } from 'node:crypto';
import { fakeQrPngBase64 } from '../fake-qr';
import { paymentMessage } from '../messages';
import { PaymentError, type PaymentGateway, type PaymentRequest, type PaymentResult } from '../types';
import { isProduction, onVercel } from '@/lib/env';

// LOCAL TESTING ONLY. Never used in production unless ALLOW_SIMULATED_PAYMENTS=true, and only as the last fallback
// (no real gateway configured for the method). Pix/boleto: fake data + "Simular pagamento aprovado" button on the
// order page. Card: the browser sends token "sim_<last4>"; last4 0000 -> rejected, anything else -> approved.
export function simulatedAllowed(): boolean {
  // Never on Vercel (production OR preview), whatever the env vars say. A local `next start` may opt in for tests.
  if (onVercel()) return false;
  return !isProduction() || process.env.ALLOW_SIMULATED_PAYMENTS === 'true';
}

async function create(req: PaymentRequest): Promise<PaymentResult> {
  if (!simulatedAllowed()) throw new PaymentError('simulated payments disabled in production');
  const paymentId = `sim_${randomBytes(8).toString('hex')}`;
  if (req.method === 'pix') {
    const qr = `00020126580014BR.GOV.BCB.PIX0136SIMULADO-${req.orderNumber}-${paymentId}5204000053039865405${(req.amountCents / 100).toFixed(2)}5802BR5909LOJA TESTE6009SAO PAULO62070503***6304ABCD`;
    return {
      paymentId, status: 'pending', statusDetail: 'pending_waiting_transfer', message: paymentMessage('pending'),
      data: { pixQrCode: qr, pixQrCodeBase64: fakeQrPngBase64(qr), pixExpiresAt: new Date(Date.now() + 30 * 60_000).toISOString() },
    };
  }
  if (req.method === 'boleto') {
    const barcode = `23793.38128 60000.000003 ${String(req.orderNumber).padStart(5, '0')}.000000 1 ${String(req.amountCents).padStart(14, '0')}`;
    return {
      paymentId, status: 'pending', statusDetail: 'pending_waiting_payment', message: paymentMessage('pending'),
      data: { boletoUrl: `https://example.com/boleto-simulado/${paymentId}`, boletoBarcode: barcode, boletoExpiresAt: new Date(Date.now() + 3 * 86400_000).toISOString() },
    };
  }
  const last4 = /^sim_(\d{4})$/.exec(req.card?.token ?? '')?.[1];
  if (!last4) return { paymentId: null, status: 'rejected', statusDetail: 'cc_rejected_bad_filled_other', message: paymentMessage('rejected', 'cc_rejected_bad_filled_other'), data: { statusDetail: 'cc_rejected_bad_filled_other' } };
  const rejected = last4 === '0000';
  const detail = rejected ? 'cc_rejected_insufficient_amount' : 'accredited';
  return {
    paymentId, status: rejected ? 'rejected' : 'approved', statusDetail: detail, message: paymentMessage(rejected ? 'rejected' : 'approved', detail),
    data: { installments: req.card?.installments ?? 1, cardBrand: req.card?.paymentMethodId || 'visa', cardLast4: last4, statusDetail: detail },
  };
}

export const simulatedGateway: PaymentGateway = {
  id: 'simulated',
  name: 'Simulado (teste)',
  experimental: false,
  configured: async () => simulatedAllowed(),
  capabilities: async () => ({ methods: ['pix', 'credit_card', 'boleto'], maxInstallments: 12, cardTokenization: { kind: 'simulated' } }),
  createPix: create,
  createCard: create,
  createBoleto: create,
  async getPayment() { throw new PaymentError('simulated payments have no remote API', undefined, 404); },
  async refund() { /* nothing to do */ },
  async cancel() { /* nothing to do */ },
  verifyWebhook: async () => false,
  parseWebhook: () => ({ eventId: '', paymentId: null, relevant: false, type: 'none' }),
  test: async () => ({ ok: simulatedAllowed(), message: simulatedAllowed() ? 'Pagamentos simulados ativos (somente testes).' : 'Desativado em produção.' }),
};
