'use server';
import { z } from 'zod';
import { getSettings, saveSetting } from '@/lib/settings';
import { logSecurity } from '@/lib/security-log';
import { adminAction } from '../action';

const owner = { owner: true } as const;
const optText = (max: number) => z.string().trim().max(max);

export async function saveStoreAction(input: { name: string; legalFooter: string; domain: string }) {
  return adminAction(async () => {
    const d = z.object({
      name: z.string().trim().min(1, 'Informe o nome da loja.').max(80),
      legalFooter: optText(300),
      domain: optText(120).transform(s => s.replace(/^https?:\/\//, '').replace(/\/.*$/, '').toLowerCase()).refine(s => s === '' || /^[a-z0-9.-]+\.[a-z]{2,}$/.test(s), 'Domínio inválido (ex.: minhaloja.com.br).'),
    }).parse(input);
    const s = await getSettings();
    await saveSetting('store', { ...s.store, ...d });
  }, { ...owner, message: 'Dados da loja salvos!' });
}

export async function saveContactAction(input: { email: string; whatsapp: string; whatsappDisplay: string; instagram: string; address: string; hours: string; contactSubtitle: string }) {
  return adminAction(async () => {
    const d = z.object({
      email: z.union([z.literal(''), z.string().trim().email('E-mail inválido.')]),
      whatsapp: optText(20).transform(s => (s ? '+' + s.replace(/\D/g, '').replace(/^(?!55)/, '55') : '')),
      whatsappDisplay: optText(30), instagram: optText(200).refine(s => s === '' || /^https?:\/\//.test(s), 'Use o link completo do Instagram (https://instagram.com/…).'),
      address: optText(200), hours: optText(120), contactSubtitle: optText(300),
    }).parse(input);
    await saveSetting('contact', d);
  }, { ...owner, message: 'Contato salvo!' });
}

export async function savePaymentsAction(input: { maxInstallments: number; minInstallmentCents: number; pixDiscountPercent: number; methods: string[]; brands: string[]; cardUnavailable: boolean }) {
  return adminAction(async me => {
    const d = z.object({
      maxInstallments: z.number().int().min(1, 'Mínimo 1 parcela.').max(12, 'Máximo 12 parcelas.'),
      minInstallmentCents: z.number().int().min(500, 'Parcela mínima de pelo menos R$5,00.').max(100_000),
      pixDiscountPercent: z.number().min(0).max(30, 'Desconto no Pix de no máximo 30%.'),
      methods: z.array(z.enum(['pix', 'credit_card', 'boleto'])).min(1, 'Deixe pelo menos uma forma de pagamento ativa.'),
      brands: z.array(z.enum(['visa', 'mastercard', 'amex', 'elo', 'hipercard', 'diners', 'discover', 'aura', 'pix'])).max(12),
      cardUnavailable: z.boolean(),
    }).refine(d => !d.cardUnavailable || d.methods.some(m => m !== 'credit_card'), 'Com o cartão indisponível, deixe o Pix ou o boleto ligado.').parse(input);
    await saveSetting('payments', { ...d, methods: [...new Set(d.methods)], brands: [...new Set(d.brands)] });
    await logSecurity('payments', { userId: me.id, who: me.name, detail: 'Formas de pagamento e parcelas' });
  }, { ...owner, message: 'Pagamentos salvos!' });
}

export async function saveShippingAction(input: { originCep: string; freeShippingMinCents: number | null; handlingDays: number; manualRates: { name: string; priceCents: number; days: number }[] }) {
  return adminAction(async () => {
    const d = z.object({
      originCep: z.string().trim().transform(s => s.replace(/\D/g, '')).refine(s => s === '' || s.length === 8, 'CEP de origem precisa ter 8 números.'),
      freeShippingMinCents: z.number().int().min(0).max(100_000_00).nullable(),
      handlingDays: z.number().int().min(0).max(30),
      manualRates: z.array(z.object({ name: z.string().trim().min(1, 'Dê um nome a cada frete.').max(60), priceCents: z.number().int().min(0).max(100_000), days: z.number().int().min(0).max(90) })).max(10),
    }).parse(input);
    await saveSetting('shipping', { ...d, originCep: d.originCep ? d.originCep.replace(/^(\d{5})(\d{3})$/, '$1-$2') : '' });
  }, { ...owner, message: 'Frete salvo!' });
}

export async function saveGoogleVisibilityAction(visible: boolean) {
  return adminAction(async () => {
    await saveSetting('seo', { hideFromGoogle: !z.boolean().parse(visible) });
  }, { ...owner, message: visible ? 'A loja agora pode aparecer no Google.' : 'A loja está escondida do Google.' });
}
