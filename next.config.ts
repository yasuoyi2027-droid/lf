import type { NextConfig } from 'next';


// Content-Security-Policy for pages is set per request with a nonce in src/proxy.ts. API responses get a deny-all one.
const apiCsp = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'";

// next/image only optimizes images from THIS store's Vercel Blob (not anyone's). BLOB_STORE_HOST wins; otherwise it is
// derived from BLOB_STORE_ID (store_<id>) or BLOB_READ_WRITE_TOKEN (vercel_blob_rw_<storeId>_…); otherwise (local dev without Blob) any Blob store.
function blobHost(): string {
  if (process.env.BLOB_STORE_HOST) return process.env.BLOB_STORE_HOST.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const id = /^(?:store_)?([a-z0-9]+)$/i.exec(process.env.BLOB_STORE_ID || '')?.[1] ?? /^vercel_blob_rw_([a-z0-9]+)_/i.exec(process.env.BLOB_READ_WRITE_TOKEN || '')?.[1];
  return id ? `${id.toLowerCase()}.public.blob.vercel-storage.com` : '*.public.blob.vercel-storage.com';
}

// The store's own address (e-mails, Pix notices, Google). On Vercel it is found alone: the main domain, or *.vercel.app
// while there is none. After adding a domain, redeploy. NEXT_PUBLIC_SITE_URL wins when it is set.
const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || (vercelHost ? `https://${vercelHost}` : '');

const nextConfig: NextConfig = {
  ...(siteUrl ? { env: { NEXT_PUBLIC_SITE_URL: siteUrl } } : {}),
  poweredByHeader: false,
  // lets several dev servers/builds run side by side (NEXT_DIST_DIR=.next-admin pnpm dev -p 3002)
  distDir: process.env.NEXT_DIST_DIR || '.next',
  trailingSlash: true, // /produtos/<handle>/
  turbopack: {
    rules: { '*.css': { loaders: ['@tailwindcss/turbopack'] } },
  },
  images: {
    remotePatterns: [{ protocol: 'https', hostname: blobHost() }],
    qualities: [75, 85],
    // Cost on Vercel: each new size of a photo is billed. Fewer sizes, and each one is kept for 31 days (default: 4 h).
    // Safe because a changed photo always gets a new name.
    minimumCacheTTL: 60 * 60 * 24 * 31,
    deviceSizes: [640, 828, 1080, 1200, 1920],
    imageSizes: [64, 128, 256, 384],
  },
  serverExternalPackages: ['postgres', 'bcryptjs'],
  // 10 MB is needed by admin image uploads; public actions are capped at 1 MB by src/proxy.ts.
  experimental: { serverActions: { bodySizeLimit: '10mb' } },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://*.mercadopago.com")' },
          // HSTS only on the real deploy (Vercel sets VERCEL at build time); never on a local `pnpm start` over http
          ...(process.env.VERCEL ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }] : []),
        ],
      },
      // order / review links carry a secret token in the URL: never send it as Referer (pixels, CDNs, other sites)
      { source: '/pedido/:path*', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] },
      { source: '/avaliar/:path*', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] },
      { source: '/trocar/:path*', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] },
      { source: '/api/:path*', headers: [{ key: 'Content-Security-Policy', value: apiCsp }] },
      { source: '/admin/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'Cache-Control', value: 'no-store' }] },
    ];
  },
};

export default nextConfig;
