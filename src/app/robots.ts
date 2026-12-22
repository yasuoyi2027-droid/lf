import type { MetadataRoute } from 'next';
import { getSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const site = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const { seo } = await getSettings();
  // hidden store: pages carry "noindex" (Google must be able to read them to see it), so nothing extra is blocked here
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin/', '/api/', '/checkout/', '/pedido/', '/avaliar/', '/carrinho/', '/busca/', '/conta/'] }],
    ...(seo.hideFromGoogle ? {} : { sitemap: `${site}/sitemap.xml` }),
  };
}
