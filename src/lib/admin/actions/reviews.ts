'use server';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { shortName } from '@/lib/reviews-import';
import { adminAction, fail } from '../action';

const ids = z.array(z.number().int().positive()).min(1).max(500);

export async function setReviewStatusAction(reviewIds: number[], status: 'approved' | 'rejected' | 'pending') {
  return adminAction(async () => {
    const s = z.enum(['approved', 'rejected', 'pending']).parse(status);
    await db.update(schema.reviews).set({ status: s }).where(inArray(schema.reviews.id, ids.parse(reviewIds)));
  }, { message: status === 'approved' ? 'Avaliação aprovada: já aparece na loja.' : status === 'rejected' ? 'Avaliação rejeitada.' : 'Avaliação voltou para pendentes.' });
}

export async function replyReviewAction(id: number, reply: string) {
  return adminAction(async () => {
    const text = z.string().trim().max(2000).parse(reply);
    await db.update(schema.reviews).set({ adminReply: text || null }).where(eq(schema.reviews.id, z.number().int().positive().parse(id)));
  }, { message: reply.trim() ? 'Resposta publicada.' : 'Resposta removida.' });
}

export async function deleteReviewsAction(reviewIds: number[]) {
  return adminAction(async () => {
    await db.delete(schema.reviews).where(inArray(schema.reviews.id, ids.parse(reviewIds)));
  }, { message: 'Avaliação excluída.' });
}

const importSchema = z.object({
  source: z.string().trim().min(2, 'Diga de onde vieram as avaliações.').max(40),
  productId: z.number().int().positive().nullable(),
  rows: z.array(z.object({
    rating: z.number().int().min(1).max(5), name: z.string().trim().max(60), title: z.string().trim().max(120).nullable(), body: z.string().trim().min(2).max(3000),
    date: z.iso.datetime().nullable(), photoUrls: z.array(z.string().max(1000)).max(4), productRef: z.string().max(500).nullable(),
  })).min(1).max(3000, 'Importe até 3.000 por vez.'),
});
const foldText = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Reviews from the supplier or a marketplace: always with their origin, never "compra verificada", waiting for approval. */
export async function importReviewsAction(input: z.input<typeof importSchema>) {
  return adminAction(async () => {
    const d = importSchema.parse(input);
    const products = await db.select({ id: schema.products.id, handle: schema.products.handle, title: schema.products.title }).from(schema.products);
    const byRef = new Map(products.flatMap(p => [[foldText(p.handle), p.id], [foldText(p.title), p.id]] as const));
    // the column can bring the name, the handle or the page address
    const find = (ref: string | null) => (ref ? byRef.get(foldText(ref)) ?? byRef.get(foldText(ref.replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop() ?? '')) ?? null : null);
    if (d.productId && !products.some(p => p.id === d.productId)) fail('Escolha a peça de novo.');
    const rows = d.rows.map(r => ({ r, productId: d.productId ?? find(r.productRef) }));
    const ok = rows.flatMap(x => (x.productId ? [{ r: x.r, productId: x.productId }] : []));
    if (!ok.length) fail('Não achamos na loja nenhuma peça dessa tabela. Escolha a peça na lista.');
    const pids = [...new Set(ok.map(x => x.productId))];
    const have = new Set((await db.select({ p: schema.reviews.productId, n: schema.reviews.name, b: schema.reviews.body }).from(schema.reviews).where(inArray(schema.reviews.productId, pids))).map(x => `${x.p}|${foldText(x.n)}|${foldText(x.b)}`));
    const fresh = ok.filter(({ r, productId }) => { const k = `${productId}|${foldText(shortName(r.name))}|${foldText(r.body)}`; if (have.has(k)) return false; have.add(k); return true; });
    // photos on someone else's server are not copied: the store only shows images it hosts
    for (let i = 0; i < fresh.length; i += 500) await db.insert(schema.reviews).values(fresh.slice(i, i + 500).map(({ r, productId }) => ({
      productId, name: shortName(r.name), rating: r.rating, title: r.title, body: r.body, source: d.source, status: 'pending' as const, verifiedPurchase: false, ...(r.date ? { createdAt: new Date(r.date) } : {}),
    })));
    return { added: fresh.length, repeated: ok.length - fresh.length, noProduct: rows.length - ok.length };
  }, { message: 'Avaliações importadas.' });
}

/** Approves every pending review (an import can bring more than one page of them). */
export async function approvePendingAction(productId: number | null) {
  return adminAction<number>(async () => {
    const p = productId == null ? undefined : eq(schema.reviews.productId, z.number().int().positive().parse(productId));
    return (await db.update(schema.reviews).set({ status: 'approved' }).where(and(eq(schema.reviews.status, 'pending'), p)).returning({ id: schema.reviews.id })).length;
  }, { message: 'Aprovadas! Já aparecem na loja.' });
}
