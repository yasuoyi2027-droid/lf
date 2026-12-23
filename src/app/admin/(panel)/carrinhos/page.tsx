import type { Metadata } from 'next';
import { QrCode, ShoppingCart } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { brl } from '@/lib/money';
import { CARTS_PAGE, listCarts, listUnpaidPix, pixStats } from '@/lib/admin/queries/recovery';
import { Card, EmptyState, Page, PageHeader } from '@/components/admin/ui/basic';
import { Pagination, SearchInput, ViewTabs } from '@/components/admin/ui/controls';
import { CartsHowItWorks, CartsList } from '@/components/admin/recovery/carts-list';
import { RecoveryCouponCard } from '@/components/admin/recovery/coupon-card';
import { PixHowItWorks, PixList } from '@/components/admin/recovery/pix-list';

export const metadata: Metadata = { title: 'Recuperar vendas' };

export default async function RecoveryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  // who already made a Pix is the closest to buying: that list opens first
  const ver = sp.ver ?? 'pix';
  const isPix = ver === 'pix' || ver === 'pix-pagos';
  const [pix, carts, px, s] = await Promise.all([isPix ? listUnpaidPix(sp, ver === 'pix-pagos') : null, listCarts(isPix ? {} : sp), pixStats(), getSettings()]);
  const { stats } = carts;
  const list = pix ?? carts;
  const empty = sp.q ? { t: 'Ninguém encontrado', d: 'Tente outro nome, e-mail ou telefone.' }
    : ver === 'pix' ? { t: 'Nenhum Pix esperando', d: 'Quem gerar o Pix e não pagar em 5 minutos aparece aqui.' }
    : ver === 'pix-pagos' ? { t: 'Nenhum Pix recuperado ainda', d: 'Quem pagar depois de um lembrete ou da sua mensagem aparece aqui.' }
    : carts.view === 'recuperados' ? { t: 'Nenhum carrinho recuperado ainda', d: 'Quem você chamar e comprar aparece aqui.' }
    : carts.view === 'arquivados' ? { t: 'Nada arquivado', d: 'Os carrinhos que você arquivar ficam aqui.' }
    : { t: 'Nenhum carrinho parado', d: 'Quando alguém preencher o contato e não terminar a compra, aparece aqui depois de 30 minutos.' };
  return (
    <Page width="wide">
      <PageHeader title="Recuperar vendas" description="Quem quase comprou. A loja manda os lembretes sozinha e você chama no WhatsApp com um clique." />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-2xl sm:grid-cols-3">
        <Card className="!p-4"><p className="text-xs text-gray-500">Pix não pagos</p><p className="mt-1 text-xl font-semibold tabular-nums">{brl(px.openCents)}</p></Card>
        <Card className="!p-4"><p className="text-xs text-gray-500">Parado nos carrinhos</p><p className="mt-1 text-xl font-semibold tabular-nums">{brl(Number(stats?.openCents ?? 0))}</p></Card>
        <Card className="!p-4 max-sm:col-span-2"><p className="text-xs text-gray-500">Vendas recuperadas</p><p className="mt-1 text-xl font-semibold tabular-nums text-emerald-700">{brl(px.recoveredCents + Number(stats?.recoveredCents ?? 0))}</p></Card>
      </div>
      {isPix && <RecoveryCouponCard initial={s.offers.recovery} />}
      <Card padded={false}>
        <div className="border-b border-gray-100 px-2 pt-1"><ViewTabs current={isPix ? ver : carts.view} tabs={[
          { value: 'pix', label: 'Pix não pagos', count: px.open, href: '/admin/carrinhos/' },
          { value: 'pix-pagos', label: 'Pix recuperados', count: px.recovered, href: '/admin/carrinhos/?ver=pix-pagos' },
          { value: 'abertos', label: 'Carrinhos', count: Number(stats?.open ?? 0), href: '/admin/carrinhos/?ver=abertos' },
          { value: 'recuperados', label: 'Carrinhos recuperados', count: Number(stats?.recovered ?? 0), href: '/admin/carrinhos/?ver=recuperados' },
          { value: 'arquivados', label: 'Arquivados', count: Number(stats?.archived ?? 0), href: '/admin/carrinhos/?ver=arquivados' },
        ]} /></div>
        <div className="border-b border-gray-100 px-3 py-2.5"><SearchInput placeholder="Buscar nome, e-mail ou telefone" className="sm:max-w-sm" /></div>
        {list.rows.length === 0 ? <><EmptyState compact icon={isPix ? QrCode : ShoppingCart} title={empty.t} description={empty.d} />{!sp.q && (ver === 'pix' ? <PixHowItWorks /> : ver === 'abertos' && <CartsHowItWorks />)}</>
          : pix ? <PixList rows={pix.rows} storeName={s.store.name} /> : <CartsList rows={carts.rows} storeName={s.store.name} />}
        {list.total > CARTS_PAGE && <div className="border-t border-gray-100"><Pagination page={list.page} pageSize={CARTS_PAGE} total={list.total} /></div>}
      </Card>
    </Page>
  );
}
