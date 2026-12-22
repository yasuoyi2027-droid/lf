'use client';
import Link from 'next/link';
import Image, { getImageProps } from 'next/image';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, type PanInfo } from 'motion/react';
import { ArrowL, ArrowR } from './icons';

const MQ = '(max-width: 991px)';
const subscribe = (cb: () => void) => { const m = matchMedia(MQ); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };
const isMobileNow = () => matchMedia(MQ).matches;

export type Banner = { id: string | number; url: string; link: string | null; alt: string; width: number; height: number };

export function BannerSlider({ desktop, mobile, autoplay = true, interval = 5000 }: { desktop: Banner[]; mobile: Banner[]; autoplay?: boolean; interval?: number }) {
  const mob = useSyncExternalStore(subscribe, isMobileNow, () => null as boolean | null);
  const slides = mob === null ? [] : mob ? (mobile.length ? mobile : desktop) : (desktop.length ? desktop : mobile);
  const n = mob === null ? 1 : slides.length;
  const [index, setIndex] = useState(0);
  const [seen, setSeen] = useState<Set<number>>(() => new Set([0, 1]));
  const [paused, setPaused] = useState(false);
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const width = useRef(0);
  const x = useMotionValue(0);
  const dragged = useRef(false);

  const go = useCallback((i: number) => {
    if (n < 2) return;
    const next = (i + n) % n;
    setIndex(next);
    setSeen(s => (s.has(next) && s.has((next + 1) % n) ? s : new Set([...s, next, (next + 1) % n])));
  }, [n]);

  // reset when the device (and so the slide list) changes
  const [lastMob, setLastMob] = useState(mob);
  if (lastMob !== mob) { setLastMob(mob); setIndex(0); }

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { width.current = el.offsetWidth; x.set(-index * width.current); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [index, x]);

  useEffect(() => {
    const ctl = animate(x, -index * (width.current || box.current?.offsetWidth || 0), reduce ? { duration: 0 } : { type: 'tween', duration: 0.7, ease: [0.4, 0, 0.2, 1] });
    return () => ctl.stop();
  }, [index, x, reduce]);

  // theme editor preview: show the banner being edited (and hold it there)
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const on = (e: Event) => {
      const id = (e as CustomEvent<string | null>).detail;
      const i = id ? slides.findIndex(b => String(b.id).startsWith(id + '-')) : -1;
      setHeld(i >= 0);
      if (i >= 0) go(i);
    };
    addEventListener('lf:slide', on);
    return () => removeEventListener('lf:slide', on);
  }, [slides, go]);

  useEffect(() => {
    if (!autoplay || paused || held || n < 2 || reduce) return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') go(index + 1); }, interval);
    return () => clearInterval(t);
  }, [autoplay, interval, paused, held, n, index, go, reduce]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const w = width.current || 1;
    const shift = info.offset.x + info.velocity.x * 0.2;
    if (shift < -w * 0.15) go(index + 1);
    else if (shift > w * 0.15) go(index - 1);
    else animate(x, -index * w, { type: 'spring', stiffness: 300, damping: 30 });
    setTimeout(() => { dragged.current = false; }, 0);
    setPaused(false);
  };

  if (!desktop.length && !mobile.length) return null;
  const d0 = desktop[0] ?? mobile[0], m0 = mobile[0] ?? desktop[0];
  const first = <FirstPicture d={d0} m={m0} />;
  const link0 = mob ? m0.link : d0.link;

  return (
    <section className="slider" ref={box} aria-roledescription="carrossel" aria-label="Banners"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <motion.div className="slides" style={{ x }} drag={n > 1 ? 'x' : false} dragElastic={0.12} dragMomentum={false}
        dragConstraints={{ left: -(n - 1) * (width.current || 2000), right: 0 }}
        onDragStart={() => { dragged.current = true; setPaused(true); }} onDragEnd={onDragEnd}
        onClickCapture={e => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); } }}>
        <div className="slide" aria-roledescription="slide" aria-label={`1 de ${n}`}>
          {link0 ? <Link href={link0} draggable={false} aria-label={d0.alt || 'Ver coleção'}>{first}</Link> : first}
        </div>
        {slides.slice(1).map((b, k) => {
          const i = k + 1;
          const img = seen.has(i) ? <Image src={b.url} alt={b.alt} fill sizes="100vw" quality={mob ? 75 : 85} loading="eager" draggable={false} /> : null;
          return (
            <div className="slide" key={b.id} aria-roledescription="slide" aria-label={`${i + 1} de ${n}`} aria-hidden={i !== index}>
              {b.link ? <Link href={b.link} draggable={false} tabIndex={i === index ? 0 : -1} aria-label={b.alt || 'Ver coleção'}>{img}</Link> : img}
            </div>
          );
        })}
      </motion.div>
      {n > 1 && (
        <>
          <button className="sl-arrow l" onClick={() => go(index - 1)} aria-label="Banner anterior"><ArrowL /></button>
          <button className="sl-arrow r" onClick={() => go(index + 1)} aria-label="Próximo banner"><ArrowR /></button>
          <div className="sl-dots">
            {slides.map((b, i) => <button key={b.id} className={i === index ? 'on' : ''} onClick={() => go(i)} aria-label={`Banner ${i + 1}`} aria-current={i === index} />)}
          </div>
        </>
      )}
    </section>
  );
}

/** Art-directed first slide: the browser picks the desktop or mobile file before any JS runs (LCP). */
function FirstPicture({ d, m }: { d: Banner; m: Banner }) {
  const common = { alt: d.alt || m.alt || '', sizes: '100vw' };
  const { props: { srcSet: dSet } } = getImageProps({ ...common, src: d.url, width: d.width, height: d.height, quality: 85 });
  const { props: { srcSet: mSet, ...rest } } = getImageProps({ ...common, src: m.url, width: m.width, height: m.height, quality: 75 });
  return (
    <picture>
      <source media="(min-width: 992px)" srcSet={dSet} sizes="100vw" />
      <source media="(max-width: 991px)" srcSet={mSet} sizes="100vw" />
      <img {...rest} loading="eager" fetchPriority="high" draggable={false} />
    </picture>
  );
}
