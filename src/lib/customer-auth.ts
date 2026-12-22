import 'server-only';
// "Minha conta" without a password: a 6-digit code goes to the e-mail. Whoever opens that inbox sees the orders of that
// e-mail, which is the same proof the order e-mails already rely on. Codes and sessions are stored only as hashes.
import { cache } from 'react';
import { randomInt } from 'node:crypto';
import { cookies } from 'next/headers';
import { and, eq, gt, lt, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { keyedHash, randomToken, safeEqual, sha256 } from '@/lib/crypto';
import { rateLimit, ipKey } from '@/lib/rate-limit';
import { getBrand, sendEmailResult } from '@/lib/email';
import { loginCodeEmail } from '@/lib/email/templates';
import { onVercel } from '@/lib/env';

const COOKIE = 'lf_conta';
const DAYS = 60;
const CODE_MIN = 10;
const MAX_ATTEMPTS = 5;
const { customers, customerCodes, customerSessions } = schema;
export type Customer = typeof customers.$inferSelect;

export const currentCustomer = cache(async (): Promise<Customer | null> => {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t || t.length > 100) return null;
  const [r] = await db.select({ c: customers }).from(customerSessions).innerJoin(customers, eq(customers.id, customerSessions.customerId))
    .where(and(eq(customerSessions.id, sha256(t)), gt(customerSessions.expiresAt, new Date()))).limit(1);
  return r?.c ?? null;
});

/** Laptop only, without Resend: the code is shown on the screen so the flow can be tried. Never on Vercel. */
const showCode = () => !onVercel() && process.env.ALLOW_SIMULATED_PAYMENTS === 'true';

export async function sendLoginCode(email: string): Promise<{ ok: true; testCode?: string } | { ok: false; error: string }> {
  const [byIp, byEmail] = await Promise.all([rateLimit(`login-code:ip:${await ipKey()}`, 10, 3600), rateLimit(`login-code:email:${sha256(email)}`, 5, 3600)]);
  if (!byIp || !byEmail) return { ok: false, error: 'Você pediu muitos códigos. Espere um pouco e tente de novo.' };
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const values = { codeHash: keyedHash(`${email}:${code}`), attempts: 0, expiresAt: new Date(Date.now() + CODE_MIN * 60_000), createdAt: new Date() };
  await db.insert(customerCodes).values({ email, ...values }).onConflictDoUpdate({ target: customerCodes.email, set: values });
  const t = loginCodeEmail(await getBrand(), code, CODE_MIN);
  const r = await sendEmailResult({ to: email, subject: t.subject, html: t.html, text: t.text });
  if (!r.ok || (r.logged && !showCode())) return { ok: false, error: 'Não conseguimos enviar o código agora. Você pode acompanhar o pedido em “Rastrear pedido”.' };
  return { ok: true, ...(r.logged ? { testCode: code } : {}) };
}

export async function checkLoginCode(email: string, code: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await rateLimit(`login-check:ip:${await ipKey()}`, 30, 3600))) return { ok: false, error: 'Muitas tentativas. Espere um pouco e tente de novo.' };
  // counts the attempt first, atomically: guesses sent in parallel cannot go past the limit
  const [row] = await db.update(customerCodes).set({ attempts: sql`${customerCodes.attempts} + 1` })
    .where(and(eq(customerCodes.email, email), gt(customerCodes.expiresAt, new Date()), lt(customerCodes.attempts, MAX_ATTEMPTS))).returning();
  if (!row) return { ok: false, error: 'Esse código venceu. Peça um novo.' };
  if (!safeEqual(row.codeHash, keyedHash(`${email}:${code}`))) return { ok: false, error: 'Código errado. Confira o e-mail e tente de novo.' };
  await db.delete(customerCodes).where(eq(customerCodes.email, email));
  const [c] = await db.insert(customers).values({ email, lastLoginAt: new Date() }).onConflictDoUpdate({ target: customers.email, set: { lastLoginAt: new Date() } }).returning({ id: customers.id });
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + DAYS * 86400_000);
  await db.delete(customerSessions).where(lt(customerSessions.expiresAt, new Date()));
  await db.insert(customerSessions).values({ id: sha256(token), customerId: c.id, expiresAt });
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: onVercel(), path: '/', expires: expiresAt });
  return { ok: true };
}

export async function logoutCustomer(): Promise<void> {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await db.delete(customerSessions).where(eq(customerSessions.id, sha256(t)));
  jar.delete(COOKIE);
}
