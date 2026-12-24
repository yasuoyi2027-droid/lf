'use server';
// Ofertas in the admin: promotions (table) and the offers/assistant settings.
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { getSettings, saveSetting } from '@/lib/settings';
import { offerProducts } from '@/lib/offers';
import { suggestedQuestions } from '@/lib/offers/assistant';
import { OFFERS_DEFAULTS, type AssistantItem, type KitConfig, type OfferProduct, type OfferSettings } from '@/lib/offers/types';
import { isSafeLink } from '@/lib/theme/schema';
import { adminAction, fail } from '../action';
import { deleteStoredFileIfUnused } from '../storage';
import type { PromotionInput } from '../offer-utils';

const t = schema.promotions;
const id = z.number().int().positive();
const ids = z.array(id).max(2000).transform(a => [...new Set(a)]);
const imageUrl = z.string().max(1000).refine(u => (u.startsWith('/') && !u.startsWith('//') && !u.includes('..')) || /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(u), 'Imagem inválida.');
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida.').nullable();

const promoSchema = z.object({
  id: id.optional(),
  name: z.string().trim().min(3, 'Dê um nome para a promoção.').max(60, 'O nome precisa ter até 60 letras.'),
  kind: z.enum(['bundle_price', 'percent', 'pay_less']),
  qty: z.number().int().min(2, 'A promoção precisa de pelo menos 2 peças.').max(20, 'O máximo é 20 peças.'),
  value: z.number().int().positive('Preencha o valor da promoção.'),
  scope: z.enum(['all', 'collections', 'products']),
  collectionIds: ids, productIds: ids,
  maxTimes: z.number().int().min(1).max(100).nullable(),
  bannerUrl: imageUrl.nullable(), bannerMobileUrl: imageUrl.nullable(),
  startsAt: ymd, endsAt: ymd, isActive: z.boolean(),
  kit: z.object({
    sameProduct: z.boolean(), title: z.string().trim().max(60, 'O título do quadro precisa ter até 60 letras.'), text: z.string().trim().max(160, 'O texto do quadro precisa ter até 160 letras.'),
    productIds: z.array(id).max(24, 'Escolha até 24 produtos para o quadro.').transform(a => [...new Set(a)]), ownOnly: z.array(id).max(200).default([]).transform(a => [...new Set(a)]), onCards: z.boolean(), inCart: z.boolean(),
  }),
});

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
/** The kit options live in the `offers` setting, by promotion id. Saved together with the promotion: all or nothing. */
async function saveKit(tx: Tx, promoId: number, kit: KitConfig | null) {
  const s = schema.settings;
  const [row] = await tx.select({ value: s.value }).from(s).where(eq(s.key, 'offers')).for('update');
  const offers = { ...OFFERS_DEFAULTS, ...(row?.value as Partial<OfferSettings> | undefined) };
  const kits = { ...offers.kits };
  if (kit) kits[promoId] = kit; else delete kits[promoId];
  const value = { ...offers, kits };
  await tx.insert(s).values({ key: 'offers', value }).onConflictDoUpdate({ target: s.key, set: { value, updatedAt: new Date() } });
}

export async function savePromotionAction(input: PromotionInput) {
  return adminAction<number>(async () => {
    const d = promoSchema.parse(input);
    if (d.kind === 'percent' && d.value > 90) fail('O desconto pode ser de até 90%.');
    if (d.kind === 'pay_less' && d.value >= d.qty) fail('A cliente precisa pagar menos peças do que leva.');
    if (d.kind === 'bundle_price' && d.value > 100_000_00) fail('Preço alto demais.');
    if (d.scope === 'collections' && !d.collectionIds.length) fail('Escolha pelo menos uma coleção.');
    if (d.scope === 'products' && !d.productIds.length) fail('Escolha pelo menos um produto.');
    const startsAt = d.startsAt ? new Date(`${d.startsAt}T00:00:00-03:00`) : null;
    const endsAt = d.endsAt ? new Date(`${d.endsAt}T23:59:59-03:00`) : null;
    if (startsAt && endsAt && endsAt < startsAt) fail('A data final precisa ser depois da inicial.');
    const { id: pid, kit, ...rest } = d;
    const values = { ...rest, collectionIds: d.scope === 'collections' ? d.collectionIds : [], productIds: d.scope === 'products' ? d.productIds : [], startsAt, endsAt, updatedAt: new Date() };
    if (!pid) return db.transaction(async tx => {
      const [{ id: made }] = await tx.insert(t).values(values).returning({ id: t.id });
      await saveKit(tx, made, kit);
      return made;
    });
    const [old] = await db.select({ a: t.bannerUrl, b: t.bannerMobileUrl }).from(t).where(eq(t.id, pid));
    if (!old) fail('Promoção não encontrada. Ela pode ter sido apagada.');
    await db.transaction(async tx => { await tx.update(t).set(values).where(eq(t.id, pid)); await saveKit(tx, pid, kit); });
    for (const u of [old.a, old.b]) if (u && u !== d.bannerUrl && u !== d.bannerMobileUrl) await deleteStoredFileIfUnused(u);
    return pid;
  }, { message: input.id ? 'Promoção salva!' : 'Promoção criada!' });
}

