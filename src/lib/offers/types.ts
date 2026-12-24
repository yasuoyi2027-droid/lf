// Offers: types, defaults and labels shared by the server, the store and the admin (no server-only imports here).
import { brl } from '@/lib/money';

export type PromoKind = 'bundle_price' | 'percent' | 'pay_less';
/** `bundle`: "leve 3 por R$ 59,90", `at` pieces for `value` cents (only when the bar counts pieces) */
export type GoalReward = 'percent' | 'fixed' | 'free_shipping' | 'bundle';
/** `at`: cents or pieces, depending on the bar's basis. `value`: percent or cents. */
export type Goal = { at: number; reward: GoalReward; value: number };
export type Bump = { id: string; enabled: boolean; productId: number; /** special price at the checkout */ priceCents: number; title: string; text: string;
  /** `other` (default): only when the piece is not in the cart. `same`: only when it already is, to take one more */
  when?: 'other' | 'same' };

/** 1-click offer of the thank-you page: the customer taps the button and the Pix is created */
export type UpsellItem = { id: string; enabled: boolean; productId: number; priceCents: number };
export type UpsellSettings = { enabled: boolean; /** counted from the moment she first sees it */ minutes: number; title: string; text: string; buttonLabel: string; declineLabel?: string; items: UpsellItem[] };

/** What goes with a promotion besides its price rule: how the set is made and where she sees it. Kept by promotion id. */
export type KitConfig = {
  /** the pieces of a set must be of the same product (any size or color) */
  sameProduct: boolean;
  /** box of the product page; empty = the promotion's name and a ready-made text */
  title: string; text: string;
  /** products she can add in the box, in this order; empty = the store chooses */
  productIds: number[];
  /** on the page of these products the box only offers their own versions (print, color, size), nothing else */
  ownOnly: number[];
  /** label on the product cards / progress card in the cart and at the checkout */
  onCards: boolean; inCart: boolean;
};
export const KIT_DEFAULTS: KitConfig = { sameProduct: false, title: '', text: '', productIds: [], ownOnly: [], onCards: false, inCart: false };

export type OfferSettings = {
  kits: Record<string, KitConfig>;
  /** false: only the biggest discount of the cart counts (offers x bar x coupon) */
  stack: boolean;
  couponInCart: boolean;
  confetti: boolean;
  bar: { enabled: boolean; basis: 'amount' | 'pieces'; goals: Goal[] };
  /** `ownOnly`: with one of these pieces in the cart, the suggestions are the other versions of it, nothing else */
  recs: { enabled: boolean; title: string; mode: 'auto' | 'manual'; productIds: number[]; ownOnly?: number[] };
  bumps: Bump[];
  upsell: UpsellSettings;
  thanks: { enabled: boolean; percent: number; hours: number; title: string; text: string; mode: 'auto' | 'manual'; productIds: number[] };
  /** coupon for who made a Pix and did not pay. `when`: from the next-day reminder on, or only in the last one */
  recovery: { enabled: boolean; percent: number; when: 'day' | 'last' };
};

export const OFFERS_DEFAULTS: OfferSettings = {
  kits: {},
  stack: false,
  couponInCart: true,
  confetti: true,
  bar: { enabled: false, basis: 'pieces', goals: [] },
  recs: { enabled: true, title: 'Aproveite e leve também', mode: 'auto', productIds: [] },
  bumps: [],
  upsell: { enabled: false, minutes: 15, title: 'Espera! Oferta só para você', text: 'Leve mais uma peça por um preço especial. Ela vai junto com o seu pedido, sem pagar outro frete.', buttonLabel: 'EU QUERO', declineLabel: 'NÃO QUERO', items: [] },
  thanks: { enabled: false, percent: 10, hours: 48, title: 'Um presente para você', text: 'Use este cupom na sua próxima compra. Ele é só seu e vale por pouco tempo.', mode: 'auto', productIds: [] },
  recovery: { enabled: true, percent: 30, when: 'day' },
};

export type AssistantItem = { q: string; a: string; /** extra words customers use, separated by comma */ keywords: string; linkLabel: string; linkUrl: string; featured: boolean };
export type AssistantSettings = { enabled: boolean; name: string; greeting: string; whatsapp: boolean; items: AssistantItem[] };
export const ASSISTANT_DEFAULTS: AssistantSettings = {
  enabled: false, name: 'Ajuda', greeting: 'Oi! Qual é a sua dúvida? Escolha uma pergunta ou escreva aqui embaixo.', whatsapp: true, items: [],
};

