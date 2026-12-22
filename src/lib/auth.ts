import { ipBlock } from '@/lib/shield';
import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { after } from 'next/server';
import { redirect } from 'next/navigation';
import { and, eq, gt, lt } from 'drizzle-orm';
import bcrypt from 'bcryptjs';
import { db, schema } from './db';
import { randomToken, sha256 } from './crypto';
import { clientIp, rateLimit } from './rate-limit';
import { knownDevice, logSecurity } from './security-log';
import { deviceName } from './device';
import { getBrand, sendEmailResult } from './email';
import { attackEmail, newLoginEmail } from './email/templates';
import { adminCookieName, adminHost, hostOnly } from './admin-host';

// Admin authentication: server-side sessions. The cookie holds a random token; the DB holds sha256(token).
// Two-step login (TOTP): a session is only "complete" after the code was checked (mfa_verified). Owners MUST have it;
// staff may turn it on in Minha conta. Incomplete sessions can only open /admin/login/* (the 2FA pages).
export const ADMIN_COOKIE = adminCookieName();
const SESSION_DAYS = 7;
const IDLE_HOURS = 24; // a session nobody used for a day ends (a lost or borrowed phone)
const LOGIN_PATH = '/admin/login/';
export const MFA_VERIFY_PATH = '/admin/login/2fa/';
export const MFA_SETUP_PATH = '/admin/login/configurar-2fa/';

export type AdminRole = 'owner' | 'staff' | 'support';
export const CHAT_PATH = '/admin/atendimento/';
export type AdminUser = { id: string; email: string; name: string; role: AdminRole; sessionId: string };
export type MfaState = 'ok' | 'verify' | 'setup';
export type SessionInfo = AdminUser & { mfa: MfaState; totpEnabled: boolean };

function mfaState(r: { role: AdminRole; mfaVerified: boolean; totpEnabledAt: Date | null }): MfaState {
  // 2FA is optional (owner's choice, 2026-12-17). Set ADMIN_REQUIRE_2FA=true to make it mandatory for owners again.
  if (process.env.ADMIN_REQUIRE_2FA === 'true' && r.role === 'owner' && !r.totpEnabledAt) return 'setup';
  if (r.totpEnabledAt && !r.mfaVerified) return 'verify';
  return 'ok';
}

/** Any valid session, complete or not (used by the 2FA pages). Deduplicated per render pass. */
export const getSession = cache(async (): Promise<SessionInfo | null> => {
  // with a dedicated admin host, an admin session only counts on that host (never on the store host)
  const aHost = adminHost();
  if (aHost && hostOnly((await headers()).get('host')) !== hostOnly(aHost)) return null;
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!token || token.length > 200) return null;
  const id = sha256(token);
  const [row] = await db
    .select({
      id: schema.adminUsers.id, email: schema.adminUsers.email, name: schema.adminUsers.name, role: schema.adminUsers.role, sessionId: schema.adminSessions.id,
      mfaVerified: schema.adminSessions.mfaVerified, lastSeenAt: schema.adminSessions.lastSeenAt, totpEnabledAt: schema.adminUsers.totpEnabledAt,
    })
    .from(schema.adminSessions)
    .innerJoin(schema.adminUsers, eq(schema.adminUsers.id, schema.adminSessions.userId))
    .where(and(eq(schema.adminSessions.id, id), gt(schema.adminSessions.expiresAt, new Date()), gt(schema.adminSessions.lastSeenAt, new Date(Date.now() - IDLE_HOURS * 3600_000))))
    .limit(1);
  if (!row) return null;
  if (Date.now() - row.lastSeenAt.getTime() > 10 * 60_000) await db.update(schema.adminSessions).set({ lastSeenAt: new Date() }).where(eq(schema.adminSessions.id, id));
  const { mfaVerified: _m, lastSeenAt: _l, totpEnabledAt, ...user } = row;
  return { ...user, mfa: mfaState(row), totpEnabled: !!totpEnabledAt };
});

