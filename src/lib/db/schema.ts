// Database schema (Drizzle + Postgres). Shared by storefront, admin and checkout.
// Money is always stored in integer cents (BRL). Never floats.
import {
  pgTable, serial, integer, text, boolean, timestamp, jsonb, uuid, primaryKey, index, uniqueIndex, bigserial, bigint, varchar, pgSequence,
} from 'drizzle-orm/pg-core';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

/* ---------------- store configuration ---------------- */

// Key/value settings (store identity, theme, menus, contact, pixels, shipping origin…). See src/lib/settings.ts for keys and defaults.
export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedAt: updatedAt(),
});

/* ---------------- admin auth ---------------- */

export const adminUsers = pgTable('admin_users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['owner', 'staff', 'support'] }).notNull().default('staff'), // support = only the live chat (Atendimento)
  createdAt: createdAt(),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  // Two-step login (TOTP, RFC 6238). Secret is encrypt()-ed; recovery codes are sha256 hashes (single use).
  totpSecretEncrypted: text('totp_secret_encrypted'),
  totpEnabledAt: timestamp('totp_enabled_at', { withTimezone: true }),
  totpLastStep: bigint('totp_last_step', { mode: 'number' }),
  recoveryCodes: jsonb('recovery_codes').$type<string[]>(),
  // live chat: "Estou atendendo" switch + last sign of life of an open admin tab (the store shows "online" from these two)
  chatAvailable: boolean('chat_available').notNull().default(false),
  chatSeenAt: timestamp('chat_seen_at', { withTimezone: true }),
});

