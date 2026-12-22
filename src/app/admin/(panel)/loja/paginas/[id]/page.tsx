import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { requireAdmin } from '@/lib/auth';
import { db, schema } from '@/lib/db';
import Link from 'next/link';
import { ExternalLink, Paintbrush } from 'lucide-react';
import { PageHeader, btn } from '@/components/admin/ui/basic';
import { PageEditor } from '@/components/admin/storefront/page-editor';

export const metadata: Metadata = { title: 'Página' };

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const raw = (await params).id;
  if (raw === 'nova') {
    return (<><PageHeader back={{ href: '/admin/loja/paginas/', label: 'Páginas' }} title="Nova página" />
      <PageEditor initial={{ title: '', handle: '', bodyHtml: '', seoTitle: null, seoDescription: null, isVisible: true }} /></>);
  }
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [p] = await db.select().from(schema.pages).where(eq(schema.pages.id, id));
  if (!p) notFound();
  // a hidden page is not found for visitors: open it in the theme preview, where only the admin sees it
  const live = p.isVisible ? `/${p.handle}/` : `/admin/editor/preview/?path=${encodeURIComponent(`/${p.handle}/`)}`;
  return (
    <>
      <PageHeader back={{ href: '/admin/loja/paginas/', label: 'Páginas' }} title={p.title} description={<a href={live} target="_blank" rel="noreferrer" className="hover:underline">/{p.handle}/{p.isVisible ? '' : ' (oculta)'}</a>}
        actions={<><Link href={`/admin/editor/?pagina=${p.id}`} className={btn('secondary')}><Paintbrush className="h-4 w-4" /> Editar vendo a loja</Link><a href={live} target="_blank" rel="noreferrer" className={btn('secondary')} title={p.isVisible ? undefined : 'Página oculta: só você vê'}><ExternalLink className="h-4 w-4" /> {p.isVisible ? 'Ver na loja' : 'Ver prévia'}</a></>} />
      <PageEditor key={p.updatedAt.toISOString()} initial={{ id: p.id, title: p.title, handle: p.handle, bodyHtml: p.bodyHtml, seoTitle: p.seoTitle, seoDescription: p.seoDescription, isVisible: p.isVisible }} />
    </>
  );
}