/** Returns the logged-in admin (or null). Only COMPLETE sessions (password + 2FA when required) count. */
export const getAdmin = cache(async (): Promise<AdminUser | null> => {
  const s = await getSession();
  if (!s || s.mfa !== 'ok') return null;
  return { id: s.id, email: s.email, name: s.name, role: s.role, sessionId: s.sessionId };
});

/** Only relative /admin/ paths (no //host, no backslashes, no scheme): never an open redirect. */
export function safeNext(next: unknown, fallback = '/admin/'): string {
  const n = typeof next === 'string' ? next : '';
  if (!n.startsWith('/admin/') || n.startsWith('//') || /[\\\s]/.test(n) || n.length > 500) return fallback;
  if (n.startsWith('/admin/login')) return fallback;
  return n;
}

async function currentAdminPath(): Promise<string> {
  // set by src/proxy.ts for /admin requests
  return safeNext((await headers()).get('x-lf-path'), '');
}

/**
 * Use at the top of every admin page, server action and route handler. Redirects to the login (or 2FA) page.
 * The 'support' role (someone hired just to answer the chat) is refused everywhere, except where `support: true` is passed.
 */
export async function requireAdmin(opts: { support?: boolean } = {}): Promise<AdminUser> {
  const s = await getSession();
  const here = await currentAdminPath();
  const q = here ? `?next=${encodeURIComponent(here)}` : '';
  if (!s) redirect(LOGIN_PATH + q);
  if (s.mfa === 'verify') redirect(MFA_VERIFY_PATH + q);
  if (s.mfa === 'setup') redirect(MFA_SETUP_PATH + q);
  if (s.role === 'support' && !opts.support) redirect(CHAT_PATH);
  return { id: s.id, email: s.email, name: s.name, role: s.role, sessionId: s.sessionId };
}

/** Owner-only screens/actions (settings, users). Staff are sent back to the dashboard. */
export async function requireOwner(): Promise<AdminUser> {
  const user = await requireAdmin();
  if (user.role !== 'owner') redirect('/admin/?sem-permissao=1');
  return user;
}

let dummyHash: string | null = null;
const getDummyHash = () => (dummyHash ??= bcrypt.hashSync('dummy-password-for-timing', 12));

export type LoginResult = { ok: true; mfa: MfaState } | { ok: false; error: string };
const GENERIC_ERROR = 'E-mail ou senha inválidos.';

/** Verifies credentials with rate limiting (per IP and per e-mail) and creates a session cookie. */
export async function login(emailRaw: string, password: string): Promise<LoginResult> {
  const email = emailRaw.trim().toLowerCase();
  const ip = await clientIp();
  // per IP, and per (account + IP): a stranger failing from their own IP can no longer lock the owner out.
  // (The owner can also clear a lock in Usuários > Desbloquear.)
  const [ipOk, emailOk] = await Promise.all([
    rateLimit(`admin-login:ip:${ipBlock(ip)}`, 10, 15 * 60),
    rateLimit(`admin-login:email:${email}:${ipBlock(ip)}`, 5, 15 * 60),
  ]);
  const [user] = await db.select().from(schema.adminUsers).where(eq(schema.adminUsers.email, email)).limit(1);
  if (!ipOk || !emailOk) {
    if (await rateLimit(`admin-login:noted:${ipBlock(ip)}`, 1, 15 * 60)) await logSecurity('login_blocked', { userId: user?.id, who: user?.name ?? email });
    if (user) await warnAttack(user);
    return { ok: false, error: 'Muitas tentativas. Aguarde 15 minutos e tente de novo.' };
  }

  // always run bcrypt so response time does not reveal whether the e-mail exists
  const valid = await bcrypt.compare(password, user?.passwordHash ?? getDummyHash());
  if (!user || !valid) {
    await logSecurity('login_fail', { userId: user?.id, who: user?.name ?? email });
    // many wrong passwords for one account, coming from different places: warn the person (never lock them out)
    if (user && !(await rateLimit(`admin-login:account:${email}`, 30, 3600))) await warnAttack(user);
    return { ok: false, error: GENERIC_ERROR };
  }

  // successful login clears the e-mail counter
  await db.delete(schema.rateLimits).where(eq(schema.rateLimits.key, `admin-login:email:${email}:${ipBlock(ip)}`));
  const mfa = mfaState({ role: user.role, mfaVerified: false, totpEnabledAt: user.totpEnabledAt });
  // staff without 2FA: complete right away. Everyone else must pass /admin/login/2fa/ or set it up first.
  await createSession(user.id, ip, mfa === 'ok');
  if (mfa !== 'verify') await noteLogin({ id: user.id, name: user.name, email: user.email }); // with 2FA: after the code
  await db.update(schema.adminUsers).set({ lastLoginAt: new Date() }).where(eq(schema.adminUsers.id, user.id));
  return { ok: true, mfa };
}

