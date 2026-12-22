// Checkout validation shared by the browser (forms) and the server (route handlers).
// No server-only imports here.
import { z } from 'zod';

export const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'] as const;
export const PAYMENT_METHODS = ['pix', 'credit_card', 'boleto'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const onlyDigits = (s: string | null | undefined) => String(s ?? '').replace(/\D/g, '');

/** Validates a CPF including both check digits. */
export function isValidCpf(input: string): boolean {
  const cpf = onlyDigits(input);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digit = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
}

export const maskCpfInput = (v: string) => onlyDigits(v).slice(0, 11)
  .replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
export const maskCep = (v: string) => onlyDigits(v).slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');
export function maskPhone(v: string) {
  const d = onlyDigits(v).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

const digits = (min: number, max: number, msg: string) =>
  z.string().transform(onlyDigits).refine(s => s.length >= min && s.length <= max, msg);

export const CartItemsSchema = z.array(z.object({
  variantId: z.number().int().positive(),
  quantity: z.number().int().min(1).max(99),
  priceCents: z.number().int().nonnegative().optional(), // what the client displayed (validate-cart only, to warn on changes)
})).max(50);

export const BumpsSchema = z.array(z.object({ id: z.string().min(1).max(40), variantId: z.number().int().positive() })).max(5);

export const CouponCodeSchema = z.string().trim().max(40).transform(s => s.toUpperCase().replace(/\s+/g, ''));

export const CustomerSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('E-mail inválido').max(200)),
  name: z.string().trim().min(3, 'Digite seu nome completo').max(120)
    .refine(s => s.split(/\s+/).filter(Boolean).length >= 2, 'Digite nome e sobrenome'),
  phone: digits(10, 11, 'Celular inválido'),
  cpf: z.string().transform(onlyDigits).refine(isValidCpf, 'CPF inválido'),
  acceptsMarketing: z.boolean().default(false),
});

export const AddressSchema = z.object({
  cep: digits(8, 8, 'CEP inválido'),
  street: z.string().trim().min(2, 'Informe a rua').max(200),
  number: z.string().trim().min(1, 'Informe o número').max(20),
  complement: z.string().trim().max(100).optional().default(''),
  district: z.string().trim().min(1, 'Informe o bairro').max(120),
  city: z.string().trim().min(2, 'Informe a cidade').max(120),
  state: z.enum(UFS, 'UF inválida'),
});

export const PaymentInputSchema = z.discriminatedUnion('method', [
  z.object({ method: z.literal('pix') }),
  z.object({ method: z.literal('boleto') }),
  z.object({
    method: z.literal('credit_card'),
    token: z.string().min(4).max(500), // card token from the gateway's browser SDK (MercadoPago.js / Appmax JS; "sim_<last4>" in simulated mode)
    installments: z.number().int().min(1).max(12),
    paymentMethodId: z.string().max(40).default(''),
    issuerId: z.string().max(40).optional(),
    deviceId: z.string().max(200).optional(),
    /** gateway that tokenized the card (a token only works at that gateway) */
    gateway: z.enum(['mercadopago', 'appmax', 'simulated']).optional(),
    holderName: z.string().trim().max(120).optional(),
  }),
]);
export type PaymentInput = z.infer<typeof PaymentInputSchema>;

export const CreateOrderSchema = z.object({
  items: CartItemsSchema.min(1, 'Seu carrinho está vazio'),
  bumps: BumpsSchema.default([]),
  couponCode: CouponCodeSchema.optional().nullable(),
  customer: CustomerSchema,
  address: AddressSchema,
  shippingId: z.string().min(1, 'Escolha o frete').max(80),
  payment: PaymentInputSchema,
  expectedTotalCents: z.number().int().nonnegative().optional(),
  note: z.string().trim().max(500).optional(),
  /** random id of this checkout attempt: a repeated "Finalizar pedido" returns the same order instead of creating another */
  attemptKey: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/).optional(),
});
export type CreateOrderInput = z.infer<typeof CreateOrderSchema>;

/** First Zod error message, for friendly API errors. */
export function firstIssue(err: z.ZodError): string {
  const i = err.issues[0];
  if (!i) return 'Dados inválidos';
  // Zod's built-in messages are in English ("Too small: expected…"): only our own pt-BR messages reach the customer
  return /^(Too (small|big)|Invalid|Expected|Required|Unrecognized)|expected /i.test(i.message) ? 'Dados inválidos. Recarregue a página e tente de novo.' : i.message;
}