export async function togglePromotionAction(promoId: number, on: boolean) {
  return adminAction(async () => {
    await db.update(t).set({ isActive: !!on, updatedAt: new Date() }).where(eq(t.id, id.parse(promoId)));
  }, { message: on ? 'Promoção ligada!' : 'Promoção desligada.' });
}

export async function deletePromotionAction(promoId: number) {
  return adminAction(async () => {
    const old = await db.transaction(async tx => {
      const [gone] = await tx.delete(t).where(eq(t.id, id.parse(promoId))).returning({ a: t.bannerUrl, b: t.bannerMobileUrl });
      await saveKit(tx, promoId, null);
      return gone;
    });
    for (const u of [old?.a, old?.b]) if (u) await deleteStoredFileIfUnused(u);
  }, { message: 'Promoção apagada.' });
}

/* ---------- settings: each screen saves only its own part ---------- */

const text = (max: number) => z.string().trim().max(max, `Texto muito longo (máx. ${max} letras).`);
const parts = {
  rules: z.object({ stack: z.boolean(), couponInCart: z.boolean(), confetti: z.boolean() }),
  bar: z.object({
    enabled: z.boolean(), basis: z.enum(['amount', 'pieces']),
    goals: z.array(z.object({ at: z.number().int().positive('Preencha quando a cliente ganha cada prêmio.').max(100_000_00), reward: z.enum(['percent', 'fixed', 'free_shipping', 'bundle']), value: z.number().int().min(0).max(100_000_00) })).max(4, 'O máximo é 4 prêmios.'),
  }),
  recs: z.object({ enabled: z.boolean(), title: text(60), mode: z.enum(['auto', 'manual']), productIds: ids, ownOnly: ids.optional() }),
  bumps: z.array(z.object({ id: z.string().regex(/^[a-z0-9]{4,20}$/), enabled: z.boolean(), productId: id, priceCents: z.number().int().min(100, 'O preço da oferta precisa ser de pelo menos R$ 1,00.').max(100_000_00), title: text(60), text: text(160), when: z.enum(['other', 'same']).optional() })).max(3, 'O máximo é 3 ofertas.'),
  upsell: z.object({
    enabled: z.boolean(), minutes: z.number().int().min(1, 'O tempo precisa ser de pelo menos 1 minuto.').max(24 * 60, 'O tempo máximo é 24 horas.'), title: text(80), text: text(240), buttonLabel: text(30), declineLabel: text(30).optional(),
    items: z.array(z.object({ id: z.string().regex(/^[a-z0-9]{4,20}$/), enabled: z.boolean(), productId: id, priceCents: z.number().int().min(100, 'O preço da oferta precisa ser de pelo menos R$ 1,00.').max(100_000_00) })).max(6, 'O máximo é 6 produtos.'),
  }),
  thanks: z.object({ enabled: z.boolean(), percent: z.number().int().min(1).max(90, 'O desconto pode ser de até 90%.'), hours: z.number().int().min(1).max(24 * 60), title: text(80), text: text(240), mode: z.enum(['auto', 'manual']), productIds: ids }),
  recovery: z.object({ enabled: z.boolean(), percent: z.number().int().min(1).max(90, 'O desconto pode ser de até 90%.'), when: z.enum(['day', 'last']) }),
};
export type OfferPart = keyof typeof parts;
type PartValue = { rules: Pick<OfferSettings, 'stack' | 'couponInCart' | 'confetti'>; bar: OfferSettings['bar']; recs: OfferSettings['recs']; bumps: OfferSettings['bumps']; upsell: OfferSettings['upsell']; thanks: OfferSettings['thanks']; recovery: OfferSettings['recovery'] };

