import type { Metadata } from 'next';
import Link from 'next/link';
import { Download, Mail, Users } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { CUSTOMERS_PAGE, SEGMENTS, listCustomers } from '@/lib/admin/queries/customers';
import { brl } from '@/lib/money';
import { fmtRelative } from '@/lib/admin/format';
import { Avatar, Card, EmptyState, Page, PageHeader, btn } from '@/components/admin/ui/basic';
import { FilterSelect, Pagination, SearchInput, ViewTabs } from '@/components/admin/ui/controls';

export const metadata: Metadata = { title: 'Clientes' };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const { rows, total, page, segment, counts } = await listCustomers(sp);
  const seg = SEGMENTS[segment];
  return (
    <Page width="wide">
      <PageHeader title="Clientes" description="Quem já comprou ou se cadastrou na loja. Clique numa cliente para ver tudo o que ela fez."
        actions={me.role === 'owner' ? <a href={`/admin/exportar/clientes/${segment !== 'todos' ? `?segmento=${segment}` : ''}`} className={btn('secondary')}><Download className="h-4 w-4" /> Baixar planilha</a> : undefined} />
      <Card padded={false}>
        <div className="border-b border-gray-100 px-2 pt-1">
          <ViewTabs current={segment} tabs={Object.entries(SEGMENTS).map(([value, s]) => ({ value, label: s.label, count: counts[value], href: value === 'todos' ? '/admin/clientes/' : `/admin/clientes/?segmento=${value}` }))} />
        </div>
        {seg.help && <p className="border-b border-gray-100 bg-gray-50/60 px-4 py-2 text-xs text-gray-600">{seg.help}</p>}
        <div className="flex flex-col gap-2 border-b border-gray-100 px-3 py-2.5 sm:flex-row sm:items-center">
          <SearchInput placeholder="Buscar por nome, e-mail ou telefone" className="sm:max-w-sm" />
          <FilterSelect param="sort" placeholder="Mais recentes" options={[{ value: 'gasto', label: 'Quem mais gastou' }, { value: 'pedidos', label: 'Mais pedidos' }, { value: 'nome', label: 'Nome (A → Z)' }]} />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={Users} title={sp.q ? 'Ninguém encontrado' : segment !== 'todos' ? 'Ninguém neste grupo ainda' : 'Nenhuma cliente ainda'}
            description={sp.q ? 'Tente outra busca.' : 'As clientes aparecem aqui depois da primeira compra ou cadastro.'} />
        ) : (
          <>
            <ul className="divide-y divide-gray-100 md:hidden">
              {rows.map(r => (
                <li key={r.email}>
                  <Link href={`/admin/clientes/${encodeURIComponent(r.email)}/`} className="flex items-center gap-3 px-3.5 py-3 active:bg-gray-50">
                    <Avatar name={r.name || r.email} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-gray-900">{r.name || r.email}</p>
                      <p className="truncate text-xs text-gray-500">{r.orders} {r.orders === 1 ? 'pedido' : 'pedidos'}{r.city ? ` · ${r.city}/${r.state}` : ''}</p>
                    </div>
                    <span className="text-[13px] font-semibold tabular-nums text-gray-900">{brl(r.spent)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] text-left text-[13px]">
                <thead><tr className="border-b border-gray-200/80 bg-gray-50/80 text-xs text-gray-500">
                  <th className="px-4 py-2 font-medium">Cliente</th><th className="px-3 py-2 font-medium">Cidade</th><th className="px-3 py-2 font-medium">Newsletter</th>
                  <th className="px-3 py-2 text-right font-medium">Pedidos</th><th className="px-3 py-2 text-right font-medium">Total gasto</th><th className="px-4 py-2 font-medium">Última compra</th>
                </tr></thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r.email} className="relative border-b border-gray-100 transition-colors last:border-0 hover:bg-gray-50">
                      <td className="px-4 py-2.5">
                        <Link href={`/admin/clientes/${encodeURIComponent(r.email)}/`} className="flex items-center gap-3 after:absolute after:inset-0">
                          <Avatar name={r.name || r.email} size={32} />
                          <span className="min-w-0"><span className="block truncate font-medium text-gray-900">{r.name || '—'}</span><span className="block max-w-64 truncate text-xs text-gray-500">{r.email}</span></span>
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-gray-600">{r.city ? `${r.city}/${r.state}` : '—'}</td>
                      <td className="px-3 py-2.5">{r.marketing ? <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-700 ring-1 ring-inset ring-teal-200"><Mail className="h-3 w-3" /> Inscrita</span> : <span className="text-xs text-gray-400">Não</span>}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-gray-700">{r.orders}</td>
                      <td className="px-3 py-2.5 text-right font-medium tabular-nums text-gray-900">{brl(r.spent)}</td>
                      <td className="px-4 py-2.5 text-gray-600">{r.last_order ? fmtRelative(r.last_order) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-gray-100"><Pagination page={page} pageSize={CUSTOMERS_PAGE} total={total} /></div>
          </>
        )}
      </Card>
    </Page>
  );
}
