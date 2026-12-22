import type { Metadata } from 'next';
import Link from 'next/link';
import { asc } from 'drizzle-orm';
import { ExternalLink, FileText, Paintbrush, Plus } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { db, schema } from '@/lib/db';
import { fmtDate } from '@/lib/admin/format';
import { Badge, Card, EmptyState, PageHeader, btn } from '@/components/admin/ui/basic';

export const metadata: Metadata = { title: 'Páginas' };

export default async function PagesPage() {
  await requireAdmin();
  const rows = await db.select({ id: schema.pages.id, title: schema.pages.title, handle: schema.pages.handle, isVisible: schema.pages.isVisible, updatedAt: schema.pages.updatedAt }).from(schema.pages).orderBy(asc(schema.pages.title));
  return (
    <>
      <PageHeader title="Páginas" description="Páginas de conteúdo: trocas, perguntas frequentes, guia de medidas…"
        actions={<Link href="/admin/loja/paginas/nova/" className={btn('primary')}><Plus className="h-4 w-4" /> Nova página</Link>} />
      <Card padded={false}>
        {rows.length === 0 ? <EmptyState icon={FileText} title="Nenhuma página" /> : (
          <ul className="divide-y divide-gray-100">
            {rows.map(p => (
              <li key={p.id} className="flex items-center gap-2 pr-3 hover:bg-gray-50 sm:pr-4">
                <Link href={`/admin/loja/paginas/${p.id}/`} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 sm:px-5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#dcaeb5]/20 text-[#7a2e3f]"><FileText className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium text-gray-900">{p.title}</span><span className="block truncate text-xs text-gray-500">/{p.handle}/</span></span>
                  {!p.isVisible && <Badge tone="gray">Oculta</Badge>}
                  <span className="hidden text-xs text-gray-400 sm:block">editada em {fmtDate(p.updatedAt)}</span>
                </Link>
                <Link href={`/admin/editor/?pagina=${p.id}`} className={btn('secondary', 'sm')} title="Editar vendo a página na loja"><Paintbrush className="h-3.5 w-3.5" /><span className="hidden md:inline">Editar vendo a loja</span></Link>
                {/* a hidden page is not found for visitors: open it in the preview, where only the admin sees it */}
                <a href={p.isVisible ? `/${p.handle}/` : `/admin/editor/preview/?path=${encodeURIComponent(`/${p.handle}/`)}`} target="_blank" rel="noreferrer" className={btn('secondary', 'sm')}
                  title={p.isVisible ? 'Ver na loja' : 'Página oculta: ver como vai ficar (só você vê)'}><ExternalLink className="h-3.5 w-3.5" /><span className="hidden sm:inline">{p.isVisible ? 'Ver na loja' : 'Ver prévia'}</span></a>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
