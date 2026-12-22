import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { loadSavedCart } from '@/lib/carts';
import { rateLimit, ipKey } from '@/lib/rate-limit';
import { RestoreCart } from '@/components/checkout/RestoreCart';

// Link sent by WhatsApp/e-mail to who stopped at the checkout: puts the products back in the cart and opens the checkout.
export const metadata: Metadata = { title: 'Seu carrinho', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function RestorePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ua = (await headers()).get('user-agent') ?? '';
  const preview = /bot|crawl|spider|whatsapp|facebookexternalhit|preview/i.test(ua); // link previews do not count as "opened"
  const items = (await rateLimit(`restore:${await ipKey()}`, 30, 600)) ? await loadSavedCart(token, !preview) : null;
  return <RestoreCart items={items ?? []} />;
}
