import { actionColor, darkEnough } from '@/lib/colors';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { fontHref, fontStack } from '@/lib/theme/fonts';
import { getStoreTheme } from '@/lib/theme/store';
import { EditorBridge } from '@/components/store/EditorBridge';
import { Presence } from '@/components/store/Presence';
import { getSettings } from '@/lib/settings';

// Checkout + order status: minimal chrome (no store menu) so nothing distracts from paying.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false } };

const BRANDS = new Set(['amex', 'aura', 'diners', 'discover', 'elo', 'hipercard', 'mastercard', 'pix', 'visa']);

export default async function CheckoutLayout({ children }: { children: React.ReactNode }) {
  const [{ store, payments }, { doc, preview }] = await Promise.all([getSettings(), getStoreTheme()]);
  const t = doc.templates.checkout; // Personalizar loja → Finalizar compra
  const g = doc.global;
  const headerColor = t.headerColor ? darkEnough(String(t.headerColor)) : null; // the logo is white: never a light background
  const brands = payments.brands.filter(b => BRANDS.has(b) && payments.methods.includes(b === 'pix' ? 'pix' : 'credit_card'));
  return (
    <div className="flex min-h-dvh flex-col bg-bg"
      // same color the store uses for buttons and prices (white text stays readable on it)
      data-theme-root
      style={{
        '--color-primary': g.colors.primary, '--color-bg': g.colors.background, '--color-pink': g.colors.accentPink, '--color-primary-dark': actionColor(g.colors.primaryDark),
        ...(t.payColor ? { '--pay-bg': darkEnough(String(t.payColor)) } : {}), ...(g.font !== 'Montserrat' ? { fontFamily: fontStack(g.font) } : {}),
      } as React.CSSProperties}>
      {g.font !== 'Montserrat' && <link rel="stylesheet" href={fontHref(g.font)} precedence="theme-font" />}
      <header className="sticky top-0 z-30 bg-primary shadow-[0_1px_0_rgba(0,0,0,.04)]" style={headerColor ? { background: headerColor } : undefined}>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 md:h-20 md:px-6">
          <Link href="/" aria-label={`${store.name}: voltar à loja`} className="shrink-0">
            <Image src={g.logoUrl || store.logoUrl || '/brand/zalie-logo.png'} alt={store.name} width={1000} height={485} priority className="h-9 w-auto md:h-11" sizes="140px" />
          </Link>
          {t.showSeal !== false && <div className="flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-white md:text-xs">
            <ShieldCheck className="size-4" aria-hidden />
            <span>{String(t.sealText || 'Compra 100% segura')}</span>
          </div>}
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-black/5 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 px-4 py-6 text-center md:flex-row md:justify-between md:text-left">
          {t.showBrands !== false && <ul className="flex flex-wrap items-center justify-center gap-1.5" aria-label="Formas de pagamento">
            {brands.map(b => (
              <li key={b}><Image src={`/payment/${b}.png`} alt={b} width={150} height={93} className="h-6 w-auto rounded" sizes="40px" /></li>
            ))}
          </ul>}
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <ShieldCheck className="size-4 text-primary-dark" aria-hidden />
            {String(t.footerText || 'Pagamento 100% seguro e criptografado')}
          </p>
        </div>
        {g.footer.legalText || store.legalFooter ? <p className="px-4 pb-6 text-center text-[11px] text-muted">{g.footer.legalText || store.legalFooter}</p> : null}
      </footer>
      {preview ? <EditorBridge /> : <Presence />}
    </div>
  );
}