/** Writes the login down and, when it comes from a place never seen before, tells the person by e-mail. */
export async function noteLogin(user: { id: string; name: string; email: string }) {
  const ip = await clientIp();
  const ua = ((await headers()).get('user-agent') ?? '').slice(0, 300);
  const known = await knownDevice(user.id, ip, ua);
  await logSecurity('login', { userId: user.id, who: user.name });
  if (known) return;
  await logSecurity('login_new', { userId: user.id, who: user.name });
  after(async () => {
    const t = newLoginEmail(await getBrand(), { name: user.name, device: deviceName(ua), ip, at: new Date() });
    await sendEmailResult({ to: user.email, subject: t.subject, html: t.html, text: t.text });
  });
}
async function warnAttack(user: { id: string; name: string; email: string }) {
  if (!(await rateLimit(`admin-login:warned:${user.id}`, 1, 12 * 3600))) return;
  after(async () => {
    const t = attackEmail(await getBrand(), { name: user.name });
    await sendEmailResult({ to: user.email, subject: t.subject, html: t.html, text: t.text });
  });
}

/** Marks the current session as having passed the second step. */
export async function markSessionVerified(sessionId: string) {
  await db.update(schema.adminSessions).set({ mfaVerified: true }).where(eq(schema.adminSessions.id, sessionId));
}

export async function createSession(userId: string, ip?: string, mfaVerified = false) {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const userAgent = ((await headers()).get('user-agent') ?? '').slice(0, 300);
  // housekeeping: drop expired sessions
  await db.delete(schema.adminSessions).where(lt(schema.adminSessions.expiresAt, new Date()));
  await db.insert(schema.adminSessions).values({ id: sha256(token), userId, expiresAt, ip: ip ?? (await clientIp()), userAgent, mfaVerified });
  // host-only (no Domain): with ADMIN_HOST the cookie exists only on the admin subdomain.
  // Secure when deployed (https). A local production build on http://localhost keeps working (Safari refuses Secure
  // cookies over plain http). The __Host- name (ADMIN_HOST in production) always needs Secure.
  const h = await headers();
  const secure = !!process.env.VERCEL || h.get('x-forwarded-proto') === 'https' || ADMIN_COOKIE.startsWith('__Host-');
  (await cookies()).set(ADMIN_COOKIE, token, { httpOnly: true, secure, sameSite: 'lax', path: '/', expires: expiresAt });
}

/** Deletes the current session (DB + cookie). */
export async function logout() {
  const jar = await cookies();
  const token = jar.get(ADMIN_COOKIE)?.value;
  if (token) await db.delete(schema.adminSessions).where(eq(schema.adminSessions.id, sha256(token)));
  jar.delete(ADMIN_COOKIE);
}

export const hashPassword = (password: string) => bcrypt.hash(password, 12);
export const verifyPassword = (password: string, hash: string) => bcrypt.compare(password, hash);