export async function saveOfferPartAction<K extends OfferPart>(part: K, value: PartValue[K]) {
  return adminAction(async () => {
    if (!Object.hasOwn(parts, part)) fail('Parte inválida.');
    const v = parts[part].parse(value) as PartValue[K];
    const offers = structuredClone((await getSettings()).offers);
    if (part === 'rules') Object.assign(offers, v);
    else Object.assign(offers, { [part]: v });
    if (part === 'bar') {
      const { goals, enabled } = offers.bar;
      for (const g of goals) {
        if (g.reward === 'percent' && (g.value < 1 || g.value > 90)) fail('O desconto do prêmio precisa ficar entre 1% e 90%.');
        if (g.reward === 'fixed' && g.value < 100) fail('Preencha o valor do desconto do prêmio.');
        if (g.reward === 'bundle') {
          if (offers.bar.basis !== 'pieces') fail('O prêmio “leve 3 por R$” só funciona com a barra por quantidade de peças.');
          if (g.at < 2) fail('Neste prêmio, a cliente precisa levar pelo menos 2 peças.');
          if (g.value < 100) fail(`Preencha o preço das ${g.at} peças juntas.`);
        }
      }
      if (new Set(goals.map(g => g.at)).size !== goals.length) fail('Dois prêmios estão na mesma marca. Mude um deles.');
      if (enabled && !goals.length) fail('Crie pelo menos um prêmio para ligar a barra.');
      goals.sort((a, b) => a.at - b.at);
    }
    if (part === 'bumps') {
      const list = offers.bumps;
      if (new Set(list.map(b => b.productId)).size !== list.length) fail('O mesmo produto está em duas ofertas. Troque um deles.');
      if (list.some(b => !b.title)) fail('Escreva o título de cada oferta.');
    }
    if (part === 'upsell') {
      const u = offers.upsell;
      if (new Set(u.items.map(i => i.productId)).size !== u.items.length) fail('O mesmo produto está duas vezes na lista. Tire um deles.');
      if (u.enabled && !u.items.some(i => i.enabled)) fail('Escolha pelo menos um produto para ligar a oferta.');
      if (u.enabled && (!u.title || !u.buttonLabel || !u.declineLabel)) fail('Escreva o título e os textos dos dois botões.');
    }
    if (part === 'recs' && offers.recs.enabled && offers.recs.mode === 'manual' && !offers.recs.productIds.length) fail('Escolha pelo menos um produto ou use a escolha automática.');
    if (part === 'thanks' && offers.thanks.enabled && !offers.thanks.title) fail('Escreva o título.');
    await saveSetting('offers', offers);
  }, { message: 'Salvo! Já está valendo na loja.' });
}

const assistantSchema = z.object({
  enabled: z.boolean(), name: text(30).min(1, 'Dê um nome para o assistente.'), greeting: text(200), whatsapp: z.boolean(),
  items: z.array(z.object({
    q: text(140).min(3, 'Tem uma pergunta em branco.'), a: text(1200).min(2, 'Tem uma pergunta sem resposta.'), keywords: text(300), linkLabel: text(40),
    linkUrl: text(500).refine(isSafeLink, 'O link precisa começar com / ou https://'), featured: z.boolean(),
  })).max(60, 'O máximo é 60 perguntas.'),
});
export async function saveAssistantAction(input: z.input<typeof assistantSchema>) {
  return adminAction(async () => {
    const d = assistantSchema.parse(input);
    if (d.enabled && !d.items.length) fail('Crie pelo menos uma pergunta para ligar o assistente.');
    await saveSetting('assistant', d);
  }, { message: 'Salvo! O assistente já responde assim.' });
}

/** Ready-made questions answered with the store's own data (shipping, payment, hours). */
export async function readyQuestionsAction() {
  return adminAction<AssistantItem[]>(async () => suggestedQuestions(await getSettings()), { revalidate: false });
}

/** Product as the store shows it, for the preview of an offer. Null when there is nothing in stock to offer. */
export async function offerProductAction(productId: number) {
  return adminAction<OfferProduct | null>(async () => (await offerProducts([id.parse(productId)]))[0] ?? null, { revalidate: false });
}

/** Real pieces for the preview of the kit box: candidates for the product of the page and what is offered next to it. */
export async function kitPreviewAction(input: { pages: number[]; more: number[] }) {
  return adminAction<OfferProduct[]>(async () => offerProducts([...ids.parse(input.pages).slice(0, 12), ...ids.parse(input.more).slice(0, 24)]), { revalidate: false });
}
