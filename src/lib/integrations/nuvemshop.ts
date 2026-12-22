import 'server-only';
// Shared stock with the Nuvemshop store (same physical pieces sold in two stores). Written from the public docs
// (https://tiendanube.github.io/api-documentation, version 2025-03), so it is marked Beta until it runs with a real token.
//   pull: stock here = stock there - pieces of orders of THIS store that Nuvemshop does not know about yet
//   push (optional, "Dar baixa lá também"): a paid order here takes the pieces out of the stock there; a cancel gives them back
// Variants are matched by product_variants.source_id (the Nuvemshop variant id saved by the import). Prices are never touched.
import { after } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { apiOverride } from '@/lib/env';
import { queueBackInStock } from '@/lib/stock-alerts';
import { isTrue, loadIntegration } from './config';

const VERSION = '2025-03';
const STATE_KEY = 'nuvemshop.state';
const FRESH_MINUTES = 10;

type RemoteVariant = { id: number; stock: number | null; stock_management?: boolean };
type RemoteProduct = { id: number; variants?: RemoteVariant[] };
export type NuvemshopState = { lastSyncAt?: string; lastOkAt?: string; lastError?: string | null; changed?: number; matched?: number; missing?: number; pushSince?: string };

export async function nuvemshopState(): Promise<NuvemshopState> {
  const [r] = await db.select({ v: schema.settings.value }).from(schema.settings).where(eq(schema.settings.key, STATE_KEY)).limit(1);
  return (r?.v as NuvemshopState) ?? {};
}
async function saveState(patch: NuvemshopState) {
  const p = JSON.stringify(patch);
  await db.execute(sql`insert into settings (key, value) values (${STATE_KEY}, ${p}::jsonb)
    on conflict (key) do update set value = settings.value || ${p}::jsonb, updated_at = now()`);
}

async function config() {
  const c = await loadIntegration('nuvemshop');
  return c.configured ? { storeId: c.values.storeId.replace(/\D/g, ''), token: c.values.accessToken, push: isTrue(c.values.pushSales) } : null;
}
type Cfg = NonNullable<Awaited<ReturnType<typeof config>>>;

class NuvemshopError extends Error { constructor(message: string, public status?: number) { super(message); } }