// Server-side sessions; the cookie holds a random token, the DB holds its SHA-256 hash.
export const adminSessions = pgTable('admin_sessions', {
  id: text('id').primaryKey(), // sha256(token)
  userId: uuid('user_id').notNull().references(() => adminUsers.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  ip: text('ip'),
  userAgent: text('user_agent'),
  // true once the second step was passed (or the user has no 2FA and is not required to). Old sessions default to false.
  mfaVerified: boolean('mfa_verified').notNull().default(false),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(), // a session left alone for a day ends
  createdAt: createdAt(),
});

// What happened in the panel that matters for security (logins, users, keys, exports). See src/lib/security-kinds.ts.
export const securityLog = pgTable('security_log', {
  id: serial('id').primaryKey(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  kind: text('kind').notNull(),
  userId: uuid('user_id').references(() => adminUsers.id, { onDelete: 'set null' }),
  who: text('who').notNull(), // name or e-mail, kept even after the user is deleted
  detail: text('detail'),
  ip: text('ip'),
  userAgent: text('user_agent'),
}, t => [index('security_log_at_idx').on(t.at), index('security_log_user_idx').on(t.userId, t.kind)]);

// Fixed-window rate limiting (login, checkout, contact form, reviews…).
export const rateLimits = pgTable('rate_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull().default(0),
  windowStart: timestamp('window_start', { withTimezone: true }).notNull().defaultNow(),
});

/* ---------------- catalog ---------------- */

export const collections = pgTable('collections', {
  id: serial('id').primaryKey(),
  handle: text('handle').notNull().unique(),
  title: text('title').notNull(),
  descriptionHtml: text('description_html'),
  parentId: integer('parent_id'),
  imageUrl: text('image_url'),
  // wide banner on top of the collection page (computer / phone) and where it leads
  bannerUrl: text('banner_url'),
  bannerMobileUrl: text('banner_mobile_url'),
  bannerLink: text('banner_link'),
  seoTitle: text('seo_title'),
  seoDescription: text('seo_description'),
  defaultSort: text('default_sort').notNull().default('created-descending'),
  position: integer('position').notNull().default(0),
  isVisible: boolean('is_visible').notNull().default(true),
  sourceId: text('source_id'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  handle: text('handle').notNull().unique(),
  title: text('title').notNull(),
  descriptionHtml: text('description_html'),
  vendor: text('vendor'),
  tags: text('tags').array().notNull().default([]),
  status: text('status', { enum: ['active', 'draft', 'archived'] }).notNull().default('active'),
  seoTitle: text('seo_title'),
  seoDescription: text('seo_description'),
  weightGrams: integer('weight_grams'),
  // dimensions used for shipping quotes (cm)
  heightCm: integer('height_cm'),
  widthCm: integer('width_cm'),
  lengthCm: integer('length_cm'),
  position: integer('position').notNull().default(0), // catalog order ("Mais novo" = position asc)
  sourceId: text('source_id'),
  sourceUrl: text('source_url'),
  /** short clip shown in the photo gallery (file in our storage or a YouTube link) */
  videoUrl: text('video_url'),
  /** "Compre o look": products that go with this one, chosen in the admin */
  lookIds: integer('look_ids').array().notNull().default([]),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('products_status_idx').on(t.status)]);

// Option definitions, e.g. { name: "Tam", values: ["P","M","G"] }, { name: "Cor", values: [...] }
export const productOptions = pgTable('product_options', {
  id: serial('id').primaryKey(),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  values: text('values').array().notNull(),
  position: integer('position').notNull().default(0),
});

export const productImages = pgTable('product_images', {
  id: serial('id').primaryKey(),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  url: text('url').notNull(), // "/products/<handle>/01.webp" (public/) or a Vercel Blob URL
  alt: text('alt'),
  width: integer('width'),
  height: integer('height'),
  position: integer('position').notNull().default(0),
}, t => [index('product_images_product_idx').on(t.productId)]);

export const productVariants = pgTable('product_variants', {
  id: serial('id').primaryKey(),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  sku: text('sku'),
  optionValues: text('option_values').array().notNull(), // same order as product_options.position
  priceCents: integer('price_cents').notNull(),
  compareAtCents: integer('compare_at_cents'),
  stock: integer('stock').notNull().default(0),
  trackStock: boolean('track_stock').notNull().default(true),
  weightGrams: integer('weight_grams'),
  imagePosition: integer('image_position'), // 1-based position in product_images
  position: integer('position').notNull().default(0),
  sourceId: text('source_id'),
}, t => [index('product_variants_product_idx').on(t.productId)]);

export const productCollections = pgTable('product_collections', {
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  collectionId: integer('collection_id').notNull().references(() => collections.id, { onDelete: 'cascade' }),
  position: integer('position').notNull().default(0),
}, t => [primaryKey({ columns: [t.productId, t.collectionId] })]);

/* ---------------- storefront content ---------------- */

export const banners = pgTable('banners', {
  id: serial('id').primaryKey(),
  imageUrl: text('image_url').notNull(),
  device: text('device', { enum: ['desktop', 'mobile'] }).notNull(),
  link: text('link'),
  alt: text('alt'),
  width: integer('width'),
  height: integer('height'),
  position: integer('position').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
});

// Home product carousels ("Destaques da Semana", "Lançamentos", "Promoções"…). Admin picks the products.
export const homeSections = pgTable('home_sections', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  productIds: integer('product_ids').array().notNull().default([]),
  position: integer('position').notNull().default(0),
  isVisible: boolean('is_visible').notNull().default(true),
});

export const pages = pgTable('pages', {
  id: serial('id').primaryKey(),
  handle: text('handle').notNull().unique(),
  title: text('title').notNull(),
  bodyHtml: text('body_html').notNull().default(''),
  seoTitle: text('seo_title'),
  seoDescription: text('seo_description'),
  isVisible: boolean('is_visible').notNull().default(true),
  updatedAt: updatedAt(),
});

/* ---------------- customers & orders ---------------- */

export const customers = pgTable('customers', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  name: text('name'),
  phone: text('phone'),
  cpfEncrypted: text('cpf_encrypted'), // AES-256-GCM, see src/lib/crypto.ts
  acceptsMarketing: boolean('accepts_marketing').notNull().default(false),
  favoriteIds: integer('favorite_ids').array().notNull().default([]),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  createdAt: createdAt(),
});

