import Image from 'next/image';
import { Check } from 'lucide-react';
import type { PieceDetails } from '@/lib/description';
import { AskAboutPiece } from './DetailsLink';
import { Measures } from './SizeGuide';

const MODEL_IMAGE = '/rte/medidas-da-modelo-zalie.webp';

/** The description as a sheet: what the piece is, how it fits, its measures. (src/lib/description.ts reads the text.) */
export function ProductDetails({ d, title }: { d: PieceDetails; title: string }) {
  const rows: [string, React.ReactNode][] = [];
  if (d.fabric) rows.push(['Tecido', d.fabric]);
  if (d.has.length) rows.push(['Tem', <span key="h" className="flex flex-wrap gap-1.5">{d.has.map((x, i) => <span key={i} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px]" style={{ background: 'var(--color-bg)' }}><Check className="size-3.5" style={{ color: 'var(--action)' }} aria-hidden />{x}</span>)}</span>]);
  if (d.hasNot.length) rows.push(['Não tem', d.hasNot.join(', ')]);
  if (d.fits) rows.push(['Veste', d.fits]);
  if (d.model) rows.push(['Modelo usa', `Tamanho ${d.model}`]);
  return (
    <div className={d.image ? 'pd-grid' : undefined}>
      <div className="min-w-0">
        <dl className="m-0">
          {rows.map(([k, v]) => <div key={k} className="grid grid-cols-[92px_1fr] items-baseline gap-3 border-b border-black/10 py-3 text-[14px] first:pt-0"><dt className="text-black/60">{k}</dt><dd className="m-0 font-semibold">{v}</dd></div>)}
        </dl>
        {d.other.length > 0 && <div className="mt-4 text-[14px] leading-relaxed">{d.other.map((x, i) => <p key={i} className="m-0 mb-2">{x}</p>)}</div>}
        {d.table && <Measures table={d.table} />}
        <AskAboutPiece />
      </div>
      {d.image && <Image src={d.image} alt={d.image === MODEL_IMAGE ? 'Medidas da modelo: ombro 45 cm, busto 89 cm, cintura 68 cm, quadril 100 cm, altura 1,67 m' : title} width={290} height={363} sizes="290px" className="pd-img" />}
    </div>
  );
}
