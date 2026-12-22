import type { MetadataRoute } from 'next';
import { sitemapData } from '@/lib/catalog';
import { getSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  if ((await getSettings()).seo.hideFromGoogle) return [];
  const { products, collections, pages } = await sitemapData();
  return [
    { url: `${site}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${site}/produtos/`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${site}/contato/`, changeFrequency: 'yearly', priority: 0.3 },
    ...collections.map(c => ({ url: site + c.url, changeFrequency: 'weekly' as const, priority: 0.8 })),
    ...products.map(p => ({ url: `${site}/produtos/${p.handle}/`, lastModified: p.updatedAt, changeFrequency: 'weekly' as const, priority: 0.7 })),
    ...pages.map(p => ({ url: `${site}/${p.handle}/`, lastModified: p.updatedAt, changeFrequency: 'monthly' as const, priority: 0.4 })),
  ];
}
