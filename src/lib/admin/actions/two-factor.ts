'use server';
import { ipBlock } from '@/lib/shield';
import { redirect } from 'next/navigation';
import { and, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { getSession, markSessionVerified, noteLogin, safeNext } from '@/lib/auth';
import { decrypt } from '@/lib/crypto';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { generateRecoveryCodes, hashRecoveryCode, normalizeRecoveryCode, verifyTotp } from '@/lib/totp';
import { logSecurity } from '@/lib/security-log';
import { adminAction, fail } from '../action';

export type MfaFormState = { error?: string; codes?: string[]; next?: string } | undefined;

const TOO_MANY = 'Muitas tentativas. Aguarde 15 minutos e tente de novo.';

/** 5 wrong codes per account and 20 per IP in 15 minutes. */
async function limited(userId: string): Promise<boolean> {
  const ip = await clientIp();
  const [u, i] = await Promise.all([rateLimit(`admin-2fa:user:${userId}`, 5, 15 * 60), rateLimit(`admin-2fa:ip:${ipBlock(ip)}`, 20, 15 * 60)]);
  return !u || !i;
}
const clearLimit = (userId: string) => db.delete(schema.rateLimits).where(eq(schema.rateLimits.key, `admin-2fa:user:${userId}`));

/** 2FA off. Every other session ends: one that stopped at the code screen (only the password) must not become a full login. */
const clearMfa = (user: { id: string; sessionId: string }) => db.transaction(async tx => {
  await tx.delete(schema.adminSessions).where(and(eq(schema.adminSessions.userId, user.id), ne(schema.adminSessions.id, user.sessionId)));
  await tx.update(schema.adminUsers).set({ totpSecretEncrypted: null, totpEnabledAt: null, totpLastStep: null, recoveryCodes: null }).where(eq(schema.adminUsers.id, user.id));
});

type CheckResult = { ok: true; step?: number; usedRecovery?: string } | { ok: false };

/** Checks a 6-digit app code, or (when allowRecovery) one of the single-use recovery codes. */
async function checkCode(userId: string, code: string, opts: { allowRecovery: boolean; pending?: boolean }): Promise<CheckResult> {
  const [u] = await db.select().from(schema.adminUsers).where(eq(schema.adminUsers.id, userId));
  if (!u?.totpSecretEncrypted || (!opts.pending && !u.totpEnabledAt)) return { ok: false };
  const c = code.trim();
  if (/^\d[\d\s]{5,7}$/.test(c)) {
    const step = verifyTotp(decrypt(u.totpSecretEncrypted), c, u.totpLastStep ?? null);
    if (step == null) return { ok: false };
    // atomic: the same code (step) can never be used twice, even by two requests at the same time
    const upd = await db.update(schema.adminUsers).set({ totpLastStep: step })
      .where(and(eq(schema.adminUsers.id, userId), u.totpLastStep == null ? undefined : eq(schema.adminUsers.totpLastStep, u.totpLastStep)))
      .returning({ id: schema.adminUsers.id });
    return upd.length ? { ok: true, step } : { ok: false };
  }
  if (opts.allowRecovery && normalizeRecoveryCode(c).length === 8) {
    const h = hashRecoveryCode(c);
    // atomic single use: removed from the list in the same statement that checks it
    const used = await db.execute(sql`update admin_users set recovery_codes = recovery_codes - ${h}::text
      where id = ${userId} and jsonb_exists(recovery_codes, ${h}) returning id`);
    return used.length ? { ok: true, usedRecovery: h } : { ok: false };
  }
  return { ok: false };
}

/** Second step of the login: the code from the authenticator app (or a recovery code). */
export async function verifyMfaAction(_prev: MfaFormState, formData: FormData): Promise<MfaFormState> {
  const s = await getSession();
  if (!s) redirect('/admin/login/');
  if (s.mfa === 'setup') redirect('/admin/login/configurar-2fa/');
  const next = safeNext(formData.get('next'));
  if (s.mfa === 'ok') redirect(next);
  const code = String(formData.get('code') ?? '').slice(0, 40);
  if (await limited(s.id)) return { error: TOO_MANY };
  const r = await checkCode(s.id, code, { allowRecovery: true });
  if (!r.ok) await logSecurity('mfa_fail', { userId: s.id, who: s.name });
  if (!r.ok) return { error: 'Código incorreto ou vencido. Confira o código mais novo no aplicativo.' };
  await clearLimit(s.id);
  await markSessionVerified(s.sessionId);
  await noteLogin(s);
  redirect(next);
}

/** First-time setup: confirms the secret with a code, turns 2FA on and returns the 10 recovery codes (shown once). */
export async function confirmMfaSetupAction(_prev: MfaFormState, formData: FormData): Promise<MfaFormState> {
  const s = await getSession();
  if (!s) redirect('/admin/login/');
  if (s.totpEnabled) redirect('/admin/');
  const next = safeNext(formData.get('next'));
  const code = String(formData.get('code') ?? '').replace(/\s/g, '').slice(0, 10);
  if (!/^\d{6}$/.test(code)) return { error: 'Digite os 6 números que aparecem no aplicativo.' };
  if (await limited(s.id)) return { error: TOO_MANY };
  const r = await checkCode(s.id, code, { allowRecovery: false, pending: true });
  if (!r.ok) return { error: 'Código incorreto. Confira se escaneou o QR code desta tela e digite o código mais novo.' };
  const codes = generateRecoveryCodes();
  await db.transaction(async tx => {
    await tx.update(schema.adminUsers).set({ totpEnabledAt: new Date(), recoveryCodes: codes.map(hashRecoveryCode) }).where(eq(schema.adminUsers.id, s.id));
    await tx.update(schema.adminSessions).set({ mfaVerified: true }).where(eq(schema.adminSessions.id, s.sessionId));
    // every other open session of this person must now pass the code too
    await tx.update(schema.adminSessions).set({ mfaVerified: false }).where(and(eq(schema.adminSessions.userId, s.id), ne(schema.adminSessions.id, s.sessionId)));
  });
  await clearLimit(s.id);
  await logSecurity('mfa_on', { userId: s.id, who: s.name });
  return { codes, next };
}

/** Minha conta: new set of 10 recovery codes (the old ones stop working). Needs a current app code. */
export async function regenerateRecoveryCodesAction(input: { code: string }) {
  return adminAction<string[]>(async user => {
    const code = z.string().max(20).parse(input.code);
    if (await limited(user.id)) fail(TOO_MANY);
    const r = await checkCode(user.id, code, { allowRecovery: false });
    if (!r.ok) fail('Código incorreto. Use o código que aparece agora no aplicativo.');
    await clearLimit(user.id);
    const codes = generateRecoveryCodes();
    await db.update(schema.adminUsers).set({ recoveryCodes: codes.map(hashRecoveryCode) }).where(eq(schema.adminUsers.id, user.id));
    return codes;
  }, { support: true, message: 'Novos códigos de recuperação gerados. Guarde em lugar seguro.', revalidate: false });
}

/** Minha conta (staff only): turns 2FA off. For the owner it is mandatory; to change phones use "Trocar de celular". */
export async function disableMfaAction(input: { code: string }) {
  return adminAction(async user => {
    if (user.role === 'owner' && process.env.ADMIN_REQUIRE_2FA === 'true') fail('Para a dona(o) da loja a verificação em duas etapas é obrigatória. Use "Trocar de celular".');
    const code = z.string().max(20).parse(input.code);
    if (await limited(user.id)) fail(TOO_MANY);
    const r = await checkCode(user.id, code, { allowRecovery: true });
    if (!r.ok) fail('Código incorreto.');
    await clearLimit(user.id);
    await clearMfa(user);
    await logSecurity('mfa_off', { userId: user.id, who: user.name });
  }, { support: true, message: 'Verificação em duas etapas desligada.' });
}

/** Minha conta: move 2FA to a new phone. Needs a current code (or a recovery code); then the setup screen opens. */
export async function restartMfaSetupAction(input: { code: string }) {
  const res = await adminAction(async user => {
    const code = z.string().max(20).parse(input.code);
    if (await limited(user.id)) fail(TOO_MANY);
    const r = await checkCode(user.id, code, { allowRecovery: true });
    if (!r.ok) fail('Código incorreto.');
    await clearLimit(user.id);
    await clearMfa(user);
    await logSecurity('mfa_off', { userId: user.id, who: user.name, detail: 'Trocando de celular' });
  }, { support: true, revalidate: false });
  return res;
}