// "Minha conta": no password, a 6-digit code goes to the e-mail (src/lib/customer-auth.ts). Only hashes are stored.
export const customerCodes = pgTable('customer_codes', {
  email: text('email').primaryKey(),
  codeHash: text('code_hash').notNull(),
  attempts: integer('attempts').notNull().default(0),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});
export const customerSessions = pgTable('customer_sessions', {
  id: text('id').primaryKey(), // sha256(token)
  customerId: uuid('customer_id').notNull().references(() => customers.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: createdAt(),
}, t => [index('customer_sessions_customer_idx').on(t.customerId)]);

export type Address = {
  name: string; cep: string; street: string; number: string; complement?: string;
  district: string; city: string; state: string; phone?: string;
};
export type ShippingChoice = { provider: 'melhorenvio' | 'manual' | 'pickup'; serviceId: string; carrier: string; name: string; priceCents: number; days: number | null };
export type PaymentData = {
  installments?: number; cardBrand?: string; cardLast4?: string;
  pixQrCode?: string; pixQrCodeBase64?: string; pixExpiresAt?: string;
  boletoUrl?: string; boletoBarcode?: string; boletoExpiresAt?: string;
  statusDetail?: string;
  /** the gateway's own number of the payment `ref`, when it is not the payment id (ParadisePag and AtomicfyPag refunds) */
  providerTx?: { ref: string; id: string };
};

// Public order numbers: nextval('order_number_seq') -> 1001, 1002…
export const orderNumberSeq = pgSequence('order_number_seq', { startWith: 1001, minValue: 1001 });

export type OrderDiscount = { kind: 'promo' | 'goal' | 'coupon'; id?: number; label: string; cents: number };

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  number: integer('number').notNull().unique(), // public order number (starts at 1001)
  publicToken: text('public_token').notNull().unique(), // random; used in /pedido/<token> status page and review links
  customerId: uuid('customer_id').references(() => customers.id),
  /** 1-click purchase made on the thank-you page of this order: it ships in the same box */
  parentOrderId: integer('parent_order_id'),
  email: text('email').notNull(),
  name: text('name').notNull(),
  phone: text('phone'),
  cpfEncrypted: text('cpf_encrypted'),
  shippingAddress: jsonb('shipping_address').$type<Address>().notNull(),
  status: text('status', { enum: ['pending', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'] }).notNull().default('pending'),
  paymentStatus: text('payment_status', { enum: ['pending', 'in_process', 'approved', 'rejected', 'cancelled', 'refunded', 'expired'] }).notNull().default('pending'),
  paymentMethod: text('payment_method', { enum: ['pix', 'credit_card', 'boleto'] }).notNull(),
  paymentProvider: text('payment_provider').notNull().default('mercadopago'), // 'mercadopago' | 'simulated' (dev only)
  paymentId: text('payment_id'),
  paymentData: jsonb('payment_data').$type<PaymentData>().notNull().default({}),
  subtotalCents: integer('subtotal_cents').notNull(),
  discountCents: integer('discount_cents').notNull().default(0),
  shippingCents: integer('shipping_cents').notNull().default(0),
  totalCents: integer('total_cents').notNull(),
  couponCode: text('coupon_code'),
  /** what made up discountCents, for the order page, the admin and the reports */
  discounts: jsonb('discounts').$type<OrderDiscount[]>().notNull().default([]),
  shipping: jsonb('shipping').$type<ShippingChoice>(),
  trackingCode: text('tracking_code'),
  trackingUrl: text('tracking_url'),
  shippingLabelId: text('shipping_label_id'),
  stockReserved: boolean('stock_reserved').notNull().default(false),
  customerNote: text('customer_note'),
  adminNote: text('admin_note'),
  // marketing attribution for the conversion test (utm_* captured on first visit)
  utm: jsonb('utm').$type<import('../analytics').Utm>().notNull().default({}),
  sessionId: text('session_id'),
  // Browser context captured at checkout for server-side conversion APIs (Meta CAPI, TikTok Events API, Google).
  // { fbp, fbc, ttp, gaClientId, ip, userAgent, eventSourceUrl, consent } — see src/lib/tracking/.
  tracking: jsonb('tracking').$type<Record<string, string | boolean | undefined>>().notNull().default({}),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  shippedAt: timestamp('shipped_at', { withTimezone: true }),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
}, t => [index('orders_status_idx').on(t.status), index('orders_created_idx').on(t.createdAt), index('orders_email_idx').on(t.email), index('orders_parent_idx').on(t.parentOrderId)]);

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
  variantId: integer('variant_id').references(() => productVariants.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  variantTitle: text('variant_title'),
  sku: text('sku'),
  imageUrl: text('image_url'),
  priceCents: integer('price_cents').notNull(),
  quantity: integer('quantity').notNull(),
  offer: text('offer'), // 'bump:<id>' added by the checkout offer, 'upsell:<id>' bought with 1 click on the thank-you page
}, t => [index('order_items_order_idx').on(t.orderId)]);

// Timeline of everything that happened to an order (status changes, webhooks, emails sent, admin actions).
export const orderEvents = pgTable('order_events', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  type: text('type').notNull(), // 'created' | 'payment' | 'status' | 'email' | 'tracking' | 'note' | 'stock'
  message: text('message').notNull(),
  data: jsonb('data'),
  actor: text('actor'), // admin email, 'system', 'webhook'
  createdAt: createdAt(),
}, t => [index('order_events_order_idx').on(t.orderId)]);

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // stored uppercase
  type: text('type', { enum: ['percent', 'fixed', 'free_shipping'] }).notNull(),
  value: integer('value').notNull().default(0), // percent (0-100) or cents
  minSubtotalCents: integer('min_subtotal_cents').notNull().default(0),
  maxUses: integer('max_uses'),
  usedCount: integer('used_count').notNull().default(0),
  startsAt: timestamp('starts_at', { withTimezone: true }),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  isActive: boolean('is_active').notNull().default(true),
  /** set on the single-use coupon created for a paid order (thank-you page); null = made by hand in Descontos */
  orderId: integer('order_id').unique().references(() => orders.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
});

