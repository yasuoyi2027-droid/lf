import type { Address, PaymentData } from '@/lib/db/schema';
import type { PaymentMethod } from '@/lib/checkout/validation';

export type GatewayId = 'mercadopago' | 'appmax' | 'paradisepag' | 'atomicfypag' | 'ironpay' | 'beehive' | 'simulated';
/** Kept for older imports. */
export type ProviderName = GatewayId;
export type PaymentStatus = 'approved' | 'in_process' | 'pending' | 'rejected' | 'cancelled' | 'refunded';

export type PaymentRequest = {
  orderId: number;
  orderNumber: number;
  amountCents: number;
  method: PaymentMethod;
  description: string;
  payer: { email: string; firstName: string; lastName: string; name: string; cpf: string; phone?: string | null; address: Address; ip?: string | null };
  utm?: { source?: string; medium?: string; campaign?: string; content?: string; term?: string; src?: string; sck?: string };
  items: { id: string; title: string; quantity: number; unitPriceCents: number }[];
  card?: { token: string; installments: number; paymentMethodId: string; issuerId?: string; deviceId?: string; holderName?: string };
  idempotencyKey: string;
};

export type PaymentResult = {
  /** extra detail for the order history (admin only) */
  note?: string;
  paymentId: string | null;
  status: PaymentStatus;
  statusDetail: string | null;
  /** friendly pt-BR message for the customer */
  message: string;
  data: PaymentData;
};

/** A payment as re-fetched from the gateway API (never trust webhook bodies). */
export type RemotePayment = {
  id: string;
  status: PaymentStatus;
  refundKind?: 'refunded' | 'charged_back';
  statusDetail: string | null;
  amountCents: number;
  currency: string;
  /** our orders.id, from external_reference / code / reference_id */
  orderRef: string | null;
  method?: PaymentMethod;
  card?: { last4?: string; brand?: string; installments?: number };
};

export type WebhookInput = { url: URL; headers: Headers; rawBody: string; body: unknown };
/** eventId: the gateway's unique notification id; '' when it has none (then idempotency is keyed on the re-fetched payment state). */
export type WebhookEvent = { eventId: string; paymentId: string | null; relevant: boolean; type: string };

/** How the browser turns card data into a token, so card data never reaches our server. */
export type CardTokenization =
  | { kind: 'mercadopago'; script: string; publicKey: string }
  | { kind: 'appmax'; script: string; externalId: string }
  | { kind: 'simulated' };

export type Capabilities = {
  methods: PaymentMethod[];
  maxInstallments: number;
  /** null when the gateway can't take cards without raw card data on our server */
  cardTokenization: CardTokenization | null;
};

export interface PaymentGateway {
  id: GatewayId;
  name: string;
  /** written from the public docs, never run against the real API with real credentials */
  configured(): Promise<boolean>;
  capabilities(): Promise<Capabilities>;
  createPix(req: PaymentRequest): Promise<PaymentResult>;
  createCard(req: PaymentRequest): Promise<PaymentResult>;
  createBoleto(req: PaymentRequest): Promise<PaymentResult>;
  /** Re-fetches a payment from the gateway API (webhook bodies are never trusted). */
  getPayment(paymentId: string): Promise<RemotePayment>;
  /** Full refund. */
  refund(paymentId: string, idempotencyKey: string): Promise<void>;
  /** Cancels a pending Pix/boleto so it can no longer be paid. Best effort. */
  cancel(paymentId: string): Promise<void>;
  /** Tells the gateway where the parcel is (only the ones that have it). */
  delivery?(paymentId: string, status: 'in_transit' | 'delivered', trackingCode: string): Promise<void>;
  verifyWebhook(input: WebhookInput): Promise<boolean>;
  parseWebhook(input: WebhookInput): WebhookEvent;
  /** Authenticated cheap call for the admin "Testar conexão" button. */
  test(): Promise<{ ok: boolean; message: string }>;
}

export class PaymentError extends Error {
  constructor(message: string, public publicMessage = 'Não foi possível processar o pagamento. Tente novamente.', public status?: number) { super(message); }
}
