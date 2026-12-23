import type { MetadataRoute } from 'next';
import { getSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

// Hidden store (Configurações > "Aparecer no Google" off): src/proxy.ts answers 404 to every search engine, so they read nothing.
// "Disallow: /" for Google here would be WORSE: it would not even ask for the page, would never get the 404 and could still list the
// bare address. Only the photo search and the robots that have nothing to do with the store are closed here too.
const PHOTO_SEARCH = ['Googlebot-Image', 'Googlebot-Video', 'YandexImages'];
const AI_AND_COPIERS = [
  'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'anthropic-ai', 'PerplexityBot', 'Perplexity-User',
  'Google-Extended', 'Applebot-Extended', 'Amazonbot', 'CCBot', 'cohere-ai', 'Diffbot', 'YouBot',
  'AhrefsBot', 'SemrushBot', 'MJ12bot', 'DotBot', 'DataForSeoBot', 'BLEXBot', 'serpstatbot', 'ia_archiver', 'archive.org_bot',
  'Baiduspider', 'YandexBot', 'PetalBot', 'SeznamBot',
];
// Never block here: facebookexternalhit, meta-externalads, AdsBot-Google, Bytespider/TikTokSpider (they check the ads and draw the link preview).

export default async function robots(): Promise<MetadataRoute.Robots> {
  const site = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const { seo } = await getSettings();
  if (seo.hideFromGoogle) {
    return { rules: [{ userAgent: [...PHOTO_SEARCH, ...AI_AND_COPIERS], disallow: '/' }, { userAgent: '*', allow: '/', disallow: ['/admin/', '/api/'] }] };
  }
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin/', '/api/', '/checkout/', '/pedido/', '/avaliar/', '/carrinho/', '/busca/', '/conta/'] }],
    sitemap: `${site}/sitemap.xml`,
  };
}
