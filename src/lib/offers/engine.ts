// Pure offer math (no DB). The same function prices the cart, the order and the examples in the admin.
import { brl } from '@/lib/money';
import { goalLabel, pieces, type BarState, type Goal, type OfferSettings, type PromoKind, type PromoState } from './types';

export type EnginePromo = {
  id: number; name: string; kind: PromoKind; qty: number; value: number; maxTimes: number | null;
  /** null = every product */
  productIds: Set<number> | null;
  /** every piece of a set must be of the same product */
  sameProduct?: boolean;
  /** 0 = made for chosen products, 1 = collections, 2 = whole store. The most specific one goes first */
  rank?: number;
};
export type EngineLine = { productId: number; priceCents: number; quantity: number };

/** Discount of one full set (prices sorted from high to low). Never negative. */
export function setDiscount(p: Pick<EnginePromo, 'kind' | 'qty' | 'value'>, prices: number[]): number {
  const sum = prices.reduce((a, b) => a + b, 0);
  if (p.kind === 'bundle_price') return Math.max(0, sum - p.value);
  if (p.kind === 'percent') return Math.round((sum * p.value) / 100);
  return prices.slice(p.value).reduce((a, b) => a + b, 0); // the cheapest pieces of the set are free
}

/**
 * Applies the promotions. Each piece counts for one promotion only; bigger sets go first ("leve 3" before "leve 2") and,
 * between equal sizes, the one made for that product goes before the one of the whole store.
 * Sets are made from the most expensive pieces, which is the best result for the customer.
 */
export function applyPromos(lines: EngineLine[], promos: EnginePromo[]): PromoState[] {
  type Unit = { productId: number; price: number };
  let pool: Unit[] = lines.flatMap(l => Array.from({ length: l.quantity }, () => ({ productId: l.productId, price: l.priceCents }))).sort((a, b) => b.price - a.price);
  const out: PromoState[] = [];
  for (const p of [...promos].sort((a, b) => b.qty - a.qty || (a.rank ?? 2) - (b.rank ?? 2) || a.id - b.id)) {
    const mine = pool.filter(u => !p.productIds || p.productIds.has(u.productId));
    // one group with everything, or one per product
    const groups = p.sameProduct ? [...new Set(mine.map(u => u.productId))].map(id => mine.filter(u => u.productId === id)) : [mine];
    let times = 0, discountCents = 0, need = p.qty;
    const used = new Set<Unit>();
    for (const g of groups) {
      const left = () => (p.maxTimes ?? Infinity) - times;
      let taken = 0;
      if (p.kind === 'percent') {
        // "leve 3 ou mais": every eligible piece gets the discount once there are enough
        if (g.length >= p.qty && left() > 0) {
          const take = p.maxTimes ? g.slice(0, left() * p.qty) : g;
          times += p.maxTimes ? Math.floor(take.length / p.qty) : 1;
          discountCents += setDiscount(p, take.map(u => u.price)); take.forEach(u => used.add(u)); taken = take.length;
        }
      } else {
        while (left() > 0 && g.length - taken >= p.qty) {
          const set = g.slice(taken, taken + p.qty);
          const d = setDiscount(p, set.map(u => u.price));
          if (d <= 0) break; // the set would cost more than the pieces: leave them at the normal price
          times++; discountCents += d; set.forEach(u => used.add(u)); taken += p.qty;
        }
      }
      const rest = g.length - taken;
      need = Math.min(need, p.kind === 'percent' ? Math.max(0, p.qty - g.length) : rest >= p.qty ? 0 : p.qty - rest);
    }
    if (used.size) pool = pool.filter(u => !used.has(u));
    if (p.maxTimes != null && times >= p.maxTimes) need = 0;
    out.push({ id: p.id, name: p.name, qty: p.qty, have: mine.length, times, need, discountCents });
  }
  return out;
}

const missingFor = (basis: OfferSettings['bar']['basis'], left: number, g: Goal) =>
  `${left === (basis === 'pieces' ? 1 : 100) ? 'Falta' : 'Faltam'} ${basis === 'pieces' ? pieces(left) : brl(left)} para ganhar ${goalLabel(g)}`;

/** The bar when a coupon or a promotion is the discount in use: points to the first prize that beats it, or explains why none does. */
export function barAgainst(state: BarState, bar: OfferSettings['bar'], cartCents: number, winner: { name: string; cents: number }): BarState {
  const next = [...bar.goals].sort((a, b) => a.at - b.at)
    .find(g => g.at > state.current && (g.reward === 'free_shipping' || (g.reward === 'percent' ? Math.round((cartCents * g.value) / 100) : g.value) > winner.cents));
  return { ...state, done: false, message: next ? missingFor(bar.basis, next.at - state.current, next) : `${winner.name}: você economiza ${brl(winner.cents)}` };
}

export function barState(bar: OfferSettings['bar'], current: number): { state: BarState | null; reached: Goal[] } {
  const goals = [...bar.goals].filter(g => g.at > 0).sort((a, b) => a.at - b.at);
  if (!bar.enabled || !goals.length) return { state: null, reached: [] };
  const reached = goals.filter(g => current >= g.at);
  const next = goals.find(g => current < g.at) ?? null;
  const last = goals[goals.length - 1];
  const left = next ? next.at - current : 0;
  const top = reached[reached.length - 1];
  return {
    reached,
    state: {
      basis: bar.basis, current, progress: Math.min(100, Math.round((current / last.at) * 100)), done: !next,
      goals: goals.map(g => ({ at: g.at, label: goalLabel(g), reached: current >= g.at, icon: g.reward === 'free_shipping' ? 'truck' as const : 'percent' as const })),
      message: next ? missingFor(bar.basis, left, next) : `Parabéns! Você ganhou ${goalLabel(top)}`,
    },
  };
}

export function goalDiscount(reached: Goal[], baseCents: number): { cents: number; goal: Goal | null } {
  let best = { cents: 0, goal: null as Goal | null };
  for (const g of reached) {
    const cents = g.reward === 'percent' ? Math.round((baseCents * g.value) / 100) : g.reward === 'fixed' ? Math.min(baseCents, g.value) : 0;
    if (cents > best.cents) best = { cents, goal: g };
  }
  return best;
}