async function call<T>(cfg: Cfg, path: string, init: { method?: string; body?: unknown; timeoutMs?: number } = {}): Promise<{ data: T; headers: Headers }> {
  const base = apiOverride(process.env.NUVEMSHOP_API_BASE, 'https://api.nuvemshop.com.br');
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${base}/${VERSION}/${cfg.storeId}${path}`, {
      method: init.method ?? 'GET', cache: 'no-store', signal: AbortSignal.timeout(init.timeoutMs ?? 15_000),
      headers: {
        Authorization: `Bearer ${cfg.token}`, 'User-Agent': 'Loja propria (sincronizacao de estoque)',
        ...(init.body !== undefined ? { 'Content-Type': 'application/json; charset=utf-8' } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    if (res.status === 429 && attempt < 2) { await new Promise(r => setTimeout(r, Math.min(5000, Number(res.headers.get('x-rate-limit-reset')) || 1500))); continue; }
    if (res.ok) return { data: (await res.json()) as T, headers: res.headers };
    const why = res.status === 401 || res.status === 403 ? 'A Nuvemshop recusou o token. Gere outro com permissão de produtos (write_products).'
      : res.status === 404 ? 'Não encontrado na Nuvemshop.' : res.status === 402 ? 'A loja na Nuvemshop está com pagamento pendente ou suspensa.' : `A Nuvemshop respondeu erro ${res.status}.`;
    throw new NuvemshopError(why, res.status);
  }
}

/** remote variant id -> stock (null = unlimited) */
async function fetchAllStock(cfg: Cfg): Promise<Map<string, number | null>> {
  const out = new Map<string, number | null>();
  for (let page = 1; page <= 100; page++) {
    let r;
    try { r = await call<RemoteProduct[]>(cfg, `/products?per_page=200&page=${page}&fields=id,variants`); }
    catch (e) { if (page > 1 && e instanceof NuvemshopError && e.status === 404) break; throw e; } // past the last page
    if (!Array.isArray(r.data) || !r.data.length) break;
    for (const p of r.data) for (const v of p.variants ?? []) out.set(String(v.id), stockOf(v));
    if (r.data.length < 200) break;
  }
  return out;
}
const stockOf = (v: RemoteVariant) => (v.stock_management === false || v.stock == null ? null : Math.max(0, Math.trunc(v.stock)));

/** Writes remote stock here, discounting the pieces held by our orders that were not pushed there. One statement, so it never races with a checkout. */
async function applyStock(remote: Map<string, number | null>): Promise<number> {
  const rows = [...remote].map(([id, stock]) => ({ id, stock }));
  if (!rows.length) return 0;
  const r = await db.execute<{ id: number }>(sql`
    with remote as (select x.id, x.stock from jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) as x(id text, stock int)),
    pushed as (
      select distinct on (order_id) order_id, data->>'nuvemshop' as kind from order_events
      where type = 'stock' and data ? 'nuvemshop' order by order_id, id desc
    ),
    held as (
      select i.variant_id, sum(i.quantity)::int as qty from order_items i join orders o on o.id = i.order_id left join pushed on pushed.order_id = o.id
      where o.stock_reserved and o.status in ('pending','paid','processing') and coalesce(pushed.kind, '') <> 'baixa' group by i.variant_id
    ),
    target as (
      select v.id, r.stock is not null as track, case when r.stock is null then v.stock else greatest(0, r.stock - coalesce(h.qty, 0)) end as stock
      from product_variants v join remote r on r.id = v.source_id left join held h on h.variant_id = v.id
    )
    update product_variants v set stock = t.stock, track_stock = t.track from target t
    where t.id = v.id and (v.stock <> t.stock or v.track_stock <> t.track) returning v.id`);
  return r.length;
}

/** Reads everything from Nuvemshop and updates the stock here. Never throws; the result is saved for the admin screen. */
export async function syncNuvemshop(): Promise<{ ok: boolean; skipped?: boolean; message: string }> {
  const cfg = await config();
  if (!cfg) return { ok: false, skipped: true, message: 'Nuvemshop não conectada.' };
  const at = new Date().toISOString();
  try {
    if (cfg.push) await pushMissed();
    const remote = await fetchAllStock(cfg);
    const [{ total, matched }] = await db.execute<{ total: number; matched: number }>(sql`
      select count(*)::int as total, count(*) filter (where v.source_id in (select jsonb_array_elements_text(${JSON.stringify([...remote.keys()])}::jsonb)))::int as matched
      from product_variants v join products p on p.id = v.product_id where p.status = 'active'`);
    if (!Number(matched)) throw new NuvemshopError('Nenhum produto daqui foi encontrado nessa loja da Nuvemshop. Confira o ID da loja.');
    const changed = await applyStock(remote);
    await saveState({ lastSyncAt: at, lastOkAt: at, lastError: null, changed, matched: Number(matched), missing: Number(total) - Number(matched) });
    if (changed) queueBackInStock();
    return { ok: true, message: changed ? `Estoque atualizado: ${changed} ${changed === 1 ? 'variação mudou' : 'variações mudaram'}.` : 'Tudo igual: o estoque já estava certo.' };
  } catch (e) {
    const message = e instanceof NuvemshopError ? e.message : 'Não consegui falar com a Nuvemshop agora. Tente de novo.';
    if (!(e instanceof NuvemshopError)) console.error('[nuvemshop] sync', e instanceof Error ? e.message : e);
    await saveState({ lastSyncAt: at, lastError: message }).catch(() => {});
    return { ok: false, message };
  }
}

/** Runs in the background when the last sync is older than a few minutes (called when somebody opens the checkout). */
export function queueNuvemshopSync() {
  const run = async () => {
    try {
      if (!(await config())) return;
      const s = await nuvemshopState();
      if (s.lastSyncAt && Date.now() - Date.parse(s.lastSyncAt) < FRESH_MINUTES * 60_000) return;
      await syncNuvemshop();
    } catch (e) { console.error('[nuvemshop]', e instanceof Error ? e.message : e); }
  };
  try { after(run); } catch { void run(); }
}

/** Right before creating an order: reads the stock of just those products (max ~4 s). If Nuvemshop is down, the sale goes on with the stock we have. */
export async function refreshStockFor(variantIds: number[]): Promise<void> {
  try {
    const cfg = await config();
    if (!cfg || !variantIds.length) return;
    const rows = await db.execute<{ product: string }>(sql`
      select distinct p.source_id as product from product_variants v join products p on p.id = v.product_id
      where v.id in (${sql.join(variantIds.slice(0, 30).map(i => sql`${i}`), sql`, `)}) and p.source_id is not null and v.source_id is not null`);
    if (!rows.length) return;
    const { data } = await call<RemoteProduct[]>(cfg, `/products?ids=${rows.map(r => encodeURIComponent(r.product)).join(',')}&fields=id,variants&per_page=30`, { timeoutMs: 4000 });
    if (Array.isArray(data)) await applyStock(new Map(data.flatMap(p => (p.variants ?? []).map(v => [String(v.id), stockOf(v)] as const))));
  } catch (e) { console.warn('[nuvemshop] estoque na hora da compra', e instanceof Error ? e.message : e); }
}

/** Takes the pieces of a paid order out of (or back into) the Nuvemshop stock. Once per direction; failures are retried by the next sync. */
async function pushOrder(orderId: number, kind: 'baixa' | 'devolucao'): Promise<void> {
  const cfg = await config();
  if (!cfg?.push) return;
  await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`nuvemshop:${orderId}`}))`);
    const [last] = await tx.execute<{ kind: string }>(sql`select data->>'nuvemshop' as kind from order_events where order_id = ${orderId} and type = 'stock' and data ? 'nuvemshop' order by id desc limit 1`);
    if (kind === 'baixa' ? last?.kind === 'baixa' : last?.kind !== 'baixa') return;
    const [o] = await tx.execute<{ provider: string }>(sql`select payment_provider as provider from orders where id = ${orderId}`);
    if (!o || o.provider === 'simulated') return; // test orders never touch the real store
    const items = await tx.execute<{ product: string; variant: string; qty: number }>(sql`
      select p.source_id as product, v.source_id as variant, sum(i.quantity)::int as qty from order_items i
      join product_variants v on v.id = i.variant_id join products p on p.id = v.product_id
      where i.order_id = ${orderId} and p.source_id is not null and v.source_id is not null and v.track_stock group by 1, 2`);
    if (!items.length) return;
    // recorded before the calls: a timeout can never take the same pieces out twice
    await tx.insert(schema.orderEvents).values({
      orderId, type: 'stock', actor: 'system', data: { nuvemshop: kind },
      message: kind === 'baixa' ? 'Baixa no estoque da Nuvemshop' : 'Peças devolvidas ao estoque da Nuvemshop',
    });
    const failed: string[] = [];
    for (const it of items) {
      try {
        await call(cfg, `/products/${encodeURIComponent(it.product)}/variants/stock`, { method: 'POST', body: { action: 'variation', value: kind === 'baixa' ? -Number(it.qty) : Number(it.qty), id: Number(it.variant) } });
      } catch (e) { failed.push(`${it.variant}: ${e instanceof Error ? e.message : e}`); }
    }
    if (failed.length) {
      if (failed.length === items.length) throw new Error(failed[0]); // nothing changed there: undo the record and retry on the next sync
      await tx.insert(schema.orderEvents).values({ orderId, type: 'stock', actor: 'system', message: `ATENÇÃO: confira o estoque deste pedido na Nuvemshop, parte da atualização falhou (${failed.length} de ${items.length}).` });
    }
  });
}

