import type { Metadata } from 'next';
import { ShoppingCart } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { brl } from '@/lib/money';
import { CARTS_PAGE, listCarts } from '@/lib/admin/queries/recovery';
import { Card, EmptyState, Page, PageHeader } from '@/components/admin/ui/basic';
import { Pagination, SearchInput, ViewTabs } from '@/components/admin/ui/controls';
import { CartsHowItWorks, CartsList } from '@/components/admin/recovery/carts-list';

export const metadata: Metadata = { title: 'Carrinhos abandonados' };

export default async function CartsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const [{ view, page, rows, total, stats }, s] = await Promise.all([listCarts(sp), getSettings()]);
  const empty = sp.q ? { t: 'Ninguém encontrado', d: 'Tente outro nome, e-mail ou telefone.' }
    : view === 'recuperados' ? { t: 'Nenhum carrinho recuperado ainda', d: 'Quem você chamar e comprar aparece aqui.' }
    : view === 'arquivados' ? { t: 'Nada arquivado', d: 'Os carrinhos que você arquivar ficam aqui.' }
    : { t: 'Nenhum carrinho parado', d: 'Quando alguém preencher o contato e não terminar a compra, aparece aqui depois de 30 minutos.' };
  return (
    <Page width="wide">
      <PageHeader title="Carrinhos abandonados" description="Quem quase comprou. Chame no WhatsApp com um clique e recupere a venda." />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-lg">
        <Card className="!p-4"><p className="text-xs text-gray-500">Parado nos carrinhos</p><p className="mt-1 text-xl font-semibold tabular-nums">{brl(Number(stats?.openCents ?? 0))}</p></Card>
        <Card className="!p-4"><p className="text-xs text-gray-500">Vendas recuperadas</p><p className="mt-1 text-xl font-semibold tabular-nums text-emerald-700">{brl(Number(stats?.recoveredCents ?? 0))}</p></Card>
      </div>
      <Card padded={false}>
        <div className="border-b border-gray-100 px-2 pt-1"><ViewTabs current={view} tabs={[
          { value: 'abertos', label: 'Para recuperar', count: Number(stats?.open ?? 0), href: '/admin/carrinhos/' },
          { value: 'recuperados', label: 'Recuperados', count: Number(stats?.recovered ?? 0), href: '/admin/carrinhos/?ver=recuperados' },
          { value: 'arquivados', label: 'Arquivados', count: Number(stats?.archived ?? 0), href: '/admin/carrinhos/?ver=arquivados' },
        ]} /></div>
        <div className="border-b border-gray-100 px-3 py-2.5"><SearchInput placeholder="Buscar nome, e-mail ou telefone" className="sm:max-w-sm" /></div>
        {rows.length === 0 ? <><EmptyState compact icon={ShoppingCart} title={empty.t} description={empty.d} />{view === 'abertos' && !sp.q && <CartsHowItWorks />}</>
          : <CartsList rows={rows} storeName={s.store.name} />}
        {total > CARTS_PAGE && <div className="border-t border-gray-100"><Pagination page={page} pageSize={CARTS_PAGE} total={total} /></div>}
      </Card>
    </Page>
  );
}