// "Leve 3 por R$99,90" and friends (Ofertas > Promoções). Calculated in src/lib/offers/engine.ts.
export const promotions = pgTable('promotions', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(), // what the customer reads: "Leve 3 por R$99,90"
  kind: text('kind', { enum: ['bundle_price', 'percent', 'pay_less'] }).notNull(),
  qty: integer('qty').notNull(), // pieces needed
  value: integer('value').notNull(), // bundle_price: cents for the set; percent: 1-90; pay_less: how many pieces are paid
  scope: text('scope', { enum: ['all', 'collections', 'products'] }).notNull().default('all'),
  collectionIds: integer('collection_ids').array().notNull().default([]),
  productIds: integer('product_ids').array().notNull().default([]),
  maxTimes: integer('max_times'), // sets per order; null = no limit
  bannerUrl: text('banner_url'),
  bannerMobileUrl: text('banner_mobile_url'),
  startsAt: timestamp('starts_at', { withTimezone: true }),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// Checkouts that stopped after the contact step (src/lib/carts.ts). A normal purchase deletes its row; only carts that
// were contacted before the purchase stay, as 'recovered'. Purged after 90 days (runRetention). Never holds the CPF.
export type SavedCartItem = { variantId: number; quantity: number; productId: number; title: string; variantTitle: string; imageUrl: string | null; priceCents: number };
export const abandonedCarts = pgTable('abandoned_carts', {
  id: serial('id').primaryKey(),
  token: text('token').notNull().unique(), // random; /carrinho/<token>/ puts the products back in the cart (no personal data there)
  sessionId: text('session_id'),
  email: text('email').notNull(),
  name: text('name').notNull(),
  phone: text('phone'),
  acceptsMarketing: boolean('accepts_marketing').notNull().default(false),
  items: jsonb('items').$type<SavedCartItem[]>().notNull(),
  subtotalCents: integer('subtotal_cents').notNull(),
  status: text('status', { enum: ['open', 'recovered', 'archived'] }).notNull().default('open'),
  orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
  contactedAt: timestamp('contacted_at', { withTimezone: true }), // the store clicked "Chamar no WhatsApp"
  emailSentAt: timestamp('email_sent_at', { withTimezone: true }), // automatic reminder (only with acceptsMarketing)
  openedAt: timestamp('opened_at', { withTimezone: true }), // the customer opened the link
  utm: jsonb('utm').$type<import('../analytics').Utm>().notNull().default({}),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('abandoned_carts_status_idx').on(t.status, t.updatedAt), index('abandoned_carts_email_idx').on(t.email), index('abandoned_carts_session_idx').on(t.sessionId)]);

// "Avise-me quando chegar" (src/lib/stock-alerts.ts)
export const stockAlerts = pgTable('stock_alerts', {
  id: serial('id').primaryKey(),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  variantId: integer('variant_id').notNull().references(() => productVariants.id, { onDelete: 'cascade' }),
  channel: text('channel', { enum: ['email', 'whatsapp'] }).notNull(),
  contact: text('contact').notNull(), // e-mail (lower case) or phone digits
  notifiedAt: timestamp('notified_at', { withTimezone: true }),
  createdAt: createdAt(),
}, t => [uniqueIndex('stock_alerts_variant_contact_uq').on(t.variantId, t.contact), index('stock_alerts_product_idx').on(t.productId)]);

/* ---------------- reviews, leads, contact ---------------- */

export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  productId: integer('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  email: text('email'),
  rating: integer('rating').notNull(), // 1..5
  title: text('title'),
  body: text('body').notNull(),
  photoUrls: text('photo_urls').array().notNull().default([]),
  status: text('status', { enum: ['pending', 'approved', 'rejected'] }).notNull().default('pending'),
  verifiedPurchase: boolean('verified_purchase').notNull().default(false),
  adminReply: text('admin_reply'),
  /** where an imported review came from ("Shopee", "Fornecedor"); null = written on this store. Always shown to the customer */
  source: text('source'),
  createdAt: createdAt(),
}, t => [index('reviews_product_idx').on(t.productId, t.status)]);

