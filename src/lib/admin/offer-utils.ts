// Client- and server-safe helpers for the Ofertas area (status pill, plain-language text, real-price example).
import { brl } from '@/lib/money';
import { applyPromos } from '@/lib/offers/engine';
import { goalLabel, type Goal, type OfferSettings, type PromoKind } from '@/lib/offers/types';
import { fmtDay } from './coupon-utils';

export type PromotionInput = {
  id?: number; name: string; kind: PromoKind; qty: number; value: number; scope: 'all' | 'collections' | 'products';
  collectionIds: number[]; productIds: number[]; maxTimes: number | null; bannerUrl: string | null; bannerMobileUrl: string | null;
  /** YYYY-MM-DD, Brasília time */
  startsAt: string | null; endsAt: string | null; isActive: boolean;
};
export type OfferStatus = { key: 'on' | 'off' | 'soon' | 'over'; label: string; tone: 'green' | 'gray' | 'yellow' | 'red' };

export function promoStatus(p: Pick<PromotionInput, 'isActive' | 'startsAt' | 'endsAt'>, now: number): OfferStatus {
  if (!p.isActive) return { key: 'off', label: 'Desligada', tone: 'gray' };
  if (p.endsAt && new Date(p.endsAt + 'T23:59:59-03:00').getTime() < now) return { key: 'over', label: 'Terminou', tone: 'red' };
  if (p.startsAt && new Date(p.startsAt + 'T00:00:00-03:00').getTime() > now) return { key: 'soon', label: `Começa ${fmtDay(p.startsAt)}`, tone: 'yellow' };
  return { key: 'on', label: 'Ligada', tone: 'green' };
}

export function promoRule(p: Pick<PromotionInput, 'kind' | 'qty' | 'value'>): string {
  if (p.kind === 'bundle_price') return `Levando ${p.qty} peças, a cliente paga ${brl(p.value)} nas ${p.qty} juntas.`;
  if (p.kind === 'percent') return `Levando ${p.qty} peças ou mais, todas ficam com ${p.value}% de desconto.`;
  const free = p.qty - p.value;
  return `Levando ${p.qty} peças, paga ${p.value}. ${free === 1 ? 'A mais barata sai de graça.' : `As ${free} mais baratas saem de graça.`}`;
}

export type PriceExample = { prices: number[]; normal: number; pays: number; percent: number };
const example = (p: Pick<PromotionInput, 'kind' | 'qty' | 'value'>, prices: number[]): PriceExample => {
  const normal = prices.reduce((a, b) => a + b, 0);
  const [r] = applyPromos(prices.map((priceCents, i) => ({ productId: i, priceCents, quantity: 1 })), [{ ...p, id: 1, name: '', maxTimes: null, productIds: null, href: '' }]);
  return { prices, normal, pays: normal - r.discountCents, percent: normal ? Math.round((r.discountCents / normal) * 100) : 0 };
};

/** What the promotion does with the store's real prices: the cheapest set, a common one and the most expensive one. */
export function promoExamples(p: Pick<PromotionInput, 'kind' | 'qty' | 'value'>, prices: number[]): { cheap: PriceExample; middle: PriceExample; top: PriceExample } | null {
  const s = [...prices].sort((a, b) => a - b);
  if (!s.length || p.qty < 2) return null;
  while (s.length < p.qty) s.push(s[s.length - 1]);
  const mid = Math.max(0, Math.round((s.length - p.qty) / 2));
  return { cheap: example(p, s.slice(0, p.qty)), middle: example(p, s.slice(mid, mid + p.qty)), top: example(p, s.slice(-p.qty)) };
}

export function barSummary(bar: OfferSettings['bar']): string {
  if (!bar.goals.length) return 'Nenhum prêmio criado ainda.';
  const at = (g: Goal) => (bar.basis === 'pieces' ? `${g.at} ${g.at === 1 ? 'peça' : 'peças'}` : brl(g.at));
  return [...bar.goals].sort((a, b) => a.at - b.at).map(g => `${at(g)}: ${goalLabel(g)}`).join(' · ');
}
