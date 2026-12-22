'use server';
import { redirect } from 'next/navigation';
import { and, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { MFA_SETUP_PATH, MFA_VERIFY_PATH, hashPassword, login, logout, safeNext, verifyPassword } from '@/lib/auth';
import { logSecurity } from '@/lib/security-log';
import { passwordProblem } from '@/lib/password-rules';
import { rateLimit } from '@/lib/rate-limit';
import { adminAction, fail } from '../action';

export type LoginState = { error?: string; email?: string } | undefined;

const loginSchema = z.object({
  email: z.string().trim().max(200).email('Informe um e-mail válido.'),
  password: z.string().min(1, 'Informe a senha.').max(200),
});

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({ email: formData.get('email'), password: formData.get('password') });
  const email = String(formData.get('email') ?? '').slice(0, 200);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.', email };
  const r = await login(parsed.data.email, parsed.data.password);
  if (!r.ok) return { error: r.error, email };
  const next = safeNext(formData.get('next'));
  const q = next !== '/admin/' ? `?next=${encodeURIComponent(next)}` : '';
  if (r.mfa === 'verify') redirect(MFA_VERIFY_PATH + q);
  if (r.mfa === 'setup') redirect(MFA_SETUP_PATH + q);
  redirect(next);
}

export async function logoutAction() {
  await logout();
  redirect('/admin/login/');
}

const passwordSchema = z.object({
  current: z.string().min(1, 'Informe a senha atual.'),
  next: z.string().max(200),
  confirm: z.string(),
}).refine(d => d.next === d.confirm, { message: 'A confirmação não confere com a nova senha.' });

export async function changePasswordAction(input: { current: string; next: string; confirm: string }) {
  return adminAction(async user => {
    const d = passwordSchema.parse(input);
    if (!(await rateLimit(`admin-password:${user.id}`, 10, 900))) fail('Muitas tentativas. Aguarde 15 minutos.');
    const [u] = await db.select().from(schema.adminUsers).where(eq(schema.adminUsers.id, user.id));
    if (!u || !(await verifyPassword(d.current, u.passwordHash))) fail('A senha atual está incorreta.');
    const bad = passwordProblem(d.next, user);
    if (bad) fail(bad);
    if (d.next === d.current) fail('A senha nova precisa ser diferente da atual.');
    await db.transaction(async tx => {
      await tx.update(schema.adminUsers).set({ passwordHash: await hashPassword(d.next) }).where(eq(schema.adminUsers.id, user.id));
      // sign out every other device
      await tx.delete(schema.adminSessions).where(and(eq(schema.adminSessions.userId, user.id), ne(schema.adminSessions.id, user.sessionId)));
    });
    await logSecurity('password', { userId: user.id, who: user.name });
  }, { support: true, message: 'Senha alterada. Outros aparelhos foram desconectados.' });
}

export async function updateProfileAction(input: { name: string }) {
  return adminAction(async user => {
    const name = z.string().trim().min(2, 'Informe seu nome.').max(80).parse(input.name);
    await db.update(schema.adminUsers).set({ name }).where(eq(schema.adminUsers.id, user.id));
  }, { support: true, message: 'Dados atualizados.' });
}

export async function logoutOtherSessionsAction() {
  return adminAction(async user => {
    await db.delete(schema.adminSessions).where(and(eq(schema.adminSessions.userId, user.id), ne(schema.adminSessions.id, user.sessionId)));
  }, { support: true, message: 'Outros aparelhos desconectados.' });
}
