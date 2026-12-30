'use client';
import { useThemeTexts } from './ThemeTexts';
import Image from 'next/image';
import Link from 'next/link';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cart, useCart } from '@/lib/cart/store';
import { brl, discountPercent } from '@/lib/money';
import { isColorOption, isSizeOption, optionLabel, optionValueLabel, swatch, variantLabel } from '@/lib/colors';
import type { ProductDetail, Variant } from '@/lib/catalog';
import { Truck } from 'lucide-react';
import { KitBox } from '@/components/offers/KitBox';
import type { KitView } from '@/lib/offers/types';
import { SizeHelp } from './SizeGuide';
import { DetailsLink } from './DetailsLink';
import { CardIc, Check, Minus, Plus, Warn } from './icons';
import { useStore } from './StoreProvider';
import { NotifyMe } from './NotifyMe';
import { beacon, pixelAddToCart } from './beacon';

export type PickerProduct = Pick<ProductDetail, 'id' | 'handle' | 'title' | 'images' | 'options' | 'variants'> & Partial<Pick<ProductDetail, 'sizeTable'>>;

type Props = {
  p: PickerProduct;
  /** called when the user picks a variant that has its own image (never on first render) */
  onImage?: (index: number) => void;
  onVariant?: (v: Variant | null) => void;
  onAdded?: () => void;
  /** quick view: link to the product page */
  detailsHref?: string;
  /** product page on the phone: a buy bar fixed at the bottom once the main button scrolled away */
  stickyBar?: boolean;
  /** "leve 3 por…" boxes: product page only */
  kits?: KitView[];
  /** product page: order of the parts and the ones that do not depend on the choice (src/lib/theme/schema.ts, FIXED) */
  layout?: PageBlock[];
  nodes?: Record<string, React.ReactNode>;
};
export type PageBlock = { id: string; type: string; label: string };
const QUICK: PageBlock[] = ['p-price', 'p-options', 'p-buy'].map(id => ({ id, type: id, label: '' }));

const findVariant = (vs: Variant[], sel: string[]) => vs.find(v => v.optionValues.every((o, k) => o === sel[k])) ?? null;

/** In stock and closest to the cover photo, so the color picked at first is the one in the photo. All sold out: the first one. */
const firstVariant = (vs: Variant[]) =>
  vs.filter(v => v.available).sort((a, b) => (a.imagePosition ?? 1) - (b.imagePosition ?? 1))[0] ?? vs[0];

/** Prints have no flat color to show ("Tucano", "Floral"): when every value has its own photo, the buttons are small photos. */
function photosOf(p: PickerProduct, k: number): string[] | null {
  const o = p.options[k];
  if (!isColorOption(o.name) || o.values.length < 2 || o.values.every(val => swatch(val))) return null;
  const urls = o.values.map(val => p.images[(p.variants.find(x => x.optionValues[k] === val && x.imagePosition)?.imagePosition ?? 0) - 1]?.url);
  return urls.every(Boolean) && new Set(urls).size === urls.length ? (urls as string[]) : null;
}

/** Photos per row (5 to 7) that leave the fewest holes in the last row: 14 prints = 2 full rows of 7. */
const photoCols = (n: number) => [5, 6, 7].reduce((best, c) => ((c - (n % c)) % c < (best - (n % best)) % best ? c : best));

