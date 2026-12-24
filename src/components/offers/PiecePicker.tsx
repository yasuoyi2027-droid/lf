'use client';
// Which one and which size, in two taps: first the photo of the version, then the size. Used wherever a piece is added
// without opening its page (kit box, cart suggestions). A piece with 14 prints and 5 sizes would be 70 buttons otherwise.
import Image from 'next/image';
import { useState } from 'react';
import { Check } from 'lucide-react';
import { compareSizes, swatch } from '@/lib/colors';
import type { OfferProduct } from '@/lib/offers/types';

type OV = OfferProduct['variants'][number];
export type Look = { name: string; photo: string | null; variants: { size: string; v: OV }[] };
const ACTION = 'var(--action, var(--color-primary-dark))';
const SIZE = /^((PP|P|M|G|GG|XG|XGG|EG|EGG|G\d|\d{2})(\/(P|M|G|GG|XG|\d{2}))?|[úu]nico)$/i;

/** "Tucano / G" → version "Tucano", size "G". Versions keep the order of the product, sizes go from small to big. */
export function looksOf(variants: OV[]): Look[] {
  const rows = variants.map(v => v.label.split(' / '));
  const at = rows[0]?.findIndex((_, i) => rows.every(r => SIZE.test(r[i] ?? ''))) ?? -1;
  const looks = new Map<string, Look>();
  variants.forEach((v, n) => {
    const name = rows[n].filter((_, i) => i !== at).join(' · ');
    const look = looks.get(name) ?? { name, photo: v.imageUrl, variants: [] };
    look.variants.push({ size: at >= 0 ? rows[n][at] : '', v });
    looks.set(name, look);
  });
  for (const l of looks.values()) l.variants.sort((a, b) => compareSizes(a.size, b.size));
  return [...looks.values()];
}

export function PiecePicker({ variants, onPick, compact }: { variants: OV[]; onPick: (v: OV) => void; /** inside a small card */ compact?: boolean }) {
  const looks = looksOf(variants);
  const [name, setName] = useState<string | null>(looks.length === 1 ? looks[0].name : null);
  const look = looks.find(l => l.name === name) ?? (looks.length === 1 ? looks[0] : null);
  const photos = new Set(looks.map(l => l.photo)).size > 1;
  const title = compact ? 'm-0 mb-1.5 text-[12px]' : 'm-0 mb-2 text-[13px]';
  const tap = (l: Look) => (l.variants.length === 1 ? onPick(l.variants[0].v) : setName(l.name));

  return (
    <div>
      {looks.length > 1 && !(compact && look) && (
        <>
          <p className={title}>{look ? <>Modelo: <b>{look.name}</b></> : <b>{photos ? 'Toque na que você quer' : 'Escolha a cor'}</b>}</p>
          <div className={photos ? 'grid gap-2 ' + (compact ? 'grid-cols-3' : 'grid-cols-5 sm:grid-cols-6') : 'flex flex-wrap gap-2'} role="radiogroup" aria-label="Modelo ou cor">
            {looks.map(l => {
              const on = look === l, color = photos ? null : swatch(l.name);
              return photos ? (
                <button key={l.name} type="button" role="radio" aria-checked={on} aria-label={l.name} title={l.name} onClick={() => tap(l)} className="relative block aspect-[3/4] w-full overflow-hidden rounded-xl border-0 bg-black/5 p-0"
                  style={{ boxShadow: on ? `0 0 0 2px #fff, 0 0 0 4px ${ACTION}` : '0 0 0 1px rgba(0,0,0,.1)' }}>
                  {l.photo && <Image src={l.photo} alt="" fill sizes="80px" className="object-cover" />}
                  {on && <span className="absolute bottom-1 right-1 grid size-5 place-items-center rounded-full" style={{ background: ACTION, color: '#fff' }}><Check className="size-3" aria-hidden /></span>}
                </button>
              ) : (
                <button key={l.name} type="button" role="radio" aria-checked={on} onClick={() => tap(l)} className="flex min-h-10 items-center gap-2 rounded-xl border bg-white px-3 text-[13px] font-semibold" style={{ borderColor: on ? ACTION : 'rgba(0,0,0,.2)', boxShadow: on ? `0 0 0 1px ${ACTION}` : undefined }}>
                  {color && <span className="size-4 rounded-full" style={{ background: color, boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.15)' }} aria-hidden />}{l.name || 'Único'}
                </button>
              );
            })}
          </div>
        </>
      )}
      {/* a small card has no room for both steps at once */}
      {compact && look && looks.length > 1 && (
        <button type="button" onClick={() => setName(null)} className="mb-3 flex w-full items-center gap-2 border-0 bg-transparent p-0 text-left text-[12px] leading-tight">
          {photos && look.photo && <span className="relative block h-16 w-12 shrink-0 overflow-hidden rounded-lg"><Image src={look.photo} alt="" fill sizes="64px" className="object-cover" /></span>}
          <span className="min-w-0"><b className="block">{look.name}</b><span className="underline">Trocar</span></span>
        </button>
      )}
      {look && (
        <div className={looks.length > 1 && !compact ? 'mt-4' : undefined}>
          <p className={title}><b>{look.variants.some(x => x.size) ? 'Agora toque no tamanho' : 'Toque para escolher'}</b></p>
          <div className={compact ? 'grid grid-cols-3 gap-1.5' : 'flex flex-wrap gap-2'}>
            {look.variants.map(({ size, v }) => <button key={v.id} type="button" onClick={() => onPick(v)} aria-label={`Tamanho ${size || 'único'}`} className={'h-11 rounded-xl border bg-white text-[14px] font-bold ' + (compact ? 'px-0' : 'min-w-12 px-3')} style={{ borderColor: ACTION, color: ACTION }}>{size || 'Único'}</button>)}
          </div>
        </div>
      )}
    </div>
  );
}
