import type { Metadata } from 'next';
import { desc, inArray, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { currentCustomer } from '@/lib/customer-auth';
import { Crumbs } from '@/components/store/ListingView';
import { AccountHome, AccountLogin, type AccountOrder } from '@/components/store/Account';

export const metadata: Metadata = { title: 'Minha conta', robots: { index: false } };

export default async function AccountPage() {
  const me = await currentCustomer();
  const orders = me ? await ordersOf(me.email) : [];
  return (
    <>
      <div className="page-head">
        <Crumbs items={[{ title: 'Início', href: '/' }, { title: 'Minha conta' }]} />
        <h1>{me?.name ? `Oi, ${me.name.split(' ')[0]}!` : 'Minha conta'}</h1>
        {!me && <p className="sub">Sem senha: mandamos um código para o seu e-mail.</p>}
      </div>
      {me ? <AccountHome orders={orders} me={{ email: me.email, name: me.name ?? '', phone: me.phone ?? '', marketing: me.acceptsMarketing }} /> : <AccountLogin />}
    </>
  );
}

/** Orders of the e-mail she proved to own. 1-click purchases are listed too: they have their own page and tracking. */
async function ordersOf(email: string): Promise<AccountOrder[]> {
  const o = schema.orders, i = schema.orderItems;
  const rows = await db.select({ id: o.id, number: o.number, token: o.publicToken, status: o.status, totalCents: o.totalCents, createdAt: o.createdAt, trackingUrl: o.trackingUrl })
    .from(o).where(sql`lower(${o.email}) = ${email}`).orderBy(desc(o.id)).limit(50);
  const items = rows.length ? await db.select({ orderId: i.orderId, title: i.title, imageUrl: i.imageUrl, quantity: i.quantity }).from(i).where(inArray(i.orderId, rows.map(r => r.id))) : [];
  return rows.map(({ id, createdAt, ...r }) => {
    const mine = items.filter(x => x.orderId === id);
    return { ...r, createdAt: createdAt.toISOString(), images: mine.flatMap(x => (x.imageUrl ? [x.imageUrl] : [])).slice(0, 4), count: mine.reduce((n, x) => n + x.quantity, 0), title: mine[0]?.title ?? '' };
  });
}
