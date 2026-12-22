'use server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { checkLoginCode, currentCustomer, logoutCustomer, sendLoginCode } from '@/lib/customer-auth';

type R = { ok: true; testCode?: string } | { ok: false; error: string };
const Email = z.string().trim().toLowerCase().pipe(z.email().max(200));

export async function askCode(email: string): Promise<R> {
  const e = Email.safeParse(email);
  return e.success ? sendLoginCode(e.data) : { ok: false, error: 'Digite um e-mail válido.' };
}
export async function enterCode(email: string, code: string): Promise<R> {
  const e = Email.safeParse(email), c = String(code).replace(/\D/g, '');
  if (!e.success || c.length !== 6) return { ok: false, error: 'O código tem 6 números.' };
  return checkLoginCode(e.data, c);
}
export async function leaveAccount(): Promise<void> { await logoutCustomer(); }

const Me = z.object({ name: z.string().trim().max(120), phone: z.string().trim().max(30).regex(/^[\d\s()+-]*$/, 'Telefone inválido.'), marketing: z.boolean() });
export async function saveMe(input: z.input<typeof Me>): Promise<R> {
  const c = await currentCustomer();
  if (!c) return { ok: false, error: 'Entre de novo na sua conta.' };
  const d = Me.safeParse(input);
  if (!d.success) return { ok: false, error: 'Confira o nome e o telefone.' };
  await db.update(schema.customers).set({ name: d.data.name || null, phone: d.data.phone.replace(/\D/g, '') || null, acceptsMarketing: d.data.marketing }).where(eq(schema.customers.id, c.id));
  return { ok: true };
}
