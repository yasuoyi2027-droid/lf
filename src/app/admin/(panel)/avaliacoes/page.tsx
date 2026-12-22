import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Star, Upload } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { REVIEWS_PAGE, REVIEW_TABS, getReview, listReviews, type ReviewTab } from '@/lib/admin/queries/reviews';
import { fmtRelative } from '@/lib/admin/format';
import { EmptyState, Page, PageHeader, Stars, btn } from '@/components/admin/ui/basic';
import { FilterSelect, Pagination, ViewTabs } from '@/components/admin/ui/controls';
import { InboxItem, InboxShell } from '@/components/admin/ui/inbox';
import { ApproveAllButton, ReviewPane } from '@/components/admin/reviews/review-list';

export const metadata: Metadata = { title: 'Avaliações' };

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const { status, page, rows, total, counts, products } = await listReviews(sp);
  const href = (patch: Record<string, string | number | null>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ status: status === 'pending' ? null : status, produto: sp.produto ?? null, notas: sp.notas ?? null, page: page > 1 ? page : null, id: null, ...patch }))
      if (v != null && v !== '') q.set(k, String(v));
    const s = q.toString();
    return `/admin/avaliacoes/${s ? `?${s}` : ''}`;
  };
  const wantedId = sp.id && /^\d+$/.test(sp.id) ? Number(sp.id) : null;
  const explicit = wantedId != null;
  const sel = wantedId ? (rows.find(x => x.id === wantedId) ?? (await getReview(wantedId))) : (rows[0] ?? null);
  const idx = sel ? rows.findIndex(x => x.id === sel.id) : -1;
  const prev = idx > 0 ? rows[idx - 1] : null;
  const next = idx >= 0 ? rows[idx + 1] ?? null : rows[0] ?? null;
  const pending = counts.pending ?? 0;

  return (
    <Page width="wide">
      <PageHeader title="Avaliações" description="O que as clientes acharam dos produtos. Uma avaliação só aparece na loja depois que você aprova."
        actions={<><Link href="/admin/avaliacoes/importar/" className={btn('secondary')}><Upload className="h-4 w-4" /> Importar</Link>{status === 'pending' && !sp.notas && total > 1 && <ApproveAllButton total={total} productId={sp.produto && /^\d+$/.test(sp.produto) ? Number(sp.produto) : null} />}</>} />
      <InboxShell explicit={explicit} backHref={href({})} prevHref={prev ? href({ id: prev.id }) : null} nextHref={next && next.id !== sel?.id ? href({ id: next.id }) : null}
        toolbar={<>
          <div className="border-b border-gray-100 px-2 pt-1">
            <ViewTabs current={status} tabs={(Object.keys(REVIEW_TABS) as ReviewTab[]).map(t => ({ value: t, label: REVIEW_TABS[t], count: counts[t] ?? 0, href: t === 'pending' ? '/admin/avaliacoes/' : `/admin/avaliacoes/?status=${t}` }))} />
          </div>
          <div className="flex gap-2 border-b border-gray-100 px-3 py-2.5">
            <FilterSelect param="produto" placeholder="Todos os produtos" options={products.map(p => ({ value: String(p.id), label: p.title }))} className="min-w-0 flex-1" />
            <FilterSelect param="notas" placeholder="Todas as notas" options={[5, 4, 3, 2, 1].map(n => ({ value: String(n), label: `${n} estrela${n > 1 ? 's' : ''}` }))} />
          </div>
        </>}
        footer={total > REVIEWS_PAGE ? <div className="border-t border-gray-100"><Pagination page={page} pageSize={REVIEWS_PAGE} total={total} /></div> : undefined}
        list={rows.length === 0 ? (
          <EmptyState compact icon={Star} title={status === 'pending' ? 'Tudo em dia!' : 'Nenhuma avaliação aqui'}
            description={status === 'pending' ? (pending === 0 ? 'Quando uma cliente avaliar um produto, ela aparece aqui para você aprovar.' : 'Nenhuma avaliação com esse filtro.') : 'Tente outro filtro.'} />
        ) : (
          <div>
            {rows.map(x => (
              <InboxItem key={x.id} href={href({ id: x.id })} active={sel?.id === x.id} unread={x.status === 'pending'}
                leading={<span className="relative h-11 w-9 shrink-0 overflow-hidden rounded-md bg-gray-100">{x.productImage && <Image src={x.productImage} alt="" fill sizes="36px" className="object-cover" />}</span>}>
                <span className="flex items-center justify-between gap-2">
                  <span className={'truncate text-[13px] ' + (x.status === 'pending' ? 'font-semibold text-gray-900' : 'font-medium text-gray-800')}>{x.name}</span>
                  <span className="shrink-0 text-[11px] text-gray-400">{fmtRelative(x.createdAt)}</span>
                </span>
                <span className="mt-0.5 flex items-center gap-1.5"><Stars value={x.rating} size={12} /><span className="truncate text-[11px] text-gray-500">{x.productTitle}</span></span>
                <span className="mt-1 line-clamp-2 block text-xs text-gray-600">{x.title ? <b className="font-medium text-gray-800">{x.title} · </b> : null}{x.body}</span>
              </InboxItem>
            ))}
          </div>
        )}
        pane={sel ? <ReviewPane key={sel.id} r={{ ...sel, createdAt: sel.createdAt.toISOString() }} afterHref={next && next.id !== sel.id ? href({ id: next.id }) : href({})} /> : (
          <EmptyState icon={Star} title="Nenhuma avaliação selecionada" description="Escolha uma avaliação na lista para ler aqui." />
        )} />
    </Page>
  );
}
