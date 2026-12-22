'use server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { adminAction, fail } from '../action';

const couponSchema = z.object({
  id: z.number().int().positive().optional(),
  code: z.string().trim().toUpperCase().min(3, 'O código precisa ter pelo menos 3 caracteres.').max(40).regex(/^[A-Z0-9_-]+$/, 'Use só letras, números, - e _ no código (sem espaços).'),
  type: z.enum(['percent', 'fixed', 'free_shipping']),
  value: z.number().int().min(0),
  minSubtotalCents: z.number().int().min(0).max(100_000_00),
  maxUses: z.number().int().positive().nullable(),
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  isActive: z.boolean(),
});
export type CouponInput = z.infer<typeof couponSchema>;

/** "2026-12-01" (Brazil time) -> Date at the start (or end) of that day. */
function day(s: string | null, end = false): Date | null {
  if (!s) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) fail('Data inválida.');
  return new Date(`${s}T${end ? '23:59:59' : '00:00:00'}-03:00`);
}

export async function saveCouponAction(input: CouponInput) {
  return adminAction<number>(async () => {
    const d = couponSchema.parse(input);
    if (d.type === 'percent' && (d.value < 1 || d.value > 100)) fail('A porcentagem precisa estar entre 1 e 100.');
    if (d.type === 'fixed' && d.value < 1) fail('Informe o valor do desconto.');
    const startsAt = day(d.startsAt), endsAt = day(d.endsAt, true);
    if (startsAt && endsAt && endsAt < startsAt) fail('A data final precisa ser depois da inicial.');
    const values = { code: d.code, type: d.type, value: d.type === 'free_shipping' ? 0 : d.value, minSubtotalCents: d.minSubtotalCents, maxUses: d.maxUses, startsAt, endsAt, isActive: d.isActive };
    if (d.id) { await db.update(schema.coupons).set(values).where(eq(schema.coupons.id, d.id)); return d.id; }
    const [row] = await db.insert(schema.coupons).values(values).returning({ id: schema.coupons.id });
    return row.id;
  }, { message: 'Desconto salvo!' });
}

export async function toggleCouponAction(id: number, active: boolean) {
  return adminAction(async () => {
    await db.update(schema.coupons).set({ isActive: !!active }).where(eq(schema.coupons.id, z.number().int().positive().parse(id)));
  }, { message: active ? 'Desconto ativado.' : 'Desconto desativado.' });
}

export async function deleteCouponAction(id: number) {
  return adminAction(async () => {
    await db.delete(schema.coupons).where(eq(schema.coupons.id, z.number().int().positive().parse(id)));
  }, { message: 'Desconto excluído.' });
}
