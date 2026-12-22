// Labels, colors and formatting for the admin (client-safe: no server imports).

export type Tone = 'gray' | 'green' | 'yellow' | 'red' | 'blue' | 'teal' | 'purple' | 'orange';

export const ORDER_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: 'Aguardando pagamento', tone: 'yellow' },
  paid: { label: 'Pago', tone: 'green' },
  processing: { label: 'Em separação', tone: 'blue' },
  shipped: { label: 'Enviado', tone: 'teal' },
  delivered: { label: 'Entregue', tone: 'purple' },
  cancelled: { label: 'Cancelado', tone: 'gray' },
  refunded: { label: 'Reembolsado', tone: 'red' },
};

export const PAYMENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  // Same words as the badges in the order list (order-status.ts), so the filter matches what the owner sees.
  pending: { label: 'Aguardando pagamento', tone: 'yellow' },
  in_process: { label: 'Em análise', tone: 'orange' },
  approved: { label: 'Pago', tone: 'green' },
  rejected: { label: 'Pagamento recusado', tone: 'red' },
  cancelled: { label: 'Não pago', tone: 'gray' },
  refunded: { label: 'Reembolsado', tone: 'red' },
  expired: { label: 'Não pago (expirou)', tone: 'gray' },
};

export const PAYMENT_METHOD: Record<string, string> = { pix: 'Pix', credit_card: 'Cartão de crédito', boleto: 'Boleto' };

export const PRODUCT_STATUS: Record<string, { label: string; tone: Tone }> = {
  active: { label: 'Ativo', tone: 'green' },
  draft: { label: 'Rascunho', tone: 'gray' },
  archived: { label: 'Arquivado', tone: 'orange' },
};

export const REVIEW_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: 'Pendente', tone: 'yellow' },
  approved: { label: 'Aprovada', tone: 'green' },
  rejected: { label: 'Rejeitada', tone: 'red' },
};

export const COUPON_TYPE: Record<string, string> = { percent: 'Porcentagem', fixed: 'Valor fixo', free_shipping: 'Frete grátis' };

export const SORT_OPTIONS: { value: string; label: string }[] = [
  { value: 'created-descending', label: 'Mais novos' },
  { value: 'manual', label: 'Ordem manual' },
  { value: 'price-ascending', label: 'Menor preço' },
  { value: 'price-descending', label: 'Maior preço' },
  { value: 'alpha-ascending', label: 'A → Z' },
  { value: 'alpha-descending', label: 'Z → A' },
  { value: 'best-selling', label: 'Mais vendidos' },
];

const TZ = 'America/Sao_Paulo';

export function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function fmtDateTime(d: Date | string | null | undefined): string {
  if (!d) return '—';
  return new Date(d).toLocaleString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function fmtRelative(d: Date | string): string {
  const diff = (Date.now() - new Date(d).getTime()) / 1000;
  if (diff < 60) return 'agora';
  if (diff < 3600) return `há ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `há ${Math.floor(diff / 3600)} h`;
  if (diff < 86400 * 7) return `há ${Math.floor(diff / 86400)} d`;
  return fmtDate(d);
}

export const fmtInt = (n: number) => n.toLocaleString('pt-BR');
export const fmtPct = (n: number, digits = 1) => (Number.isFinite(n) ? n : 0).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits }) + '%';

/** "Blusa Cropped Ávila" -> "blusa-cropped-avila" */
export function slugify(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

/** cents -> "129,90" (for inputs) */
export const centsToInput = (c: number | null | undefined) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));

/** "129,90" | "129.90" | "1.299,90" -> cents (client-side version of parseBRL) */
export function inputToCents(s: string): number | null {
  const t = String(s).replace(/[^\d,.-]/g, '');
  if (!t) return null;
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}
