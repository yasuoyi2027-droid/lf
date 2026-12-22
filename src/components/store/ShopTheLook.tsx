'use client';
// "Compre o look": the piece of the page + the ones that go with it, all in the cart with one button.
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { motion } from 'motion/react';
import { cart } from '@/lib/cart/store';
import { brl } from '@/lib/money';
import { optionLabel, optionValueLabel, variantLabel } from '@/lib/colors';
import type { PickerProduct } from './VariantPicker';
import { beacon, pixelAddToCart } from './beacon';

const start = (p: PickerProduct) => [...(p.variants.find(v => v.available) ?? p.variants[0]).optionValues];

export function ShopTheLook({ title, products }: { title: string; products: PickerProduct[] }) {
  const [sel, setSel] = useState<Record<number, string[]>>(() => Object.fromEntries(products.map(p => [p.id, start(p)])));
  const [off, setOff] = useState<number[]>([]);
  const variant = (p: PickerProduct) => p.variants.find(v => v.optionValues.every((o, k) => o === sel[p.id]?.[k])) ?? null;
  const chosen = products.filter(p => !off.includes(p.id)).map(p => ({ p, v: variant(p) }));
  const total = chosen.reduce((n, x) => n + (x.v?.priceCents ?? 0), 0);
  const ready = chosen.length > 0 && chosen.every(x => x.v?.available);

  const choose = (p: PickerProduct, k: number, value: string) => {
    const next = [...sel[p.id]]; next[k] = value;
    // that exact pair does not exist: take the first one with the value just chosen
    const ok = p.variants.some(v => v.optionValues.every((o, i) => o === next[i]));
    setSel({ ...sel, [p.id]: ok ? next : [...(p.variants.find(v => v.optionValues[k] === value && v.available) ?? p.variants.find(v => v.optionValues[k] === value)!).optionValues] });
  };
  const buy = () => {
    if (!ready) return;
    for (const { p, v } of chosen) {
      cart.add({ variantId: v!.id, productId: p.id, handle: p.handle, title: p.title, variantTitle: variantLabel(v!.optionValues), imageUrl: (p.images[(v!.imagePosition || 1) - 1] ?? p.images[0])?.url ?? null,
        priceCents: v!.priceCents, compareAtCents: v!.compareAtCents, maxStock: v!.maxStock }, 1, false);
      beacon('add_to_cart', { productId: p.id, valueCents: v!.priceCents });
      pixelAddToCart(v!.priceCents, p.id, p.title);
    }
    cart.setOpen(true);
  };
  return (
    <section className="section look">
      <h2 className="dark">{title}</h2>
      <div className="look-box">
        <div className="look-items">
          {products.map((p, i) => {
            const v = variant(p), on = !off.includes(p.id);
            const img = p.images[((v?.imagePosition || 1) - 1)] ?? p.images[0];
            return (
              <motion.div key={p.id} className={'look-item' + (on ? '' : ' off')} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }}>
                <Link className="look-ph" href={`/produtos/${p.handle}/`}>{img && <Image src={img.url} alt={img.alt} fill sizes="(max-width: 991px) 34vw, 220px" />}</Link>
                <div className="look-t">
                  <label className="look-name"><input type="checkbox" checked={on} onChange={() => setOff(on ? [...off, p.id] : off.filter(x => x !== p.id))} /><span>{p.title}</span></label>
                  <b>{v ? brl(v.priceCents) : ''}</b>
                  <div className="look-opts">
                    {p.options.map((o, k) => (
                      <select key={o.name} disabled={!on} aria-label={`${optionLabel(o.name)}: ${p.title}`} value={sel[p.id][k]} onChange={e => choose(p, k, e.target.value)}>
                        {o.values.map(x => <option key={x} value={x}>{optionValueLabel(o.name, x)}</option>)}
                      </select>
                    ))}
                  </div>
                  {on && !v?.available && <small className="look-no">Esgotado nessa opção</small>}
                </div>
              </motion.div>
            );
          })}
        </div>
        <div className="look-buy">
          <span>{chosen.length === 1 ? '1 peça' : `${chosen.length} peças`}</span>
          <b>{brl(total)}</b>
          <button type="button" className="btn-pill" disabled={!ready} onClick={buy}>Comprar o look</button>
        </div>
      </div>
    </section>
  );
}
