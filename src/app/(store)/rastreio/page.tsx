import type { Metadata } from 'next';
import { Crumbs } from '@/components/store/ListingView';
import { TrackOrder, type TrackTexts } from '@/components/store/TrackOrder';
import { HomeSections } from '@/components/store/sections/HomeSections';
import { getStoreTheme } from '@/lib/theme/store';

export const metadata: Metadata = { title: 'Rastrear pedido', alternates: { canonical: '/rastreio/' }, robots: { index: false } };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

/** Deep links from e-mails: /rastreio/?numero=1024&email=cliente@x.com or /rastreio/?codigo=AA123456789BR */
export default async function TrackPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const initial = {
    number: one(sp.numero ?? sp.number).replace(/\D/g, '').slice(0, 12),
    email: one(sp.email).trim().slice(0, 200),
    code: one(sp.codigo ?? sp.code).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 40),
  };
  const { doc, preview } = await getStoreTheme();
  const t = doc.templates.tracking as TrackTexts; // Personalizar loja → Rastrear pedido
  const page = (
    <>
      <div className="page-head">
        <Crumbs items={[{ title: 'Início', href: '/' }, { title: t.title }]} />
        <h1>{t.title}</h1>
        {t.subtitle && <p className="sub">{t.subtitle}</p>}
      </div>
      <TrackOrder initial={initial} texts={t} preview={preview} />
    </>
  );
  return (
    <>
      {preview ? <div data-section-id="tracking" data-section-label="Rastrear pedido">{page}</div> : page}
      <HomeSections sections={doc.areas['tracking.bottom']} preview={preview} />
    </>
  );
}
