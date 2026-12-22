'use client';
import { useActionState, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { CardProduct } from '@/lib/catalog';
import { subscribeNewsletter, type FormState } from '@/app/(store)/actions';
import { ArrowL, ArrowR, ServiceIcon } from './icons';
import { ProductCard } from './ProductCard';
import { keepValuesSubmit } from './useKeepValues';

export function Services({ items }: { items: { icon: string; title: string; description: string }[] }) {
  const row = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  if (!items.length) return null;
  return (
    <section className="services">
      <div className="row" ref={row} onScroll={e => { const el = e.currentTarget; setActive(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))); }}>
        {items.map((s, i) => (
          <motion.div className="service" key={i} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08, duration: 0.45 }}>
            <div className="ic"><ServiceIcon name={s.icon} /></div>
            <div><b>{s.title}</b><span>{s.description}</span></div>
          </motion.div>
        ))}
      </div>
      <div className="dots">
        {items.map((_, i) => (
          <button key={i} className={i === active ? 'on' : ''} aria-label={`Item ${i + 1}`}
            onClick={() => row.current?.scrollTo({ left: i * row.current.clientWidth, behavior: 'smooth' })} />
        ))}
      </div>
    </section>
  );
}

export function ProductCarousel({ title, products, dark = false }: { title: string; products: CardProduct[]; dark?: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: products.length <= 4 });
  const update = () => {
    const el = track.current; if (!el) return;
    setEdge({ start: el.scrollLeft < 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  };
  useEffect(update, [products.length]);
  if (!products.length) return null;
  const scroll = (dir: number) => track.current?.scrollBy({ left: dir * track.current.clientWidth, behavior: 'smooth' });
  return (
    <section className="section">
      <motion.h2 className={dark ? 'dark' : ''} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.45 }}>{title}</motion.h2>
      <div className={'carousel' + (products.length < 4 ? ' few' : '')}>
        <button className="c-arrow l" onClick={() => scroll(-1)} disabled={edge.start} aria-label="Anteriores"><ArrowL /></button>
        <div className="track" ref={track} onScroll={update}>
          {products.map((p, i) => <ProductCard key={p.id} p={p} index={i} sizes="(max-width: 991px) 62vw, 270px" />)}
        </div>
        <button className="c-arrow r" onClick={() => scroll(1)} disabled={edge.end} aria-label="Próximos"><ArrowR /></button>
      </div>
    </section>
  );
}

export function Newsletter({ title, text, label = 'Newsletter' }: { title: string; text: string; label?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(subscribeNewsletter, null);
  return (
    <section className="newsletter">
      {label && <small>{label}</small>}
      <h3>{title}</h3>
      <p>{text}</p>
      <AnimatePresence mode="wait">
        {state?.ok ? (
          <motion.p key="ok" className="msg" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} style={{ marginTop: 40, fontWeight: 700, fontSize: 16 }}>
            {state.message}
          </motion.p>
        ) : (
          <motion.form key="f" action={action} onSubmit={keepValuesSubmit(action)} exit={{ opacity: 0, y: -10 }}>
            <input type="email" name="email" placeholder="E-mail" required maxLength={200} autoComplete="email" aria-label="Seu e-mail" readOnly={pending} />
            <input className="hp" name="website" tabIndex={-1} autoComplete="off" aria-hidden />
            <button aria-label="Cadastrar" disabled={pending}>
              {pending ? <span className="spinner" style={{ width: 24, height: 24 }} /> : <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="var(--action)" strokeWidth="1.3" aria-hidden><path d="M2 12h19M14 5l7 7-7 7" /></svg>}
            </button>
            {state && !state.ok && <p className="msg">{state.message}</p>}
          </motion.form>
        )}
      </AnimatePresence>
    </section>
  );
}
