'use server';
// Public storefront forms. Every action: Zod validation + rate limit by IP. Never trusts the client.
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { rateLimit, ipKey } from '@/lib/rate-limit';
import { sendContactNotification } from '@/lib/email';
import { addStockAlert, parseContact } from '@/lib/stock-alerts';
import { createReview, getOrderForReview, REVIEWABLE_STATUSES } from '@/lib/reviews';

export type FormState = { ok: boolean; message: string; errors?: Record<string, string> } | null;

const fieldErrors = (e: z.ZodError) => Object.fromEntries(e.issues.map(i => [String(i.path[0] ?? ''), i.message]));
const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const TOO_MANY = { ok: false, message: 'Muitas tentativas. Tente novamente mais tarde.' };

/* ---------- newsletter ---------- */
const Email = z.email('Informe um e-mail válido.').max(200);

export async function subscribeNewsletter(_: FormState, fd: FormData): Promise<FormState> {
  if (str(fd, 'website')) return { ok: true, message: 'Obrigado! Você vai receber nossas novidades.' }; // honeypot
  const email = Email.safeParse(str(fd, 'email').toLowerCase());
  if (!email.success) return { ok: false, message: 'Informe um e-mail válido.' };
  if (!(await rateLimit(`newsletter:${await ipKey()}`, 5, 3600))) return TOO_MANY;
  await db.insert(schema.newsletterSubscribers).values({ email: email.data, source: 'home' }).onConflictDoNothing();
  return { ok: true, message: 'Obrigado! Você vai receber nossas novidades.' };
}

/* ---------- avise-me quando chegar ---------- */
export async function requestStockAlert(variantId: number, contact: string, website = ''): Promise<{ ok: boolean; message: string }> {
  const ok = { ok: true, message: 'Anotado! A gente te avisa assim que essa peça chegar.' };
  if (website) return ok; // honeypot
  const id = z.number().int().positive().safeParse(variantId);
  const c = parseContact(String(contact ?? '').slice(0, 200));
  if (!id.success || !c) return { ok: false, message: 'Digite um WhatsApp com DDD ou um e-mail válido.' };
  if (!(await rateLimit(`stock-alert:${await ipKey()}`, 15, 3600))) return TOO_MANY;
  if ((await addStockAlert(id.data, c)) === 'gone') return { ok: false, message: 'Este produto não está mais na loja.' };
  return ok;
}

/* ---------- contact ---------- */
const Contact = z.object({
  name: z.string().min(2, 'Informe seu nome.').max(120),
  email: z.email('Informe um e-mail válido.').max(200),
  phone: z.string().max(30).regex(/^[\d\s()+-]*$/, 'Telefone inválido.').optional(),
  message: z.string().min(5, 'Escreva sua mensagem.').max(4000),
});

export async function sendContact(_: FormState, fd: FormData): Promise<FormState> {
  if (str(fd, 'website')) return { ok: true, message: 'Mensagem enviada! Responderemos em breve.' };
  const parsed = Contact.safeParse({ name: str(fd, 'name'), email: str(fd, 'email').toLowerCase(), phone: str(fd, 'phone') || undefined, message: str(fd, 'message') });
  if (!parsed.success) return { ok: false, message: 'Confira os campos destacados.', errors: fieldErrors(parsed.error) };
  if (!(await rateLimit(`contact:${await ipKey()}`, 5, 3600))) return TOO_MANY;
  const msg = { ...parsed.data, phone: parsed.data.phone ?? null };
  await db.insert(schema.contactMessages).values(msg);
  try { await sendContactNotification(msg); } catch (e) { console.error('[contact] notification failed', e); }
  return { ok: true, message: 'Mensagem enviada! Responderemos em breve.' };
}

/* ---------- reviews ---------- */
const Review = z.object({
  productId: z.coerce.number().int().positive(),
  name: z.string().min(2, 'Informe seu nome.').max(80),
  email: z.email('Informe um e-mail válido.').max(200),
  rating: z.coerce.number().int().min(1, 'Escolha de 1 a 5 estrelas.').max(5, 'Escolha de 1 a 5 estrelas.'),
  title: z.string().max(120).optional(),
  body: z.string().min(10, 'Conte um pouco mais (mínimo 10 caracteres).').max(3000),
});

export async function submitReview(_: FormState, fd: FormData): Promise<FormState> {
  if (str(fd, 'website')) return { ok: true, message: 'Obrigado! Sua avaliação será publicada após a moderação.' };
  const parsed = Review.safeParse({
    productId: str(fd, 'productId'), name: str(fd, 'name'), email: str(fd, 'email').toLowerCase(), rating: str(fd, 'rating') || 0,
    title: str(fd, 'title') || undefined, body: str(fd, 'body'),
  });
  if (!parsed.success) return { ok: false, message: 'Confira os campos destacados.', errors: fieldErrors(parsed.error) };
  if (!(await rateLimit(`review:${await ipKey()}`, 5, 3600))) return TOO_MANY;
  const [p] = await db.select({ id: schema.products.id }).from(schema.products)
    .where(and(eq(schema.products.id, parsed.data.productId), eq(schema.products.status, 'active'))).limit(1);
  if (!p) return { ok: false, message: 'Produto não encontrado.' };
  await createReview({ ...parsed.data, title: parsed.data.title ?? null });
  return { ok: true, message: 'Obrigado! Sua avaliação será publicada após a moderação.' };
}

const OrderReview = z.object({
  token: z.string().min(8).max(128),
  productId: z.coerce.number().int().positive(),
  name: z.string().min(2, 'Informe seu nome.').max(80),
  rating: z.coerce.number().int().min(1, 'Escolha de 1 a 5 estrelas.').max(5),
  title: z.string().max(120).optional(),
  body: z.string().min(10, 'Conte um pouco mais (mínimo 10 caracteres).').max(3000),
});

export async function submitOrderReview(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = OrderReview.safeParse({
    token: str(fd, 'token'), productId: str(fd, 'productId'), name: str(fd, 'name'), rating: str(fd, 'rating') || 0,
    title: str(fd, 'title') || undefined, body: str(fd, 'body'),
  });
  if (!parsed.success) return { ok: false, message: 'Confira os campos destacados.', errors: fieldErrors(parsed.error) };
  if (!(await rateLimit(`review-order:${await ipKey()}`, 20, 3600))) return TOO_MANY;
  const order = await getOrderForReview(parsed.data.token);
  if (!order || !(REVIEWABLE_STATUSES as readonly string[]).includes(order.status)) return { ok: false, message: 'Pedido não encontrado ou ainda não liberado para avaliação.' };
  const item = order.items.find(i => i.productId === parsed.data.productId);
  if (!item) return { ok: false, message: 'Este produto não faz parte do pedido.' };
  if (item.reviewed) return { ok: true, message: 'Você já avaliou este produto. Obrigado!' };
  await createReview({
    productId: item.productId, name: parsed.data.name, email: order.email, rating: parsed.data.rating, title: parsed.data.title ?? null,
    body: parsed.data.body, orderId: order.id, verifiedPurchase: true,
  });
  return { ok: true, message: 'Obrigado! Sua avaliação será publicada após a moderação.' };
}
