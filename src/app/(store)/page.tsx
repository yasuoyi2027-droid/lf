import { getSettings } from '@/lib/settings';
import { getStoreTheme } from '@/lib/theme/store';
import { HomeSections } from '@/components/store/sections/HomeSections';

// The home is built from the theme (Loja online → Personalizar loja). Visitors see the published theme; the editor preview sees the draft.
export default async function Home() {
  const [s, { doc, preview }] = await Promise.all([getSettings(), getStoreTheme()]);
  return (
    <>
      <h1 className="sr-only">{s.store.name}</h1>
      <HomeSections sections={doc.home} preview={preview} />
    </>
  );
}
