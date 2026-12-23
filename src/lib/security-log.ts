import 'server-only';
// Who did what in the panel (Configurações > Segurança). Never stores passwords, codes or keys, only the fact.
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { headers } from 'next/headers';
import { db, schema } from './db';
import { queueAlert } from './alerts';
import { deviceName } from './device';
import { clientIp } from './rate-limit';
import { ipBlock } from './shield';
import { SECURITY_KINDS, type SecurityKind } from './security-kinds';

const { securityLog } = schema;

/** The same events marked `alert` go to the owner's Telegram. Repeated wrong passwords from one place: one warning every 10 minutes. */
async function tellOwner(kind: SecurityKind, d: { who: string; detail?: string }, ua: string) {
  const h = await headers();
  const part = (k: string) => { try { return decodeURIComponent(h.get(k) ?? ''); } catch { return ''; } };
  const place = [part('x-vercel-ip-city'), part('x-vercel-ip-country-region'), part('x-vercel-ip-country')].filter(Boolean).join(', ');
  const guess = ['login_fail', 'login_blocked', 'mfa_fail'].includes(kind);
  const who = d.who.replace(/^(.{2})[^@]*(@.*)$/, '$1***$2'); // what a stranger typed is not repeated in full
  queueAlert({
    title: `${guess ? '🚨 Tentaram entrar no painel' : '🔐 Painel'}: ${SECURITY_KINDS[kind].label.toLowerCase()}`,
    lines: [`Quem: ${who}`, d.detail, `Aparelho: ${deviceName(ua)}`, place && `Lugar: ${place}`, guess && 'Se não foi você, troque a sua senha.'],
    key: guess ? `sec:${kind}:${ipBlock(await clientIp())}` : `sec:${kind}:${d.detail ?? d.who}`, every: guess ? 600 : 30, path: '/admin/seguranca/',
  });
}

/** Never throws: a failure to write the log must not stop the action. */
export async function logSecurity(kind: SecurityKind, d: { userId?: string | null; who: string; detail?: string }): Promise<void> {
  try {
    const ua = ((await headers()).get('user-agent') ?? '').slice(0, 300);
    await db.insert(securityLog).values({ kind, userId: d.userId ?? null, who: d.who.slice(0, 200), detail: d.detail?.slice(0, 300) ?? null, ip: await clientIp(), userAgent: ua });
    if ('alert' in SECURITY_KINDS[kind]) await tellOwner(kind, d, ua);
  } catch (e) { console.error('[security log]', e); }
}

/** Did this person already enter from this browser, or from this address, in the last 90 days? */
export async function knownDevice(userId: string, ip: string, userAgent: string): Promise<boolean> {
  const [r] = await db.select({ any: sql<number>`count(*)`, same: sql<number>`count(*) filter (where ${securityLog.ip} = ${ip} or ${securityLog.userAgent} = ${userAgent})` })
    .from(securityLog).where(and(eq(securityLog.userId, userId), eq(securityLog.kind, 'login'), gt(securityLog.at, sql`now() - interval '90 days'`)));
  return Number(r?.any ?? 0) === 0 || Number(r?.same ?? 0) > 0; // the very first login is not news
}

export async function recentSecurity(limit = 60, onlyAlerts = false) {
  const alerts = (Object.keys(SECURITY_KINDS) as SecurityKind[]).filter(k => 'alert' in SECURITY_KINDS[k]);
  return db.select().from(securityLog).where(onlyAlerts ? sql`${securityLog.kind} in ${alerts}` : undefined).orderBy(desc(securityLog.id)).limit(limit);
}
export async function securityCounts() {
  const [r] = await db.select({
    fails: sql<number>`count(*) filter (where ${securityLog.kind} in ('login_fail', 'mfa_fail'))::int`,
    blocks: sql<number>`count(*) filter (where ${securityLog.kind} = 'login_blocked')::int`,
  }).from(securityLog).where(gt(securityLog.at, sql`now() - interval '7 days'`));
  return r ?? { fails: 0, blocks: 0 };
}
