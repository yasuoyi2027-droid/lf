import type { Metadata } from 'next';
import { asc, desc } from 'drizzle-orm';
import { requireOwner } from '@/lib/auth';
import { db, schema } from '@/lib/db';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { UsersManager } from '@/components/admin/users/users-manager';

export const metadata: Metadata = { title: 'Usuários e permissões' };

export default async function UsersPage() {
  const me = await requireOwner();
  const rows = await db.select({ id: schema.adminUsers.id, name: schema.adminUsers.name, email: schema.adminUsers.email, role: schema.adminUsers.role, createdAt: schema.adminUsers.createdAt, lastLoginAt: schema.adminUsers.lastLoginAt, totpEnabledAt: schema.adminUsers.totpEnabledAt })
    .from(schema.adminUsers).orderBy(asc(schema.adminUsers.role), desc(schema.adminUsers.createdAt));
  return (
    <Page width="narrow">
      <PageHeader back={{ href: '/admin/configuracoes/', label: 'Configurações' }} title="Usuários e permissões" description="Quem pode entrar no painel da loja e o que cada pessoa pode fazer." />
      <div>
        <UsersManager meId={me.id} users={rows.map(({ totpEnabledAt, ...r }) => ({ ...r, mfa: !!totpEnabledAt, createdAt: r.createdAt.toISOString(), lastLoginAt: r.lastLoginAt?.toISOString() ?? null }))} />
      </div>
    </Page>
  );
}
