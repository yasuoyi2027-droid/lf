import type { Metadata } from 'next';
import { getSettings, payableMethods } from '@/lib/settings';
import { paymentSetup } from '@/lib/payments';
import { HomeSections } from '@/components/store/sections/HomeSections';
import { getStoreTheme } from '@/lib/theme/store';
import { currentCustomer } from '@/lib/customer-auth';
import { bumpViews, demoCart } from '@/lib/offers';
import CheckoutClient, { type CheckoutTexts } from '@/components/checkout/CheckoutClient';

export const metadata: Metadata = { title: 'Finalizar compra' };

export default async function CheckoutPage() {
  const { payments, shipping, contact } = await getSettings();
  const [setup, bumps, { doc, preview }, me] = await Promise.all([paymentSetup(), bumpViews(), getStoreTheme(), currentCustomer()]);
  const demo = preview ? await demoCart() : undefined;
  const area = (k: 'checkout.top' | 'checkout.bottom') => (doc.areas[k].some(x => x.visible) ? <HomeSections sections={doc.areas[k]} preview={preview} compact /> : undefined);
  const methods = payableMethods(payments).filter(m => setup.methods.includes(m));
  const page = (
    <CheckoutClient
      top={area('checkout.top')} bottom={area('checkout.bottom')}
      config={{
        me: me && !preview ? { email: me.email, name: me.name ?? '', phone: me.phone?.replace(/^55(?=\d{10,11}$)/, '') ?? '' } : null,
        bumps, texts: doc.templates.checkout as CheckoutTexts, demo,
        methods, cardUnavailable: payments.methods.includes('credit_card') && !methods.includes('credit_card'),
        pixDiscountPercent: methods.includes('pix') ? payments.pixDiscountPercent : 0,
        freeShippingMinCents: shipping.freeShippingMinCents,
        card: methods.includes('credit_card') ? setup.card : null, // public key / external id only, never a secret
        whatsapp: contact.whatsapp,
        maxInstallments: methods.includes('credit_card') ? Math.min(payments.maxInstallments, setup.cardMaxInstallments) : 1,
        minInstallmentCents: payments.minInstallmentCents,
      }}
    />
  );
  return preview ? <div data-section-id="checkout" data-section-label="Finalizar compra">{page}</div> : page;
}
