import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { readDraftForEditor } from '@/lib/theme/store';
import { editorLists } from '@/lib/theme/editor-data';
import { ThemeEditor } from '@/components/admin/editor/Editor';

export const metadata: Metadata = { title: 'Personalizar loja' };

/** /admin/editor/?abrir=checkout opens on that page */
const KINDS = ['cart', 'checkout', 'thanks', 'tracking', 'contact'] as const;

export default async function EditorPage({ searchParams }: { searchParams: Promise<{ parte?: string; pagina?: string; abrir?: string }> }) {
  await requireAdmin();
  const [{ draft, published }, lists, s, sp] = await Promise.all([readDraftForEditor(), editorLists(), getSettings(), searchParams]);
  return <ThemeEditor initial={draft} published={published} data={{ ...lists, storeName: s.store.name }} focus={sp.parte} focusPage={Number(sp.pagina) || undefined}
    focusOn={KINDS.find(k => k === sp.abrir) ? { kind: sp.abrir as (typeof KINDS)[number] } : undefined} />;
}