/* ---------- what the server answers about the cart ---------- */

export type BarState = {
  basis: 'amount' | 'pieces';
  current: number;
  goals: { at: number; label: string; reached: boolean; icon: 'percent' | 'truck' | 'tag' }[];
  /** 0-100, up to the last goal */
  progress: number;
  message: string;
  done: boolean;
};
export type PromoState = { id: number; name: string; qty: number; have: number; times: number; need: number; discountCents: number };
export type CartOffers = {
  bar: BarState | null;
  promos: PromoState[];
  discounts: { kind: 'promo' | 'goal' | 'coupon'; id?: number; label: string; cents: number }[];
  note: string | null;
  /** prizes of the bar reached and really applied: only these throw confetti */
  earned: number;
  confetti: boolean;
};

/** Product as shown in suggestions, checkout offer and thank-you page. Only variants in stock. */
export type OfferProduct = {
  /** set when the card is one version of the piece ("Tucano"); `variants` are then only its sizes */
  look?: string;
  id: number; handle: string; title: string; imageUrl: string | null; priceCents: number; compareAtCents: number | null;
  variants: { id: number; label: string; priceCents: number; compareAtCents: number | null; maxStock: number; imageUrl: string | null }[];
};
/** "Monte o seu kit" on the product page. */
export type KitView = {
  id: number; name: string; title: string; text: string; kind: PromoKind; qty: number; value: number; maxTimes: number | null; sameProduct: boolean; endsAt: string | null;
  /** products that count for the promotion (null = every product): pieces already in the cart fill the set */
  countIds: number[] | null;
  /** offered in the box; empty when the set is made of the same product */
  products: OfferProduct[];
};
export type BumpView = { id: string; title: string; text: string; priceCents: number; when: 'other' | 'same'; product: OfferProduct };
/** Checkout offers for this cart. "One more of the same" is about what she chose, so it takes the place of the others. */
export function openBumps<T extends Pick<BumpView, 'when' | 'product'>>(bumps: T[], inCart: Set<number>): T[] {
  const same = bumps.filter(b => b.when === 'same' && inCart.has(b.product.id));
  return same.length ? same : bumps.filter(b => b.when !== 'same' && !inCart.has(b.product.id));
}

/** An order made with 1 click, with everything needed to pay it right there. */
export type UpsellOrder = {
  itemId: string; token: string; number: number; title: string; variantId: number | null; variantTitle: string | null; imageUrl: string | null; totalCents: number;
  paid: boolean; pixQrCode: string | null; pixQrCodeBase64: string | null; pixExpiresAt: string | null; simulated: boolean;
};
export type UpsellView = {
  title: string; text: string; buttonLabel: string; declineLabel: string; endsAt: string | null; /** she said no: straight to the thank-you page */ closed: boolean;
  items: { id: string; priceCents: number; product: OfferProduct; /** options she just bought ("m", "preto"): the same ones come already picked */ prefer: string[] }[];
  orders: UpsellOrder[];
};

/* ---------- labels ---------- */

export const goalLabel = (g: Goal) =>
  g.reward === 'bundle' ? `${g.at} por ${brl(g.value)}` : g.reward === 'free_shipping' ? 'Frete grátis' : g.reward === 'percent' ? `${g.value}% OFF` : `${brl(g.value)} OFF`;

export function promoSuggestedName(p: { kind: PromoKind; qty: number; value: number }): string {
  if (p.kind === 'bundle_price') return `Leve ${p.qty} por ${brl(p.value)}`;
  if (p.kind === 'percent') return `Leve ${p.qty} e ganhe ${p.value}% OFF`;
  return `Leve ${p.qty}, pague ${p.value}`;
}
/** Ready-made text of the kit box. */
export function kitText(p: { kind: PromoKind; qty: number; value: number; sameProduct: boolean }): string {
  const get = p.kind === 'bundle_price' ? `pague ${brl(p.value)} nas ${p.qty} juntas` : p.kind === 'percent' ? `ganhe ${p.value}% de desconto em todas` : `pague só ${p.value}`;
  return p.sameProduct ? `Leve ${p.qty} deste produto e ${get}. Pode mudar o tamanho e a cor.` : `Junte ${p.qty} peças e ${get}. Pode misturar.`;
}
export const pieces = (n: number) => `${n} ${n === 1 ? 'peça' : 'peças'}`;

export const brasiliaDate = (d: Date | string) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(', ', ' às ');
