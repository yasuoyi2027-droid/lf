import type { Metadata, Viewport } from 'next';
import { Montserrat } from 'next/font/google';
import { headers } from 'next/headers';
import { getSettings } from '@/lib/settings';
import './globals.css';

const montserrat = Montserrat({ subsets: ['latin'], weight: ['300', '400', '500', '600', '700', '800'], variable: '--font-montserrat', display: 'swap' });

export async function generateMetadata(): Promise<Metadata> {
  const { store } = await getSettings();
  const site = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  return {
    metadataBase: new URL(site),
    title: { default: store.name, template: `%s | ${store.name}` },
    icons: { icon: store.faviconUrl },
    openGraph: { siteName: store.name, locale: 'pt_BR', type: 'website' },
  };
}

export const viewport: Viewport = { themeColor: '#7a2e3f', width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Reading the request headers makes every page dynamic, which the per-request CSP nonce (src/proxy.ts) requires.
  await headers();
  const { theme } = await getSettings();
  const vars = {
    '--color-primary': theme.primary, '--color-primary-dark': theme.primaryDark, '--color-bg': theme.background,
    '--color-pink': theme.accentPink, '--color-adbar': theme.adbar,
  } as React.CSSProperties;
  return (
    <html lang="pt-BR" className={montserrat.variable} style={vars} data-scroll-behavior="smooth">
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
