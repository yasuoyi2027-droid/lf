'use server';
import { z } from 'zod';
import { advanceExchange, ExchangeError } from '@/lib/exchanges';
import type { ExchangeSettings } from '@/lib/exchanges/types';
import { saveSetting } from '@/lib/settings';
import { adminAction, fail } from '../action';

const reply = z.string().trim().max(1500);
const step = z.discriminatedUnion('to', [
  z.object({ to: z.literal('approved'), postingCode: z.string().trim().toUpperCase().max(40), reply }),
  z.object({ to: z.literal('refused'), reply }),
  z.object({ to: z.literal('received'), restock: z.boolean() }),
  z.object({ to: z.literal('done'), reply }),
]);
export async function advanceExchangeAction(id: number, input: z.input<typeof step>) {
  return adminAction(async user => {
    try { await advanceExchange(z.number().int().positive().parse(id), step.parse(input), user.email); } catch (e) { if (e instanceof ExchangeError) fail(e.message); throw e; }
  }, { message: 'Pronto! A cliente foi avisada.' });
}

const settings = z.object({
  enabled: z.boolean(), days: z.number().int().min(7, 'O mínimo por lei é 7 dias.').max(365), defectDays: z.number().int().min(90, 'O mínimo por lei para defeito é 90 dias.').max(730),
  rules: z.string().trim().max(1500),
});
export async function saveExchangeSettingsAction(input: ExchangeSettings) {
  return adminAction(async () => { await saveSetting('exchanges', settings.parse(input)); }, { message: 'Salvo!' });
}
