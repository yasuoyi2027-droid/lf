'use server';
import { z } from 'zod';
import { rateLimit, ipKey } from '@/lib/rate-limit';
import { findTrackableOrder } from '@/lib/checkout/tracking';
import { cancelByCustomer, createExchange, ExchangeError } from '@/lib/exchanges';

type R = { ok: true; token?: string } | { ok: false; error: string };
const MANY: R = { ok: false, error: 'Muitas tentativas. Espere um pouco e tente de novo.' };

/** Order number + e-mail → the page of that order's exchanges. */
export async function findExchangeOrder(number: string, email: string): Promise<R> {
  const d = z.object({ number: z.coerce.number().int().positive().max(2 ** 31 - 1), email: z.email().max(200) }).safeParse({ number: String(number).replace(/\D/g, ''), email: String(email).trim() });
  if (!d.success) return { ok: false, error: 'Confira o número do pedido e o e-mail.' };
  if (!(await rateLimit(`exchange-find:${await ipKey()}`, 15, 3600))) return MANY;
  const o = await findTrackableOrder(d.data);
  return o ? { ok: true, token: o.publicToken } : { ok: false, error: 'Não achamos esse pedido. Confira o número e o e-mail da compra.' };
}

const New = z.object({
  kind: z.enum(['exchange', 'return', 'defect']),
  items: z.array(z.object({ orderItemId: z.number().int().positive(), quantity: z.number().int().min(1).max(99), wantVariantId: z.number().int().positive().nullable() })).min(1, 'Escolha pelo menos uma peça.').max(50),
  message: z.string().trim().max(1500),
});
export async function requestExchange(token: string, input: z.input<typeof New>): Promise<R> {
  const d = New.safeParse(input);
  if (!d.success) return { ok: false, error: 'Confira as peças escolhidas.' };
  if (d.data.kind === 'defect' && d.data.message.length < 10) return { ok: false, error: 'Conte para a gente qual é o defeito.' };
  if (!(await rateLimit(`exchange-new:${await ipKey()}`, 10, 3600))) return MANY;
  try { await createExchange(String(token), d.data); return { ok: true }; } catch (e) {
    if (e instanceof ExchangeError) return { ok: false, error: e.message };
    console.error('[trocar]', e);
    return { ok: false, error: 'Não foi possível enviar agora. Tente de novo.' };
  }
}

export async function cancelExchange(token: string, id: number): Promise<R> {
  if (!Number.isInteger(id) || !(await rateLimit(`exchange-cancel:${await ipKey()}`, 20, 3600))) return MANY;
  return (await cancelByCustomer(String(token), id)) ? { ok: true } : { ok: false, error: 'Esse pedido já foi respondido.' };
}
