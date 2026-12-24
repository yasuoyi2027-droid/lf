import type { Metadata } from 'next';
import { Suspense } from 'react';
import { and, eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { getIntegration } from '@/lib/integrations';
import { PRIVACY_PAGE_HANDLE } from '@/lib/privacy-template';
import { getSettings } from '@/lib/settings';
import { readTrackingOptions } from '@/lib/tracking/config';
import { filterMenu } from '@/lib/catalog';
import { getStoreTheme } from '@/lib/theme/store';
import { actionColor, darkEnough, readableOn } from '@/lib/colors';
import { fontHref, fontStack } from '@/lib/theme/fonts';
import { StoreProvider } from '@/components/store/StoreProvider';
import { Header } from '@/components/store/Header';
import { Footer } from '@/components/store/Footer';
import { CartDrawer } from '@/components/store/CartDrawer';
import { QuickView } from '@/components/store/QuickView';
import { WhatsAppButton } from '@/components/store/WhatsAppButton';
import { CookieConsent } from '@/components/store/CookieConsent';
import { Analytics } from '@/components/store/Analytics';
import { Presence } from '@/components/store/Presence';
import { EditorBridge } from '@/components/store/EditorBridge';
import { ChatWidget } from '@/components/store/ChatWidget';
import { Assistant } from '@/components/store/Assistant';
import { HomeSections } from '@/components/store/sections/HomeSections';
import { demoCart, promoTags } from '@/lib/offers';
import { sanitizeHtml } from '@/lib/sanitize';
import { ThemeTextsProvider, type ThemeTexts } from '@/components/store/ThemeTexts';
import './store.css';
import '@/components/store/sections/sections.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const [s, { doc }] = await Promise.all([getSettings(), getStoreTheme()]);
  const description = s.texts.productsDescription || `${s.store.name}: moda feminina com entrega para todo o Brasil.`;
  // share image: first desktop banner of the first visible slideshow
  const slide = doc.home.find(x => x.type === 'slideshow' && x.visible)?.blocks.map(b => b.settings.image as { url: string; width: number | null; height: number | null } | null).find(Boolean);
  return {
    description,
    // noindex keeps the page readable for the ad platforms' bots, only out of the search results
    ...(s.seo.hideFromGoogle ? { robots: { index: false, follow: false, noarchive: true, noimageindex: true, nosnippet: true } } : {}),
    icons: { icon: doc.global.faviconUrl },
    openGraph: {
      siteName: s.store.name, locale: 'pt_BR', type: 'website', title: s.store.name, description,
      images: slide ? [{ url: slide.url, width: slide.width ?? 1580, height: slide.height ?? 450, alt: s.store.name }] : [{ url: doc.global.logoUrl }],
    },
    twitter: { card: 'summary_large_image' },
  };
}

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [s, { doc, preview }, utmify, notice, privacyPage] = await Promise.all([
    getSettings(), getStoreTheme(),
    getIntegration('utmify').then(i => i.enabled, () => false), // enabled flag only, the config never reaches the client
    readTrackingOptions().then(o => o.pixelWhen === 'accept', () => true), // the cookie notice exists only when the pixels wait for it
    db.select({ id: schema.pages.id }).from(schema.pages).where(and(eq(schema.pages.handle, PRIVACY_PAGE_HANDLE), eq(schema.pages.isVisible, true))).limit(1).then(r => r.length > 0, () => false),
  ]);
  const g = doc.global;
  // menus come from the theme; collections without active products are dropped (recursively)
  const [menu, footerMenu, promos, demo] = await Promise.all([filterMenu(g.header.menu), filterMenu(g.footer.menu), promoTags(), preview ? demoCart() : undefined]);
  const style = {
    '--color-primary': g.colors.primary, '--color-primary-dark': g.colors.primaryDark, '--color-bg': g.colors.background,
    '--color-pink': g.colors.accentPink, '--color-adbar': g.announcement.bg, '--on-pink': readableOn(g.colors.accentPink), '--theme-action': actionColor(g.colors.primaryDark),
    ...(g.font !== 'Montserrat' ? { fontFamily: fontStack(g.font) } : {}),
    ...(doc.templates.product.buyColor ? { '--buy-bg': doc.templates.product.buyColor } : {}),
  } as React.CSSProperties;
  const tp = doc.templates.product, tc = doc.templates.collection;
  const texts: ThemeTexts = {
    buyLabel: String(tp.buyLabel || 'Comprar'), cart: { ...(doc.templates.cart as ThemeTexts['cart']), checkoutColor: doc.templates.cart.checkoutColor ? darkEnough(String(doc.templates.cart.checkoutColor)) : '' },
    product: { note: String(tp.note || ''), sizeGuideLabel: String(tp.sizeGuideLabel || ''), sizeGuide: tp.showSizeGuide === true ? sanitizeHtml(String(tp.sizeGuide || '')) : '' },
    card: { buy: tc.cardBuy !== false, buyLabel: String(tc.cardBuyLabel || 'Comprar'), installments: tc.cardInstallments !== false, promos: tc.cardPromos !== false },
  };
  const area = (k: 'cart.top' | 'cart.bottom') => (doc.areas[k].some(x => x.visible) ? <HomeSections sections={doc.areas[k]} preview={preview} compact /> : undefined);
  const assistant = s.assistant.enabled && s.assistant.items.length > 0;
  const config = {
    chat: s.chat.enabled,
    freeShippingMinCents: s.shipping.freeShippingMinCents,
    maxInstallments: s.payments.methods.includes('credit_card') ? s.payments.maxInstallments : 1, minInstallmentCents: s.payments.minInstallmentCents,
    pixDiscountPercent: s.payments.pixDiscountPercent, storeName: s.store.name, whatsapp: s.contact.whatsapp,
    offers: { couponInCart: s.offers.couponInCart, recs: s.offers.recs.enabled }, promos,
  };
  return (
    <StoreProvider config={config}>
      <ThemeTextsProvider value={texts}>
      <div className="lf" style={style}>
        {g.font !== 'Montserrat' && <link rel="stylesheet" href={fontHref(g.font)} precedence="theme-font" />}
        <Header logoUrl={g.logoUrl} storeName={s.store.name} menu={menu} instagram={g.social.instagram} announcement={g.announcement} />
        <main id="conteudo">{children}</main>
        <Footer s={s} dept={footerMenu} footer={g.footer} social={g.social} />
        {s.chat.enabled ? <ChatWidget data={{ name: s.chat.name, welcome: s.chat.welcome, offline: s.chat.offline, hours: s.chat.hours }} preview={preview} />
          : assistant ? <Assistant data={s.assistant} whatsapp={s.contact.whatsapp} preview={preview} /> : g.whatsappButton && <WhatsAppButton phone={s.contact.whatsapp} />}
        <CartDrawer top={area('cart.top')} bottom={area('cart.bottom')} demo={demo} />
        <QuickView />
        <CookieConsent notice={notice} utmify={utmify} privacyHref={privacyPage ? `/${PRIVACY_PAGE_HANDLE}/` : null} />
        <Suspense fallback={null}><Analytics /></Suspense>
        {!preview && <Presence />}
        {preview && <EditorBridge />}
        {/* UTMify (carries utm_* / src / sck into every link) is loaded by CookieConsent, with the pixels. */}
      </div>
      </ThemeTextsProvider>
    </StoreProvider>
  );
}
