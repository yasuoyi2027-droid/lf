// Shopify-like split of an order's state into "payment" and "delivery" pills (client-safe).
import type { Tone } from './format';

export type Pill = { label: string; tone: Tone };

export function paymentOf(paymentStatus: string, status?: string): Pill {
  if (status === 'refunded' || paymentStatus === 'refunded') return { label: 'Reembolsado', tone: 'purple' };
  switch (paymentStatus) {
    case 'approved': return { label: 'Pago', tone: 'green' };
    case 'pending': return { label: 'Aguardando pagamento', tone: 'yellow' };
    case 'in_process': return { label: 'Em análise', tone: 'orange' };
    case 'rejected': return { label: 'Pagamento recusado', tone: 'red' };
    case 'expired': return { label: 'Não pago (expirou)', tone: 'gray' };
    case 'cancelled': return { label: 'Não pago', tone: 'gray' };
    default: return { label: paymentStatus, tone: 'gray' };
  }
}

export function fulfillmentOf(status: string): Pill | null {
  switch (status) {
    case 'pending': return { label: 'Não enviado', tone: 'gray' };
    case 'paid': return { label: 'A enviar', tone: 'orange' };
    case 'processing': return { label: 'Em separação', tone: 'blue' };
    case 'shipped': return { label: 'Enviado', tone: 'teal' };
    case 'delivered': return { label: 'Entregue', tone: 'green' };
    case 'cancelled': case 'refunded': return { label: 'Cancelado', tone: 'gray' };
    default: return null;
  }
}

export const CARRIERS: { value: string; label: string; url: (code: string) => string }[] = [
  { value: 'correios', label: 'Correios', url: c => `https://rastreamento.correios.com.br/app/index.php?objeto=${encodeURIComponent(c)}` },
  { value: 'jadlog', label: 'Jadlog', url: c => `https://www.jadlog.com.br/jadlog/tracking?cte=${encodeURIComponent(c)}` },
  { value: 'loggi', label: 'Loggi', url: c => `https://www.loggi.com/rastreador/${encodeURIComponent(c)}` },
  { value: 'jt', label: 'J&T Express', url: c => `https://www.jtexpress.com.br/trajectoryQuery?waybillNo=${encodeURIComponent(c)}` },
  { value: 'total', label: 'Total Express', url: c => `https://tracking.totalexpress.com.br/poupup_track.php?reid=0&pedido=${encodeURIComponent(c)}` },
  { value: 'melhorenvio', label: 'Melhor Envio', url: c => `https://www.melhorrastreio.com.br/rastreio/${encodeURIComponent(c)}` },
  { value: 'outra', label: 'Outra transportadora', url: () => '' },
];
/** Guess the carrier from the code (Correios codes look like AA123456789BR). */
export const guessCarrier = (code: string) => (/^[A-Z]{2}\d{9}[A-Z]{2}$/i.test(code.trim()) ? 'correios' : '');
