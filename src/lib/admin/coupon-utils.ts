// Client- and server-safe helpers for discount coupons (status pill + plain-language summary).
import { brl } from '@/lib/money';

export type CouponLike = { type: 'percent' | 'fixed' | 'free_shipping' | string; value: number; minSubtotalCents: number; maxUses: number | null; startsAt: string | null; endsAt: string | null; isActive: boolean };
export type CouponStatus = { key: 'ativo' | 'agendado' | 'expirado' | 'desligado' | 'esgotado'; label: string; tone: 'green' | 'gray' | 'yellow' | 'red' };

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export function fmtDay(s: string | null, withYear?: boolean): string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
  const [y, m, d] = s.split('-').map(Number);
  const showYear = withYear ?? y !== new Date().getFullYear();
  return `${d} ${MONTHS[m - 1]}${showYear ? ` ${y}` : ''}`;
}

export function couponStatus(r: CouponLike & { usedCount: number }, now: number): CouponStatus {
  if (!r.isActive) return { key: 'desligado', label: 'Desligado', tone: 'gray' };
  if (r.endsAt && new Date(r.endsAt + 'T23:59:59-03:00').getTime() < now) return { key: 'expirado', label: 'Expirado', tone: 'red' };
  if (r.startsAt && new Date(r.startsAt + 'T00:00:00-03:00').getTime() > now) return { key: 'agendado', label: 'Agendado', tone: 'yellow' };
  if (r.maxUses != null && r.usedCount >= r.maxUses) return { key: 'esgotado', label: 'Esgotado', tone: 'red' };
  return { key: 'ativo', label: 'Ativo', tone: 'green' };
}

export function couponHeadline(c: Pick<CouponLike, 'type' | 'value'>): string {
  return c.type === 'percent' ? `${c.value || 0}% de desconto` : c.type === 'fixed' ? `${brl(c.value || 0)} de desconto` : 'Frete grátis';
}

/** ["10% de desconto em todo o pedido", "Para compras a partir de R$ 100,00", ...] */
export function couponSummary(c: CouponLike): string[] {
  const out: string[] = [];
  out.push(c.type === 'free_shipping' ? 'Frete grátis no pedido' : `${couponHeadline(c)} em todo o pedido`);
  out.push(c.minSubtotalCents > 0 ? `Para compras a partir de ${brl(c.minSubtotalCents)}` : 'Vale para qualquer valor de compra');
  out.push(c.maxUses ? `Pode ser usado ${c.maxUses} ${c.maxUses === 1 ? 'vez' : 'vezes'} no total` : 'Sem limite de usos');
  if (c.startsAt && c.endsAt) out.push(`Vale de ${fmtDay(c.startsAt)} até ${fmtDay(c.endsAt)}`);
  else if (c.startsAt) out.push(`Começa em ${fmtDay(c.startsAt)}, sem data para acabar`);
  else if (c.endsAt) out.push(`Válido até ${fmtDay(c.endsAt)}`);
  else out.push('Vale desde já, sem data para acabar');
  return out;
}
