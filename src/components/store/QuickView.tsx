'use client';
import Image from 'next/image';
import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { discountPercent } from '@/lib/money';
import type { Variant } from '@/lib/catalog';
import { X } from './icons';
import { useStore } from './StoreProvider';
import { useEscape, useLockScroll } from './useLockScroll';
import { VariantPicker, type PickerProduct } from './VariantPicker';

const cacheMap = new Map<string, PickerProduct>();

export function QuickView() {
  const { quickView, closeQuickView } = useStore();
  const open = quickView !== null;
  useLockScroll(open);
  useEscape(open, closeQuickView);
  return (
    <AnimatePresence>
      {open && (
        <div className="qv-wrap" role="dialog" aria-modal="true" aria-label="Espiar produto">
          <motion.div className="qv-bg" onClick={closeQuickView} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
          <motion.div className="qv" initial={{ opacity: 0, scale: 0.94, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}>
            <button className="x" onClick={closeQuickView} aria-label="Fechar"><X /></button>
            <Body handle={quickView} onDone={closeQuickView} />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function Body({ handle, onDone }: { handle: string; onDone: () => void }) {
  const [p, setP] = useState<PickerProduct | null>(() => cacheMap.get(handle) ?? null);
  const [err, setErr] = useState(false);
  const [img, setImg] = useState(0);
  const [v, setV] = useState<Variant | null>(null);
  useEffect(() => {
    if (cacheMap.has(handle)) return;
    const ctl = new AbortController();
    fetch(`/api/store/product/${encodeURIComponent(handle)}/`, { signal: ctl.signal })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: PickerProduct) => { cacheMap.set(handle, d); setP(d); })
      .catch(e => { if ((e as Error).name !== 'AbortError') setErr(true); });
    return () => ctl.abort();
  }, [handle]);
  const onVariant = useCallback((x: Variant | null) => setV(x), []);

  if (err) return <div className="qv-load"><div className="alert-warn"><span>Não foi possível carregar o produto. Tente novamente.</span></div></div>;
  if (!p) return <div className="qv-load"><div className="spinner" /></div>;
  const off = v ? discountPercent(v.priceCents, v.compareAtCents) : 0;
  return (
    <>
      <div>
        <div className="main">
          {off > 0 && <div className="lbl-off">{off}%<br />OFF</div>}
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={img} style={{ position: 'absolute', inset: 0 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
              {p.images[img] && <Image src={p.images[img].url} alt={p.images[img].alt} fill sizes="(max-width: 991px) 90vw, 400px" />}
            </motion.div>
          </AnimatePresence>
        </div>
        {p.images.length > 1 && (
          <div className="mini">
            {p.images.map((im, i) => (
              <button key={im.url} className={i === img ? 'on' : ''} onClick={() => setImg(i)} aria-label={`Foto ${i + 1}`}>
                <Image src={im.url} alt="" width={52} height={68} sizes="52px" />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="pi">
        <h2>{p.title}</h2>
        <VariantPicker p={p} onImage={setImg} onVariant={onVariant} onAdded={onDone} detailsHref={`/produtos/${p.handle}/`} />
      </div>
    </>
  );
}