export const newsletterSubscribers = pgTable('newsletter_subscribers', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  source: text('source'),
  createdAt: createdAt(),
});

export const contactMessages = pgTable('contact_messages', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  message: text('message').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: createdAt(),
});

/* ---------------- live chat (src/lib/chat.ts) ---------------- */

export const chats = pgTable('chats', {
  id: serial('id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(), // sha256 of the lf_chat cookie
  name: text('name').notNull(),
  email: text('email'),
  phone: text('phone'),
  /** set only when she was logged in: her orders may be shown to the attendant as really hers */
  customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
  sessionId: text('session_id'),
  page: text('page'), // last store page she was on
  status: text('status', { enum: ['open', 'closed'] }).notNull().default('open'),
  assignedTo: uuid('assigned_to').references(() => adminUsers.id, { onDelete: 'set null' }),
  unreadStore: integer('unread_store').notNull().default(0),
  unreadCustomer: integer('unread_customer').notNull().default(0),
  lastMessageAt: timestamp('last_message_at', { withTimezone: true }).notNull().defaultNow(),
  customerSeenAt: timestamp('customer_seen_at', { withTimezone: true }),
  customerTypingAt: timestamp('customer_typing_at', { withTimezone: true }),
  storeTypingAt: timestamp('store_typing_at', { withTimezone: true }),
  emailedAt: timestamp('emailed_at', { withTimezone: true }), // "você recebeu uma resposta" (one per absence)
  createdAt: createdAt(),
}, t => [index('chats_status_idx').on(t.status, t.lastMessageAt)]);

export const chatMessages = pgTable('chat_messages', {
  id: serial('id').primaryKey(),
  chatId: integer('chat_id').notNull().references(() => chats.id, { onDelete: 'cascade' }),
  sender: text('sender', { enum: ['customer', 'store', 'system'] }).notNull(),
  authorName: text('author_name'), // attendant's first name
  body: text('body').notNull(),
  productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }), // product card sent by the attendant
  createdAt: createdAt(),
}, t => [index('chat_messages_chat_idx').on(t.chatId, t.id)]);

