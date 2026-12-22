'use server';
import { and, count, eq, like, ne, or } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { hashPassword } from '@/lib/auth';
import { logSecurity } from '@/lib/security-log';
import { passwordProblem } from '@/lib/password-rules';
import { adminAction, fail } from '../action';

const owner = { owner: true } as const;
const password = z.string().max(200);
const ROLE = { owner: 'dona(o)', staff: 'equipe', support: 'atendente' } as const;
const nameOf = async (id: string) => (await db.select({ name: schema.adminUsers.name }).from(schema.adminUsers).where(eq(schema.adminUsers.id, id)))[0]?.name ?? '?';

export async function createUserAction(input: { name: string; email: string; password: string; role: 'owner' | 'staff' | 'support' }) {
  return adminAction(async me => {
    const d = z.object({
      name: z.string().trim().min(2, 'Informe o nome.').max(80), email: z.string().trim().toLowerCase().email('E-mail inválido.').max(200),
      password, role: z.enum(['owner', 'staff', 'support']),
    }).parse(input);
    const bad = passwordProblem(d.password, d);
    if (bad) fail(bad);
    await db.insert(schema.adminUsers).values({ name: d.name, email: d.email, role: d.role, passwordHash: await hashPassword(d.password) });
    await logSecurity('user_new', { userId: me.id, who: me.name, detail: `${d.name} (${ROLE[d.role]})` });
  }, { ...owner, message: 'Usuário criado! Passe o e-mail e a senha para a pessoa.' });
}

async function ownersLeft(exceptId: string) {
  const [r] = await db.select({ n: count() }).from(schema.adminUsers).where(and(eq(schema.adminUsers.role, 'owner'), ne(schema.adminUsers.id, exceptId)));
  return r?.n ?? 0;
}

export async function setUserRoleAction(userId: string, role: 'owner' | 'staff' | 'support') {
  return adminAction(async me => {
    const id = z.string().uuid().parse(userId);
    const r = z.enum(['owner', 'staff', 'support']).parse(role);
    if (id === me.id) fail('Você não pode mudar o seu próprio papel.');
    if (r !== 'owner' && (await ownersLeft(id)) === 0) fail('A loja precisa de pelo menos uma dona(o).');
    await db.update(schema.adminUsers).set({ role: r }).where(eq(schema.adminUsers.id, id));
    if (r !== 'owner') await db.delete(schema.adminSessions).where(eq(schema.adminSessions.userId, id));
    await logSecurity('user_role', { userId: me.id, who: me.name, detail: `${await nameOf(id)} agora é ${ROLE[r]}` });
  }, { ...owner, message: 'Permissão alterada.' });
}

export async function resetUserPasswordAction(userId: string, newPassword: string) {
  return adminAction(async me => {
    const id = z.string().uuid().parse(userId);
    if (id === me.id) fail('Para trocar a sua senha, use "Minha conta".');
    const pw = password.parse(newPassword), bad = passwordProblem(pw);
    if (bad) fail(bad);
    await db.transaction(async tx => {
      await tx.update(schema.adminUsers).set({ passwordHash: await hashPassword(pw) }).where(eq(schema.adminUsers.id, id));
      await tx.delete(schema.adminSessions).where(eq(schema.adminSessions.userId, id));
    });
    await logSecurity('password_reset', { userId: me.id, who: me.name, detail: await nameOf(id) });
  }, { ...owner, message: 'Senha redefinida. A pessoa foi desconectada.' });
}

export async function deleteUserAction(userId: string) {
  return adminAction(async me => {
    const id = z.string().uuid().parse(userId);
    if (id === me.id) fail('Você não pode excluir a sua própria conta.');
    const [u] = await db.select({ role: schema.adminUsers.role }).from(schema.adminUsers).where(eq(schema.adminUsers.id, id));
    if (!u) fail('Usuário não encontrado.');
    if (u.role === 'owner' && (await ownersLeft(id)) === 0) fail('A loja precisa de pelo menos uma dona(o).');
    const name = await nameOf(id);
    await db.delete(schema.adminUsers).where(eq(schema.adminUsers.id, id));
    await logSecurity('user_del', { userId: me.id, who: me.name, detail: name });
  }, { ...owner, message: 'Usuário excluído.' });
}

/** Owner: turns off someone's two-step login (lost phone). The person is signed out and sets it up again at next login. */
export async function resetUserMfaAction(userId: string) {
  return adminAction(async me => {
    const id = z.string().uuid().parse(userId);
    if (id === me.id) fail('Para trocar o seu próprio aparelho, use "Minha conta".');
    await db.transaction(async tx => {
      await tx.update(schema.adminUsers).set({ totpSecretEncrypted: null, totpEnabledAt: null, totpLastStep: null, recoveryCodes: null }).where(eq(schema.adminUsers.id, id));
      await tx.delete(schema.adminSessions).where(eq(schema.adminSessions.userId, id));
    });
    await logSecurity('mfa_off', { userId: me.id, who: me.name, detail: `de ${await nameOf(id)}` });
  }, { ...owner, message: 'Verificação em duas etapas desligada. A pessoa vai configurar de novo no próximo login.' });
}

/** Owner: clears the "too many attempts" lock of a user (password and 2FA counters, every IP). */
export async function unlockUserLoginAction(userId: string) {
  return adminAction(async me => {
    const id = z.string().uuid().parse(userId);
    const [u] = await db.select({ email: schema.adminUsers.email }).from(schema.adminUsers).where(eq(schema.adminUsers.id, id));
    if (!u) fail('Usuário não encontrado.');
    await db.delete(schema.rateLimits).where(or(like(schema.rateLimits.key, `admin-login:email:${u.email}:%`), eq(schema.rateLimits.key, `admin-2fa:user:${id}`)));
    await logSecurity('unlock', { userId: me.id, who: me.name, detail: await nameOf(id) });
  }, { ...owner, message: 'Acesso desbloqueado.' });
}
