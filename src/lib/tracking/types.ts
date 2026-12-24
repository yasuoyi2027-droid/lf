// Shared types for the conversion tracking (pixel in the browser + Conversions API on the server). Client-safe.

export const TRACK_EVENTS = ['PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout', 'AddPaymentInfo', 'Purchase'] as const;
export type TrackEvent = (typeof TRACK_EVENTS)[number];
export type Platform = 'meta' | 'tiktok' | 'google';
export const PLATFORMS: Platform[] = ['meta', 'tiktok', 'google'];

export type TrackItem = { id: string; name?: string; priceCents?: number; quantity: number };

/** Event data, same shape in the browser and on the server. */
export type TrackData = {
  valueCents?: number;
  currency?: string;
  items?: TrackItem[];
  /** Purchase: public order number (also GA4 transaction_id) */
  orderNumber?: number;
  /** AddPaymentInfo: pix | credit_card | boleto */
  paymentType?: string;
};

/** Browser context captured from cookies/headers (stored in orders.tracking for Purchase). */
export type BrowserContext = {
  consent?: 'accepted' | 'declined' | 'pending';
  fbp?: string; fbc?: string;
  ttp?: string; ttclid?: string;
  gaClientId?: string; gaSessionId?: string; gclid?: string;
  ip?: string; userAgent?: string;
  eventSourceUrl?: string; referrer?: string;
};

/** Public ids sent to the browser. NEVER tokens or secrets. */
export type PublicTrackingConfig = {
  meta: { pixelId: string } | null;
  tiktok: { pixelCode: string } | null;
  google: { ga4Id: string | null; adsId: string | null; adsPurchaseLabel: string | null } | null;
  /** pixels also run for who has not answered the cookie notice yet (TrackingOptions.pixelWhen = 'visit') */
  beforeAnswer?: boolean;
};

export type Delivery = {
  at: string;
  event: TrackEvent | 'Test';
  eventId: string;
  ok: boolean;
  /** short pt-BR message for the admin */
  message: string;
  status?: number;
  test?: boolean;
  order?: number;
  attempts?: number;
};

export const TRACK_LOG_KEY = 'admin.tracking.log' as const;
export const TRACK_OPTIONS_KEY = 'admin.tracking.options' as const;
export type TrackingOptions = {
  /** LGPD: send the server-side Purchase even when the visitor did not accept cookies (legitimate interest / contract). */
  purchaseWithoutConsent: boolean;
  /** Meta and TikTok count the purchase when the Pix is created ('pix') or only when it is paid ('paid'). Google is always 'paid' (it is the revenue report). */
  purchaseWhen: 'pix' | 'paid';
  /** LGPD: pixels start only after "Aceitar" ('accept') or with the visit, until she says "Recusar" ('visit'). The owner decides. */
  pixelWhen: 'accept' | 'visit';
};
/** The one rule for the cookie answer, for the browser and the server. A "no" is always a no. */
export const mayTrackWith = (consent: 'accepted' | 'declined' | 'pending' | null | undefined, beforeAnswer: boolean) => consent === 'accepted' || (consent !== 'declined' && beforeAnswer);
export const DEFAULT_TRACKING_OPTIONS: TrackingOptions = { purchaseWithoutConsent: true, purchaseWhen: 'pix', pixelWhen: 'accept' };

/** Platforms that count this order as a purchase now. Each one gets it once: the paid order does not repeat what the Pix already sent. */
export function purchasePlatforms(o: { paid: boolean; paymentMethod: string; hasPix: boolean }, when: TrackingOptions['purchaseWhen']): Platform[] {
  if (o.paid) return PLATFORMS;
  return when === 'pix' && o.paymentMethod === 'pix' && o.hasPix ? ['meta', 'tiktok'] : [];
}

export const purchaseEventId = (orderNumber: number) => `order_${orderNumber}_purchase`;

/** Plain customer data (server-side only, hashed before leaving the server). */
export type Customer = {
  email?: string | null; phone?: string | null; name?: string | null;
  city?: string | null; state?: string | null; zip?: string | null; country?: string | null;
  externalId?: string | null; street?: string | null;
};

/** One event to send from the server. */
export type ServerEvent = {
  event: TrackEvent;
  eventId: string;
  /** unix seconds */
  eventTime: number;
  data: TrackData;
  ctx: BrowserContext;
  customer?: Customer;
};

export type SendResult = { ok: boolean; skipped?: boolean; status?: number; message: string; attempts?: number };