export function VariantPicker({ p, onImage, onVariant, onAdded, detailsHref, stickyBar = false, kits = [], layout, nodes = {} }: Props) {
  const { buyLabel, product: tp } = useThemeTexts();
  const { inst, pixDiscountPercent } = useStore();
  const own = useMemo(() => (kits.length ? p.variants.filter(x => x.available).map(x => ({ id: x.id, label: variantLabel(x.optionValues), priceCents: x.priceCents, compareAtCents: x.compareAtCents, maxStock: x.maxStock, imageUrl: (p.images[(x.imagePosition || 1) - 1] ?? p.images[0])?.url ?? null })) : []), [kits.length, p.variants, p.images]);
  const [sel, setSel] = useState<string[]>(() => [...firstVariant(p.variants).optionValues]);
  const [qty, setQty] = useState(1);
  const [state, setState] = useState<'idle' | 'adding' | 'done'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const v = useMemo(() => findVariant(p.variants, sel), [p.variants, sel]);
  useEffect(() => { onVariant?.(v); }, [v, onVariant]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const choose = (k: number, value: string) => {
    const next = [...sel]; next[k] = value;
    // if that exact combination doesn't exist, jump to the first variant that has this value
    let nv = findVariant(p.variants, next);
    if (!nv) { nv = p.variants.find(x => x.optionValues[k] === value && x.available) ?? p.variants.find(x => x.optionValues[k] === value) ?? null; if (nv) next.splice(0, next.length, ...nv.optionValues); }
    setSel(next);
    setQty(1);
    if (nv?.imagePosition && onImage) onImage(nv.imagePosition - 1);
  };

  // units of this variant already in the cart count against the stock
  const photos = useMemo(() => p.options.map((_, k) => photosOf(p, k)), [p]);
  const { items } = useCart();
  const inCart = v ? items.find(x => x.variantId === v.id)?.quantity ?? 0 : 0;
  const left = v ? Math.max(0, v.maxStock - inCart) : 0;
  const max = Math.max(1, left);
  const allInCart = !!v && v.available && left === 0;
  const q = Math.min(qty, max);
  const i = v ? inst(v.priceCents) : null;
  const off = v ? discountPercent(v.priceCents, v.compareAtCents) : 0;

  const [pastButton, setPastButton] = useState(false);
  const buyRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = buyRow.current;
    if (!stickyBar || !el) return;
    const io = new IntersectionObserver(([e]) => setPastButton(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, [stickyBar]);
  const selLabel = p.options.map((o, k) => optionValueLabel(o.name, sel[k])).join(' · ');

  const buy = () => {
    if (!v || !v.available || state !== 'idle') return;
    if (allInCart) { cart.setOpen(true); onAdded?.(); return; } // nothing left to add: show what is already in the cart
    const n = Math.min(q, left);
    setState('adding');
    const img = p.images[(v.imagePosition || 1) - 1] ?? p.images[0];
    timer.current = setTimeout(() => {
      cart.add({
        variantId: v.id, productId: p.id, handle: p.handle, title: p.title, variantTitle: variantLabel(v.optionValues),
        imageUrl: img?.url ?? null, priceCents: v.priceCents, compareAtCents: v.compareAtCents, maxStock: v.maxStock,
      }, n, false);
      beacon('add_to_cart', { productId: p.id, valueCents: v.priceCents * n });
      pixelAddToCart(v.priceCents * n, p.id, p.title);
      setQty(1);
      setState('done');
      timer.current = setTimeout(() => { cart.setOpen(true); onAdded?.(); setState('idle'); }, 650);
    }, 280);
  };

  const parts: Record<string, React.ReactNode> = {
    'p-price': <>
      <div className="prices">
        {v ? (
          <>
            {v.compareAtCents && <span className="cmp">{brl(v.compareAtCents)}</span>}
            <motion.span key={v.priceCents} className="pr" initial={{ opacity: 0.4, y: 4 }} animate={{ opacity: 1, y: 0 }}>{brl(v.priceCents)}</motion.span>
            {off > 0 && <span className="off-tag">-{off}%</span>}
          </>
        ) : null}
      </div>
      {i && <div className="inst"><CardIc /><span>{i.n} x de {brl(i.eachCents)} sem juros</span></div>}
      {v && pixDiscountPercent > 0 && <div className="pix">ou {brl(Math.round(v.priceCents * (100 - pixDiscountPercent) / 100))} no Pix ({pixDiscountPercent}% de desconto)</div>}
    </>,
    'p-options': <>
      {p.options.map((o, k) => (
        <div className="opt" key={o.name + k}>
          <span className="lb">{optionLabel(o.name)}: <b>{optionValueLabel(o.name, sel[k])}</b></span>
          <div className={'vals' + (photos[k] ? ' pics' : isSizeOption(o.name) && o.values.length > 2 && o.values.length < 7 ? ' sizes' : '')} style={photos[k] ? { gridTemplateColumns: `repeat(${photoCols(o.values.length)}, minmax(0, 1fr))` } : undefined} role="radiogroup" aria-label={optionLabel(o.name)}>
            {o.values.map((val, n) => {
              const test = [...sel]; test[k] = val;
              const tv = findVariant(p.variants, test);
              const na = !tv || !tv.available;
              const photo = photos[k]?.[n];
              const color = !photo && isColorOption(o.name) ? swatch(val) : null;
              return (
                <button key={val} type="button" role="radio" aria-checked={sel[k] === val} title={optionValueLabel(o.name, val) + (na ? ' (esgotado)' : '')}
                  className={[sel[k] === val ? 'on' : '', na ? 'na' : '', color ? 'sw' : '', photo ? 'pic' : ''].join(' ')} onClick={() => choose(k, val)}>
                  {photo ? <Image src={photo} alt="" width={96} height={128} sizes="64px" /> : color ? <span style={{ background: color }} /> : optionValueLabel(o.name, val)}
                  {(color || photo) && <span className="sr-only">{val}</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {(() => {
        const k = p.options.findIndex(o => isSizeOption(o.name));
        return <SizeHelp extra={detailsHref ? <DetailsLink href={detailsHref} /> : null} title={tp.sizeGuideLabel || 'Guia de medidas'} html={tp.sizeGuide} table={p.sizeTable ?? null} current={k >= 0 ? sel[k] : undefined} onPick={val => { if (k >= 0) choose(k, val); }}
          options={k >= 0 ? p.options[k].values.map(value => ({ value, available: p.variants.some(x => x.optionValues[k] === value && x.available) })) : []} />;
      })()}
    </>,
    'p-buy': <>
      <div className="buyrow" ref={buyRow} hidden={!v || !v.available}>
        <div className="qty">
          <button type="button" aria-label="Diminuir quantidade" disabled={q <= 1} onClick={() => setQty(Math.max(1, q - 1))}><Minus /></button>
          <span aria-live="polite">{q}</span>
          <button type="button" aria-label="Aumentar quantidade" disabled={!v || q >= max} onClick={() => setQty(Math.min(max, q + 1))}><Plus /></button>
        </div>
        <button type="button" className={'btn-pill' + (state === 'done' ? ' done' : '')} disabled={!v || !v.available} onClick={buy} aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={state} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} transition={{ duration: 0.18 }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              {state === 'idle' && (allInCart ? 'Ver carrinho' : buyLabel || 'Comprar')}
              {state === 'adding' && <><span className="spinner" style={{ width: 16, height: 16, borderWidth: 2, borderColor: 'rgba(255,255,255,.35)', borderTopColor: '#fff' }} />Adicionando</>}
              {state === 'done' && <><Check />Adicionado!</>}
            </motion.span>
          </AnimatePresence>
        </button>
      </div>
      {tp.note && <p className="m-0 mt-3 flex items-center gap-2 text-[13px] font-medium text-black/75"><Truck className="size-4" style={{ color: 'var(--action)' }} aria-hidden />{tp.note}</p>}
      <AnimatePresence initial={false}>
        {allInCart && (
          <motion.div key="all" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={{ overflow: 'hidden' }}>
            <div className="alert-info"><Warn /><span>{inCart === 1 ? 'A última unidade já está no seu carrinho.' : `As ${inCart} unidades disponíveis já estão no seu carrinho.`}</span></div>
          </motion.div>
        )}
        {(!v || !v.available) && (
          <motion.div key="na" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={{ overflow: 'hidden' }}>
            {v ? <NotifyMe variantId={v.id} label={selLabel} /> : <div className="alert-warn"><Warn /><span>Combinação indisponível.</span></div>}
          </motion.div>
        )}
      </AnimatePresence>
    </>,
    'p-kit': kits.length ? <>
      {kits.map(k => {
        const now = own.find(x => x.id === v?.id);
        return now && <KitBox key={k.id} kit={k} product={{ id: p.id, handle: p.handle, title: p.title }} current={now} own={own} onAdded={(x, cents) => { beacon('add_to_cart', { productId: x.id, valueCents: cents }); pixelAddToCart(cents, x.id, x.title); }} />;
      })}
    </> : null,
  };

  return (
    <div className="pblks">
      {(layout ?? QUICK).map((b, n) => {
        const el = parts[b.type] ?? nodes[b.id];
        if (!el) return null;
        if (!layout) return <Fragment key={b.id}>{el}</Fragment>;
        return <div key={b.id} className="pblk" data-b={b.type} data-section-id={b.id} data-section-label={b.label} style={{ '--o': n } as React.CSSProperties}>{el}</div>;
      })}
      {stickyBar && (
        <AnimatePresence>
          {pastButton && v?.available && (
            <motion.div className="buybar" key="bar" initial={{ y: 90 }} animate={{ y: 0 }} exit={{ y: 90 }} transition={{ type: 'tween', duration: 0.22 }}>
              <div className="bb-t"><b>{brl(v.priceCents)}</b><span>{selLabel || p.title}</span></div>
              <button type="button" className={'btn-pill' + (state === 'done' ? ' done' : '')} onClick={buy}>
                {state === 'idle' ? (allInCart ? 'Ver carrinho' : buyLabel || 'Comprar') : state === 'adding' ? 'Adicionando' : 'Adicionado!'}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}
