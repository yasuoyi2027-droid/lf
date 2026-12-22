import type { Metadata } from 'next';
import { and, desc, eq, gt } from 'drizzle-orm';
import { requireAdmin } from '@/lib/auth';
import { db, schema } from '@/lib/db';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { PasswordForm, ProfileForm, SessionsCard } from '@/components/admin/users/account-forms';
import { TwoFactorCard } from '@/components/admin/two-factor-forms';

export const metadata: Metadata = { title: 'Minha conta' };

export default async function AccountPage() {
  const me = await requireAdmin({ support: true });
  const sessions = await db.select({ id: schema.adminSessions.id, ip: schema.adminSessions.ip, userAgent: schema.adminSessions.userAgent, createdAt: schema.adminSessions.createdAt })
    .from(schema.adminSessions).where(and(eq(schema.adminSessions.userId, me.id), gt(schema.adminSessions.expiresAt, new Date()))).orderBy(desc(schema.adminSessions.createdAt)).limit(20);
  const [mfa] = await db.select({ enabledAt: schema.adminUsers.totpEnabledAt, codes: schema.adminUsers.recoveryCodes }).from(schema.adminUsers).where(eq(schema.adminUsers.id, me.id));
  return (
    <Page>
      <PageHeader title="Minha conta" description="Seu nome, sua senha, a proteção em duas etapas e os aparelhos onde você está conectada." />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-5">
        <div className="space-y-5">
          <ProfileForm name={me.name} email={me.email} role={me.role} />
          <SessionsCard sessions={sessions.map(s => ({ id: s.id.slice(0, 8), current: s.id === me.sessionId, ip: null, userAgent: s.userAgent, createdAt: s.createdAt.toISOString() }))} />
        </div>
        <div className="space-y-5">
          <TwoFactorCard enabled={!!mfa?.enabledAt} enabledAt={mfa?.enabledAt?.toISOString() ?? null} codesLeft={mfa?.codes?.length ?? 0} canDisable={me.role !== 'owner' || process.env.ADMIN_REQUIRE_2FA !== 'true'} />
          <PasswordForm />
        </div>
      </div>
    </Page>
  );
}
