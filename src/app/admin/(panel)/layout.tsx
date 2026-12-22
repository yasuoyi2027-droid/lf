import { count, eq, and, inArray } from 'drizzle-orm';
import { requireAdmin } from '@/lib/auth';
import { db, schema } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { recoveryCounts } from '@/lib/admin/queries/recovery';
import { lateCount } from '@/lib/admin/queries/tracking';
import { AdminShell } from '@/components/admin/shell';
import { AdminProviders } from '@/components/admin/ui/feedback';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin({ support: true }); // each page checks the role again
  if (user.role === 'support') {
    const s = await getSettings();
    return (
      <AdminProviders>
        <AdminShell user={{ name: user.name, email: user.email, role: user.role }} storeName={s.store.name} chatOn={s.chat.enabled}
          counts={{ orders: 0, reviews: 0, messages: 0, late: 0, carts: 0, alerts: 0, exchanges: 0 }}>{children}</AdminShell>
      </AdminProviders>
    );
  }
  const [settings, [orders], [reviews], [messages], recovery, late, [exchanges]] = await Promise.all([
    getSettings(),
    db.select({ n: count() }).from(schema.orders).where(inArray(schema.orders.status, ['paid', 'processing'])),
    db.select({ n: count() }).from(schema.reviews).where(eq(schema.reviews.status, 'pending')),
    db.select({ n: count() }).from(schema.contactMessages).where(and(eq(schema.contactMessages.isRead, false))),
    recoveryCounts(),
    lateCount(),
    db.select({ n: count() }).from(schema.exchanges).where(eq(schema.exchanges.status, 'requested')),
  ]);
  return (
    <AdminProviders>
      <AdminShell
        user={{ name: user.name, email: user.email, role: user.role }}
        storeName={settings.store.name}
        counts={{ orders: orders?.n ?? 0, reviews: reviews?.n ?? 0, messages: messages?.n ?? 0, late, exchanges: exchanges?.n ?? 0, ...recovery }}
        chatOn={settings.chat.enabled}
      >
        {children}
      </AdminShell>
    </AdminProviders>
  );
}