/* ---------------- exchanges and returns (src/lib/exchanges.ts) ---------------- */

export type ExchangeItem = { orderItemId: number; title: string; variantTitle: string | null; imageUrl: string | null; quantity: number; priceCents: number; variantId: number | null;
  /** size/colour she wants instead (only kind 'exchange') */
  wantVariantId?: number | null; wantTitle?: string | null };
export const exchanges = pgTable('exchanges', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: ['exchange', 'return', 'defect'] }).notNull(),
  items: jsonb('items').$type<ExchangeItem[]>().notNull(),
  message: text('message'),
  status: text('status', { enum: ['requested', 'approved', 'received', 'done', 'refused', 'cancelled'] }).notNull().default('requested'),
  /** what the store answered; the customer reads it */
  reply: text('reply'),
  postingCode: text('posting_code'), // Correios reverse logistics authorization
  /** the wanted sizes were taken from the stock on approval */
  reserved: boolean('reserved').notNull().default(false),
  handledBy: text('handled_by'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('exchanges_order_idx').on(t.orderId), index('exchanges_status_idx').on(t.status)]);

/* ---------------- analytics (first-party, for the conversion-rate test) ---------------- */

export const analyticsEvents = pgTable('analytics_events', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  type: varchar('type', { length: 32 }).notNull(), // page_view | product_view | add_to_cart | begin_checkout | purchase
  sessionId: text('session_id').notNull(), // random anonymous id (cookie), no personal data
  path: text('path'),
  productId: integer('product_id'),
  orderId: integer('order_id'),
  valueCents: integer('value_cents'),
  utmSource: text('utm_source'),
  utmMedium: text('utm_medium'),
  utmCampaign: text('utm_campaign'),
  referrer: text('referrer'),
  device: varchar('device', { length: 16 }), // mobile | desktop
  createdAt: createdAt(),
}, t => [index('analytics_type_created_idx').on(t.type, t.createdAt), index('analytics_session_idx').on(t.sessionId)]);

// Who is on the site right now (one row per browser, refreshed every 30 s while the page is on screen). No personal data.
export const presence = pgTable('presence', {
  sessionId: varchar('session_id', { length: 64 }).primaryKey(),
  area: varchar('area', { length: 10 }).notNull(), // store | checkout | order (Pix / order page)
  path: text('path'),
  seenAt: timestamp('seen_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [index('presence_seen_idx').on(t.seenAt)]);

/* ---------------- integrations ---------------- */

// Idempotency log for incoming webhooks (Mercado Pago, Melhor Envio).
export const webhookEvents = pgTable('webhook_events', {
  id: serial('id').primaryKey(),
  provider: text('provider').notNull(),
  eventId: text('event_id').notNull(),
  payload: jsonb('payload').notNull(),
  processedAt: timestamp('processed_at', { withTimezone: true }),
  error: text('error'),
  createdAt: createdAt(),
}, t => [uniqueIndex('webhook_events_provider_event_uq').on(t.provider, t.eventId)]);
