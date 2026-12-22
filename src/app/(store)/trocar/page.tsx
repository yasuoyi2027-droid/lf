import type { Metadata } from 'next';
import { Crumbs } from '@/components/store/ListingView';
import { ExchangeFinder } from '@/components/store/Exchange';
import { currentCustomer } from '@/lib/customer-auth';
import { getSettings } from '@/lib/settings';

export const metadata: Metadata = { title: 'Trocar ou devolver', robots: { index: false } };

export default async function ExchangeStartPage() {
  const [me, s] = await Promise.all([currentCustomer(), getSettings()]);
  return (
    <>
      <div className="page-head">
        <Crumbs items={[{ title: 'Início', href: '/' }, { title: 'Trocar ou devolver' }]} />
        <h1>Trocar ou devolver</h1>
        <p className="sub">{s.exchanges.enabled ? 'Leva um minuto. Comece pelo número do seu pedido.' : 'Para trocar ou devolver, fale com a gente pelo Atendimento.'}</p>
      </div>
      {s.exchanges.enabled && <ExchangeFinder email={me?.email ?? ''} logged={!!me} />}
    </>
  );
}