export function queueNuvemshopOrder(orderId: number, kind: 'baixa' | 'devolucao') {
  const run = () => pushOrder(orderId, kind).catch(e => console.error('[nuvemshop] pedido', orderId, e instanceof Error ? e.message : e));
  try { after(run); } catch { void run(); }
}

/** Paid orders whose push failed. Only orders paid after the option was turned on. */
async function pushMissed() {
  const s = await nuvemshopState();
  if (!s.pushSince) { await saveState({ pushSince: new Date().toISOString() }); return; }
  const rows = await db.execute<{ id: number; closed: boolean }>(sql`
    select o.id, (o.status in ('cancelled','refunded') and not o.stock_reserved) as closed from orders o
    where o.paid_at > greatest(${s.pushSince}::timestamptz, now() - interval '15 days') and o.payment_provider <> 'simulated'
    order by o.id limit 200`);
  for (const r of rows) await pushOrder(Number(r.id), r.closed ? 'devolucao' : 'baixa').catch(e => console.error('[nuvemshop] pedido', r.id, e instanceof Error ? e.message : e));
}

/** "Testar conexão": reads only. */
export async function testNuvemshop(): Promise<{ ok: boolean; message: string }> {
  const cfg = await config();
  if (!cfg) return { ok: false, message: 'Preencha o ID da loja e o token.' };
  try {
    const remote = await fetchAllStock(cfg);
    const mine = await db.execute<{ source_id: string | null }>(sql`select v.source_id from product_variants v join products p on p.id = v.product_id where p.status = 'active'`);
    const found = mine.filter(m => m.source_id && remote.has(m.source_id)).length;
    if (!found) return { ok: false, message: 'Conectou, mas nenhum produto daqui existe nessa loja da Nuvemshop. Confira o ID da loja.' };
    return { ok: true, message: `Conectado. ${found} de ${mine.length} variações reconhecidas.` };
  } catch (e) { return { ok: false, message: e instanceof NuvemshopError ? e.message : 'Não consegui falar com a Nuvemshop agora.' }; }
}
