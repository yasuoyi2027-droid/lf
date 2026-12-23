import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { rateLimit, ipKey } from '@/lib/rate-limit';
import { expireIfOver } from '@/lib/checkout/create-order';
import { comeBack } from '@/lib/checkout/recovery-coupon';
import { RestoreCart } from '@/components/checkout/RestoreCart';

// Link of the coupon for who did not pay the Pix: same pieces, her data filled in and the coupon applied at the checkout.
export const metadata: Metadata = { title: 'Seu desconto está aqui', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function ComeBackPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ua = (await headers()).get('user-agent') ?? '';
  // link previews (WhatsApp, e-mail scanners) get an empty page: no personal data and nothing changes
  if (/bot|crawl|spider|whatsapp|facebookexternalhit|preview/i.test(ua) && !/instagram|fban|fbav/i.test(ua)) return <p className="px-5 py-20 text-center text-sm">Seu desconto está aqui. Toque no link para abrir.</p>;
  if (!(await rateLimit(`voltar:${await ipKey()}`, 30, 600))) return <RestoreCart items={[]} />;
  if (/^[A-Za-z0-9_-]{20,100}$/.test(token)) {
    const [o] = await db.select({ id: schema.orders.id }).from(schema.orders).where(eq(schema.orders.publicToken, token)).limit(1);
    // the old Pix ran out: its pieces go back to the stock before the new order asks for them
    if (o) await expireIfOver(o.id).catch(e => console.error('[voltar]', o.id, e));
  }
  const r = await comeBack(token);
  if (r && 'go' in r) redirect(r.go);
  return <RestoreCart items={r?.items ?? []} back={r ? { code: r.code, percent: r.percent, from: r.from, cpfMasked: r.cpfMasked, contact: r.contact, address: r.address } : undefined} />;
}
