import 'server-only';
import { cache } from 'react';
import { inArray } from 'drizzle-orm';
import { db, schema } from './db';

import { CHAT_DEFAULTS, type ChatSettings } from './chat/types';
import { EXCHANGE_DEFAULTS, type ExchangeSettings } from './exchanges/types';
import { ASSISTANT_DEFAULTS, OFFERS_DEFAULTS, type AssistantSettings, type OfferSettings } from './offers/types';

export type MenuItem = { title: string; url: string; children: MenuItem[] };

// Every setting the store uses, with defaults. Admin "Configurações" edits these; seed fills them from the import.
export type StoreSettings = {
  'store': { name: string; logoUrl: string; faviconUrl: string; legalFooter: string; domain: string };
  'theme': { primary: string; primaryDark: string; background: string; accentPink: string; adbar: string; font: string };
  'contact': { email: string; whatsapp: string; whatsappDisplay: string; instagram: string; address: string; hours: string; contactSubtitle: string };
  'menu.header': MenuItem[];
  'menu.footer': { title: string; items: MenuItem[] };
  'home.services': { icon: string; title: string; description: string }[];
  'texts': { productsDescription: string; newsletterTitle: string; newsletterText: string };
  'payments': { maxInstallments: number; minInstallmentCents: number; pixDiscountPercent: number; methods: ('pix' | 'credit_card' | 'boleto')[]; brands: string[];
    /** the store talks about card and installments, but the checkout shows the card as "Indisponível no momento" */ cardUnavailable: boolean };
  'shipping': { originCep: string; freeShippingMinCents: number | null; handlingDays: number; manualRates: { name: string; priceCents: number; days: number }[] };
  /** hideFromGoogle: noindex on every page. On by default: this store sells the same products as the original one */
  'seo': { hideFromGoogle: boolean };
  /** cart bar, cart suggestions, checkout offer and thank-you page (Ofertas in the admin) */
  'offers': OfferSettings;
  /** questions-and-answers bubble */
  'assistant': AssistantSettings;
  /** live chat answered in /admin/atendimento/ */
  'chat': ChatSettings;
  /** exchanges and returns asked on the store (/trocar/) */
  'exchanges': ExchangeSettings;
  'tracking': { metaPixelId: string; ga4Id: string; tiktokPixelId: string };
};

export const SETTINGS_DEFAULTS: StoreSettings = {
  store: { name: 'Minha Loja', logoUrl: '/brand/zalie-logo.png', faviconUrl: '/brand/zalie-favicon.png', legalFooter: '', domain: '' },
  theme: { primary: '#7a2e3f', primaryDark: '#5a1f2d', background: '#faf5f1', accentPink: '#e8b4b8', adbar: '#2e1218', font: 'Montserrat' },
  contact: { email: '', whatsapp: '', whatsappDisplay: '', instagram: '', address: '', hours: '', contactSubtitle: '' },
  'menu.header': [],
  'menu.footer': { title: 'Departamentos', items: [] },
  'home.services': [],
  texts: { productsDescription: '', newsletterTitle: 'Receba todas as promoções', newsletterText: 'Quer receber nossas ofertas? Cadastre-se e comece a recebê-las!' },
  payments: { maxInstallments: 6, minInstallmentCents: 4000, pixDiscountPercent: 0, methods: ['pix', 'credit_card', 'boleto'], brands: ['visa', 'mastercard', 'amex', 'elo', 'hipercard', 'diners', 'pix'], cardUnavailable: false },
  shipping: { originCep: '', freeShippingMinCents: null, handlingDays: 1, manualRates: [] },
  seo: { hideFromGoogle: true },
  offers: OFFERS_DEFAULTS,
  assistant: ASSISTANT_DEFAULTS,
  chat: CHAT_DEFAULTS,
  exchanges: EXCHANGE_DEFAULTS,
  tracking: { metaPixelId: '', ga4Id: '', tiktokPixelId: '' },
};

type Key = keyof StoreSettings;

/** What the customer can really choose to pay with (the server refuses the rest). */
export const payableMethods = (p: StoreSettings['payments']) => p.methods.filter(m => !(m === 'credit_card' && p.cardUnavailable));

/** Reads all settings once per request (React cache), merged over the defaults. */
export const getSettings = cache(async (): Promise<StoreSettings> => {
  const rows = await db.select().from(schema.settings);
  const out = structuredClone(SETTINGS_DEFAULTS) as Record<string, unknown>;
  for (const r of rows) {
    const def = (SETTINGS_DEFAULTS as Record<string, unknown>)[r.key];
    out[r.key] = def && typeof def === 'object' && !Array.isArray(def) ? { ...(def as object), ...(r.value as object) } : r.value;
  }
  return out as StoreSettings;
});

export async function getSetting<K extends Key>(key: K): Promise<StoreSettings[K]> {
  return (await getSettings())[key];
}

export async function saveSetting<K extends Key>(key: K, value: StoreSettings[K]) {
  await db.insert(schema.settings).values({ key, value }).onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
}

export async function deleteSettings(keys: Key[]) {
  if (keys.length) await db.delete(schema.settings).where(inArray(schema.settings.key, keys));
}
