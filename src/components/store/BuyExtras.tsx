import Image from 'next/image';
import { CreditCard, MessageCircle, RotateCcw, ShieldCheck, Truck } from 'lucide-react';
import type { StoreSettings } from '@/lib/settings';
import { PAY_ICONS, REGIONS, type Settings } from '@/lib/theme/schema';
import { visitorPlace } from '@/lib/visitor-place';

// Under the buy button of the product page: payment pictures, delivery with the visitor's city and the guarantees.
// Everything is edited in Personalizar loja → Página do produto.
const ICONS: Record<string, typeof Truck> = { 'shipping-circle': Truck, 'credit-card-circle': CreditCard, 'whatsapp-circle': MessageCircle, 'returns-circle': RotateCcw, 'security-circle': ShieldCheck };
const box = 'rounded-2xl border border-black/[.09] bg-white';
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export async function BuyExtras({ t, shipping }: { t: Settings; shipping: StoreSettings['shipping'] }) {
  const pay = t.showPay !== false ? PAY_ICONS.filter(p => Array.isArray(t.payIcons) && (t.payIcons as string[]).includes(p.value)) : [];
  const trust = t.showTrust === true ? [1, 2, 3, 4].map(n => ({ label: text(t[`trust${n}`]), I: ICONS[text(t[`trustIcon${n}`])] ?? ShieldCheck })).filter(x => x.label) : [];
  const ship = t.showShipBox !== false ? await shipLine(t, shipping) : null;
  if (!pay.length && !trust.length && !ship) return null;
  return (
    <div className="mt-5 grid gap-2.5">
      {pay.length > 0 && (
        <section aria-label={text(t.payTitle) || 'Formas de pagamento'} className={box + ' p-2.5'}>
          {text(t.payTitle) && <p className="m-0 mb-2.5 flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-[12px] font-bold uppercase tracking-wide" style={{ background: 'color-mix(in srgb, var(--color-pink) 24%, #fff)', color: 'var(--action)' }}><CreditCard className="size-4" aria-hidden />{text(t.payTitle)}</p>}
          <ul className="m-0 grid list-none justify-center gap-1.5 p-0" style={{ gridTemplateColumns: `repeat(${pay.length}, minmax(0, 54px))` }}>
            {pay.map(p => (
              <li key={p.value} title={p.label} className="relative grid aspect-[3/2] place-items-center overflow-hidden rounded-lg border border-black/[.1] bg-white">
                {p.value === 'boleto' ? <Boleto /> : <Image src={`/payment/icone/${p.value}.png`} alt={p.label} fill sizes="54px" unoptimized className={p.value === 'amex' ? 'object-contain p-[2px]' : 'object-contain p-[5px]'} />}
              </li>
            ))}
          </ul>
        </section>
      )}
      {ship && (
        <section aria-label="Entrega" className={box + ' flex items-center gap-3.5 px-4 py-3'}>
          {t.shipIcon === 'truck' ? <span className="grid size-10 shrink-0 place-items-center rounded-full" style={{ background: 'color-mix(in srgb, var(--color-pink) 32%, #fff)', color: 'var(--action)' }}><Truck className="size-5" aria-hidden /></span>
            : <Image src="/shipping/correios.png" alt="Correios" width={160} height={119} sizes="44px" className="h-auto w-10 shrink-0" />}
          <p className="m-0 min-w-0 text-[14px] leading-snug"><b>{ship.title}</b>{ship.days && <span className="text-black/65"> {ship.days}</span>}<br />para <b className="text-[#1f7a4a]">{ship.where}</b></p>
        </section>
      )}
      {trust.length > 0 && (
        <ul className={box + ' m-0 grid list-none gap-2 px-2 py-3.5'} style={{ gridTemplateColumns: `repeat(${trust.length}, minmax(0, 1fr))` }}>
          {trust.map(({ label, I }, i) => (
            <li key={i} className="flex flex-col items-center gap-2 px-1 text-center text-[12px] font-medium leading-tight">
              <span className="grid size-10 place-items-center rounded-full" style={{ background: 'color-mix(in srgb, var(--color-pink) 32%, #fff)', color: 'var(--action)' }}><I className="size-5" aria-hidden /></span>{label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function shipLine(t: Settings, s: StoreSettings['shipping']) {
  const place = await visitorPlace();
  const region = place && t.shipByRegion === true ? REGIONS.find(r => r.states.split(' ').includes(place.uf)) : undefined;
  // no text written: the longest honest promise, the cheapest delivery option (the one that goes free) plus the time to pack
  const base = [...s.manualRates].sort((a, b) => a.priceCents - b.priceCents)[0];
  return {
    title: text(t.shipTitle) || (s.freeShippingMinCents === 0 ? 'Frete Grátis' : 'Entrega'),
    days: (region && text(t[`shipDays${region.key}`])) || text(t.shipDays) || (base ? `em até ${base.days + s.handlingDays} dias úteis` : ''),
    where: place ? `${place.city}, ${place.uf} e Região` : 'todo o Brasil',
  };
}

const Boleto = () => (
  <span role="img" aria-label="Boleto" className="grid w-full justify-items-center gap-0.5 px-1 text-[8px] font-semibold leading-none">
    <svg viewBox="0 0 24 11" className="w-[62%]" fill="#222" aria-hidden><path d="M0 0h2v11H0zM4 0h1v11H4zM7 0h3v11H7zM12 0h1v11h-1zM15 0h2v11h-2zM19 0h1v11h-1zM22 0h2v11h-2z" /></svg>Boleto
  </span>
);
