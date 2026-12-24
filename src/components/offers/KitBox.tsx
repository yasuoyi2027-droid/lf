'use client';
// "Monte o seu kit": the "leve 3 por…" box of the product page. This piece is already in the first place; she picks the
// others right here and everything goes to the cart with one button. Also drawn in the admin (preview), so it only uses
// Tailwind + the color variables.
import Image from 'next/image';
import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, ChevronLeft, Gift, Plus, X } from 'lucide-react';
import { cart, useCart } from '@/lib/cart/store';
import { brl } from '@/lib/money';
import { setDiscount } from '@/lib/offers/engine';
import { brasiliaDate, pieces, type KitView, type OfferProduct } from '@/lib/offers/types';
import { ACTION } from './OfferBits';
import { looksOf } from '@/lib/offers/looks';
import { PiecePicker } from './PiecePicker';

type OV = OfferProduct['variants'][number];
type Base = Pick<OfferProduct, 'id' | 'handle' | 'title'>;
type Piece = { product: Base; v: OV };
type Slot = Piece & { from: 'cart' | 'this' | 'pick'; /** index in the picks */ i?: number };
const soft = (n: number) => `color-mix(in srgb, var(--color-pink) ${n}%, #fff)`;

export function KitBox({ kit, product, current, own, preview, onAdded }: {
  kit: KitView; product: Base;
  /** the size/color chosen on the page */ current: OV;
  /** variants in stock of this product */ own: OV[];
  /** admin: ignores the cart and adds nothing */ preview?: boolean;
  onAdded?: (p: Base, cents: number) => void;
}) {
  const { items } = useCart();
  const [picks, setPicks] = useState<Piece[]>([]);
  const [same, setSame] = useState<Record<number, number>>({}); // place -> variant, when she changed it
  const [asking, setAsking] = useState<OfferProduct | null>(null);
  const [done, setDone] = useState(false);
  const strip = useRef<HTMLDivElement>(null);

  // pieces already in the cart that are waiting for the rest of a set
  const inCart = preview ? [] : items.filter(x => (kit.sameProduct ? x.productId === product.id : !kit.countIds || kit.countIds.includes(x.productId)));
  const units = inCart.flatMap(x => Array.from({ length: x.quantity }, () => x)).sort((a, b) => b.priceCents - a.priceCents);
  const sets = Math.floor(units.length / kit.qty);
  const waiting: Slot[] = units.slice(sets * kit.qty).map(x => ({ from: 'cart', product: { id: x.productId, handle: x.handle, title: x.title }, v: { id: x.variantId, label: x.variantTitle, priceCents: x.priceCents, compareAtCents: x.compareAtCents, maxStock: x.maxStock, imageUrl: x.imageUrl } }));

  const taken = new Map<number, number>();
  if (!preview) for (const x of items) taken.set(x.variantId, x.quantity);
  const free = (v: OV) => v.maxStock - (taken.get(v.id) ?? 0);
  const take = (v: OV) => taken.set(v.id, (taken.get(v.id) ?? 0) + 1);

  const slots: Slot[] = [...waiting];
  if (kit.sameProduct) {
    for (let i = slots.length; i < kit.qty; i++) {
      const want = own.find(v => v.id === (same[i] ?? current.id));
      const v = want && free(want) > 0 ? want : own.find(x => free(x) > 0);
      if (!v) return null; // not enough pieces for a set
      take(v); slots.push({ from: 'this', product, v, i });
    }
  } else {
    if (!waiting.some(s => s.product.id === product.id) && free(current) > 0) { take(current); slots.push({ from: 'this', product, v: current }); }
    picks.slice(0, kit.qty - slots.length).forEach((p, i) => { take(p.v); slots.push({ ...p, from: 'pick', i }); });
  }
  const options = kit.products.map(p => ({ ...p, variants: p.variants.filter(v => free(v) > 0) })).filter(p => p.variants.length);
  const need = kit.qty - slots.length;
  // only this product to choose from: its versions are shown right away
  const solo = kit.products.length === 1 && kit.products[0].id === product.id;
  const open = solo ? options[0] : asking && options.find(o => o.id === asking.id);
  if (need > 0 && !options.length) return null;

  if (!preview && kit.maxTimes != null && sets >= kit.maxTimes) {
    return <p className="m-0 mt-5 flex items-center gap-2 rounded-2xl px-4 py-3 text-[13px] font-semibold" style={{ background: '#e8f5ee', color: '#14532d' }}><Check className="size-4 shrink-0" aria-hidden />{kit.name}: já está no seu carrinho.</p>;
  }

  const full = need <= 0;
  const prices = slots.map(s => s.v.priceCents).sort((a, b) => b - a);
  const sum = prices.reduce((a, b) => a + b, 0);
  const off = full ? setDiscount(kit, prices) : 0;
  const fresh = slots.filter(s => s.from !== 'cart');

  const pick = (p: OfferProduct, v: OV) => { setPicks(x => [...x.slice(0, slots.filter(s => s.from === 'pick').length), { product: { id: p.id, handle: p.handle, title: p.title }, v }]); setAsking(null); };
  const add = () => {
    if (preview || !full || done) return;
    for (const s of [...fresh].reverse()) {
      cart.add({ variantId: s.v.id, productId: s.product.id, handle: s.product.handle, title: s.product.title, variantTitle: s.v.label, imageUrl: s.v.imageUrl, priceCents: s.v.priceCents, compareAtCents: s.v.compareAtCents, maxStock: s.v.maxStock }, 1, false);
      onAdded?.(s.product, s.v.priceCents);
    }
    setPicks([]); setSame({}); setDone(true);
    setTimeout(() => { cart.setOpen(true); setDone(false); }, 650);
  };

  return (
    <section aria-label={kit.title} className="mt-6 overflow-hidden rounded-[20px] border bg-white" style={{ borderColor: soft(100) }}>
      <header className="flex items-start gap-3 px-4 py-3.5" style={{ background: soft(28) }}>
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full" style={{ background: ACTION, color: '#fff' }}><Gift className="size-[18px]" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h3 className="m-0 text-[17px] font-bold leading-tight" style={{ color: ACTION }}>{kit.title}</h3>
          <p className="m-0 mt-1 text-[13px] leading-snug text-black/75">{kit.text}{kit.endsAt && <> <b>Só até {brasiliaDate(kit.endsAt)}.</b></>}</p>
        </div>
      </header>

      <div className="px-4 pb-4 pt-4">
        {kit.sameProduct ? (
          <ul className="m-0 grid list-none gap-2 p-0">
            {slots.map((s, n) => (
              <li key={n} className="flex items-center gap-3 rounded-2xl border border-black/[.08] p-2">
                <Thumb src={s.v.imageUrl} className="h-16 w-12" />
                <div className="min-w-0 flex-1">
                  <span className="block text-[12px] text-black/65">{n + 1}ª peça · {brl(s.v.priceCents)}{s.from === 'cart' && ' · já no carrinho'}</span>
                  {s.from === 'cart' || own.length < 2 ? <b className="block truncate text-[14px]">{s.v.label || 'Tamanho único'}</b> : (
                    <SameSelects n={n} own={own} v={s.v} blocked={x => x.id !== s.v.id && free(x) <= 0} onChange={x => setSame(y => ({ ...y, [n]: x.id }))} />
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <>
            <ol className="m-0 flex list-none flex-wrap gap-2 p-0">
              {Array.from({ length: kit.qty }, (_, n) => {
                const s = slots[n];
                return (
                  <li key={n} className="relative min-w-0" style={{ width: kit.qty <= 4 ? `calc((100% - ${(kit.qty - 1) * 8}px) / ${kit.qty})` : 72, maxWidth: 116 }}>
                    <AnimatePresence mode="popLayout" initial={false}>
                      {s ? (
                        <motion.div key={`${s.from}-${s.v.id}-${n}`} initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.85, opacity: 0 }} transition={{ duration: 0.2 }}>
                          <div className="relative overflow-hidden rounded-2xl border-2" style={{ borderColor: ACTION }}>
                            <Thumb src={s.v.imageUrl} className="aspect-[3/4] w-full" size="116px" />
                            <span className="absolute bottom-1.5 left-1.5 grid size-5 place-items-center rounded-full" style={{ background: '#1f7a4a', color: '#fff' }}><Check className="size-3" aria-hidden /></span>
                          </div>
                          <span className="mt-1.5 line-clamp-2 text-center text-[11px] font-semibold leading-tight">{s.v.label || 'Único'}</span>
                          <span className="block truncate text-center text-[11px] text-black/65">{s.from === 'cart' ? 'No carrinho' : s.from === 'this' ? 'Esta peça' : brl(s.v.priceCents)}</span>
                          {s.from === 'pick' && <button type="button" onClick={() => setPicks(x => x.filter((_, k) => k !== s.i))} aria-label={`Tirar ${s.product.title}`} className="absolute -right-2 -top-2 grid size-9 place-items-center rounded-full border-0 bg-transparent p-0"><span className="grid size-6 place-items-center rounded-full border border-black/15 bg-white shadow-sm"><X className="size-3.5" /></span></button>}
                        </motion.div>
                      ) : (
                        <motion.button key={`empty-${n}`} type="button" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => strip.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                          className="grid aspect-[3/4] w-full place-content-center justify-items-center gap-1 rounded-2xl border-2 border-dashed bg-transparent p-1 text-[12px] font-semibold" style={{ borderColor: soft(100), color: ACTION }}>
                          <Plus className="size-5" aria-hidden />{n + 1}ª peça
                        </motion.button>
                      )}
                    </AnimatePresence>
                  </li>
                );
              })}
            </ol>

            <AnimatePresence initial={false}>
              {!full && (
                // as wide as the box: the row of pieces slides to the very edge
                <motion.div key="choose" ref={strip} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="-mx-4 scroll-mt-40 overflow-hidden">
                  {open ? (
                    <div className="mt-4 px-4 py-4" style={{ background: soft(18) }}>
                      {solo ? <p className="m-0 mb-3 text-[15px] font-bold">{need === 1 ? 'Escolha mais 1' : `Escolha mais ${need}`}</p> : <><button type="button" onClick={() => setAsking(null)} className="-ml-1 -mt-1 mb-2 flex h-9 items-center gap-1 border-0 bg-transparent p-0 text-[13px] font-semibold" style={{ color: ACTION }}><ChevronLeft className="size-4" aria-hidden />Ver outras peças</button>
                      <div className="mb-3.5 flex items-baseline justify-between gap-3 text-[14px]"><b className="min-w-0">{open.title}</b><b className="shrink-0" style={{ color: ACTION }}>{brl(open.priceCents)}</b></div></>}
                      <PiecePicker key={`${open.id}-${slots.length}`} variants={open.variants} onPick={v => pick(open, v)} />
                    </div>
                  ) : (
                    <>
                      <p className="m-0 mb-3 mt-5 px-4 text-[14px] font-bold">{need === 1 ? 'Escolha mais 1 peça' : `Escolha mais ${need} peças`}</p>
                      <div className="flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
                        {options.map(p => {
                          const n = looksOf(p.variants).length;
                          return (
                            <button key={p.id} type="button" onClick={() => (p.variants.length === 1 ? pick(p, p.variants[0]) : setAsking(p))} aria-label={`Adicionar ${p.title} ao kit`}
                              className="flex w-[124px] shrink-0 snap-start flex-col border-0 bg-transparent p-0 text-left">
                              <span className="relative block w-full"><Thumb src={p.imageUrl} className="aspect-[3/4] w-full" size="140px" />
                                {n > 1 && <span className="absolute left-1.5 top-1.5 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-bold shadow-sm">{n} opções</span>}
                                <span className="absolute bottom-1.5 right-1.5 grid size-9 place-items-center rounded-full shadow" style={{ background: ACTION, color: '#fff' }}><Plus className="size-5" aria-hidden /></span></span>
                              <span className="mt-2 line-clamp-2 min-h-[2.5em] text-[12px] leading-tight">{p.title}</span>
                              <b className="mt-0.5 text-[14px]" style={{ color: ACTION }}>{brl(p.priceCents)}</b>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}

        <div className="mt-4 flex items-end justify-between gap-3 border-t border-black/[.07] pt-3" aria-live="polite">
          <span className="text-[13px] leading-snug text-black/70">{full ? `${kit.qty} peças juntas` : <>{pieces(slots.length)} de {kit.qty}</>}
            {off > 0 && <b className="block text-[#14532d]">Você economiza {brl(off)}</b>}</span>
          <span className="text-right tabular-nums">{off > 0 && <s className="block text-[13px] text-black/60">{brl(sum)}</s>}<motion.b key={sum - off} initial={{ scale: 0.94 }} animate={{ scale: 1 }} className="block text-[22px] leading-none" style={{ color: ACTION }}>{brl(sum - off)}</motion.b></span>
        </div>
        <button type="button" onClick={add} disabled={!full} className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full border-0 px-4 text-[14px] font-bold transition-colors"
          style={done ? { background: '#1f7a4a', color: '#fff' } : full ? { background: ACTION, color: '#fff' } : { background: 'rgba(0,0,0,.07)', color: 'rgba(0,0,0,.65)' }}>
          {done ? <><Check className="size-4" aria-hidden />Adicionado!</> : full ? (fresh.length === 1 ? 'Colocar 1 peça no carrinho' : `Colocar ${fresh.length} peças no carrinho`) : need === 1 ? 'Falta escolher 1 peça' : `Falta escolher ${need} peças`}
        </button>
      </div>
    </section>
  );
}

/** "All of the same piece": version and size of each one. */
function SameSelects({ n, own, v, blocked, onChange }: { n: number; own: OV[]; v: OV; blocked: (v: OV) => boolean; onChange: (v: OV) => void }) {
  const looks = looksOf(own), look = looks.find(l => l.variants.some(x => x.v.id === v.id)) ?? looks[0];
  const size = look.variants.find(x => x.v.id === v.id)?.size;
  const box = 'h-10 w-full appearance-none truncate rounded-xl border border-black/20 bg-white pl-3 pr-7 text-[16px] font-semibold sm:text-[14px]';
  const arrow = <ChevronDown className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2" aria-hidden />;
  const free = (l: typeof look) => l.variants.find(x => x.size === size && !blocked(x.v)) ?? l.variants.find(x => !blocked(x.v));
  return (
    <div className="mt-1 flex gap-2">
      {looks.length > 1 && <label className="relative min-w-0 flex-1"><span className="sr-only">Modelo ou cor da {n + 1}ª peça</span>
        <select value={look.name} className={box} onChange={e => { const x = free(looks.find(l => l.name === e.target.value)!); if (x) onChange(x.v); }}>{looks.map(l => <option key={l.name} value={l.name} disabled={l !== look && !free(l)}>{l.name || 'Único'}</option>)}</select>{arrow}</label>}
      {look.variants.length > 1 && <label className={'relative ' + (looks.length > 1 ? 'w-[76px] shrink-0' : 'min-w-0 flex-1')}><span className="sr-only">Tamanho da {n + 1}ª peça</span>
        <select value={v.id} className={box} onChange={e => { const x = look.variants.find(y => y.v.id === Number(e.target.value)); if (x) onChange(x.v); }}>{look.variants.map(x => <option key={x.v.id} value={x.v.id} disabled={blocked(x.v)}>{x.size || 'Único'}</option>)}</select>{arrow}</label>}
    </div>
  );
}

function Thumb({ src, className, size = '64px' }: { src: string | null; className: string; size?: string }) {
  return <span className={'relative block shrink-0 overflow-hidden rounded-xl bg-black/5 ' + className}>{src && <Image src={src} alt="" fill sizes={size} className="object-cover" />}</span>;
}
