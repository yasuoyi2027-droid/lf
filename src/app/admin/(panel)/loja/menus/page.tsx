import type { Metadata } from 'next';
import Link from 'next/link';
import { Paintbrush } from 'lucide-react';
import { requireAdmin } from '@/lib/auth';
import { readDraftForEditor } from '@/lib/theme/store';
import { PageHeader, btn } from '@/components/admin/ui/basic';
import { MenusEditor } from '@/components/admin/storefront/menus';

export const metadata: Metadata = { title: 'Menus' };

export default async function MenusPage() {
  await requireAdmin();
  const { published } = await readDraftForEditor();
  const g = published.global;
  return (
    <>
      <PageHeader title="Menus" description="Links do topo e do rodapé. Salvar aqui já publica na loja. Coleções sem produto ativo somem do menu sozinhas."
        actions={<Link href="/admin/editor/?parte=header" className={btn('secondary')}><Paintbrush className="h-4 w-4" /> Editar vendo a loja</Link>} />
      <MenusEditor header={g.header.menu} footer={{ title: g.footer.menuTitle, items: g.footer.menu }} />
    </>
  );
}
