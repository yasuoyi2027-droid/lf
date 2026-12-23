'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, type TargetAndTransition } from 'motion/react';
import { ANN_SEPARATORS, type Announcement, type AnnPhrase } from '@/lib/theme/schema';
import { InstaSmall } from './icons';

// Bar on top of the store: one or more phrases that take turns, or a ticker. The text is always centered and on one
// line while it fits: the font shrinks a little for long phrases and, if that is not enough, the bar grows to two lines.
// Every phrase is laid out (invisible) in the same spot, so the bar never changes height when the phrase changes.

type Move = { initial: TargetAndTransition; animate: TargetAndTransition; exit: TargetAndTransition; transition?: object };
const EASE = [0.2, 0.7, 0.2, 1] as const;
const MOVES: Record<string, Move> = {
  none: { initial: { opacity: 1 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } },
  fade: { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.5 } },
  up: { initial: { opacity: 0, y: '100%' }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: '-100%' }, transition: { duration: 0.45, ease: EASE } },
  side: { initial: { opacity: 0, x: 70 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -70 }, transition: { duration: 0.45, ease: EASE } },
  zoom: { initial: { opacity: 0, scale: 0.6 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0, scale: 1.15 }, transition: { duration: 0.4, ease: EASE } },
  flip: { initial: { opacity: 0, rotateX: 90 }, animate: { opacity: 1, rotateX: 0 }, exit: { opacity: 0, rotateX: -90 }, transition: { duration: 0.45 } },
  type: { initial: { opacity: 1 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } },
};
const LETTER_MS = 38;
const TICKER = { slow: 0.16, normal: 0.1, fast: 0.06 }; // seconds per letter, so long and short texts run at the same speed

function letters(text: string): string[] {
  try { return [...new Intl.Segmenter('pt-BR', { granularity: 'grapheme' }).segment(text)].map(s => s.segment); } catch { return Array.from(text); } // an emoji counts as one
}

function Phrase({ p, className = 'ann-t', children, hidden }: { p: AnnPhrase; className?: string; children?: React.ReactNode; hidden?: boolean }) {
  const inner = children ?? p.text;
  if (!p.link || hidden) return <span className={className}>{inner}</span>;
  return /^\/(?!\/)/.test(p.link) ? <Link className={className} href={p.link}>{inner}</Link>
    : <a className={className} href={p.link} {...(/^https?:/i.test(p.link) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{inner}</a>;
}

/** Shows the letters one by one. The rest of the text is there, invisible: nothing moves while it is typed. */
function Typed({ text }: { text: string }) {
  const all = useMemo(() => letters(text), [text]);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= all.length) return;
    const t = setTimeout(() => setN(n + 1), LETTER_MS);
    return () => clearTimeout(t);
  }, [n, all]);
  return <><span aria-hidden>{all.slice(0, n).join('')}<span style={{ visibility: 'hidden' }}>{all.slice(n).join('')}</span></span><span className="sr-only">{text}</span></>;
}

function Ticker({ items, a }: { items: AnnPhrase[]; a: Announcement }) {
  const chars = items.reduce((n, p) => n + p.text.length + 6, 0);
  const copies = Math.min(24, Math.max(1, Math.ceil(260 / chars))); // each half must be wider than the widest screen
  const half = (second: boolean) => (
    <span className="ann-half" aria-hidden={second || undefined}>
      {Array.from({ length: copies }, (_, c) => items.map(p => (
        <span key={`${c}-${p.id}`} className="ann-run" aria-hidden={c > 0 || undefined}><Phrase p={p} hidden={second || c > 0} /><i aria-hidden>{ANN_SEPARATORS[a.separator]}</i></span>
      )))}
    </span>
  );
  return <div className="ann-ticker lf-marquee"><div className="lf-marquee-track flex w-max" style={{ animationDuration: `${Math.round(chars * copies * TICKER[a.speed])}s` }}>{half(false)}{half(true)}</div></div>;
}

export function AnnouncementBar({ a, instagram }: { a: Announcement; instagram: string }) {
  const items = a.items.filter(p => p.text.trim());
  const [step, setStep] = useState(0); // counts turns; a single phrase also replays its animation
  const [hover, setHover] = useState(false);
  const [held, setHeld] = useState<string | null>(null); // the phrase being edited stays on screen
  const calm = useReducedMotion();
  const ticker = a.animation === 'marquee' && !calm;
  const kind = calm ? 'none' : a.animation;
  const many = items.length > 1;
  const heldAt = held ? items.findIndex(p => p.id === held) : -1;
  const at = heldAt >= 0 ? heldAt : ((step % items.length) + items.length) % items.length;
  const cur = items[at];
  const len = cur?.text.length ?? 0;

  useEffect(() => {
    if (ticker || hover || held || !(many || (kind !== 'none' && items.length))) return;
    const t = setTimeout(() => setStep(s => s + 1), a.seconds * 1000 + (kind === 'type' ? len * LETTER_MS : 0));
    return () => clearTimeout(t);
  }, [step, ticker, hover, held, many, kind, items.length, a.seconds, len]);

  // editor preview: hold the phrase being edited
  useEffect(() => {
    const on = (e: Event) => setHeld((e as CustomEvent<string | null>).detail);
    addEventListener('lf:slide', on);
    return () => removeEventListener('lf:slide', on);
  }, []);

  if (!cur) return null;
  const m = MOVES[kind] ?? MOVES.fade;
  const arrows = a.arrows && many && !ticker;
  const insta = a.showInstagram && instagram;
  const longest = Math.max(...items.map(p => p.text.length));
  const cls = ['annbar', `sz-${a.size}`, `fx-${a.effect}`, a.uppercase && 'upper', a.sticky && 'stay', arrows && 'arrows', a.bg2 && 'grad'].filter(Boolean).join(' ');
  return (
    <div className={cls} data-section-id="announcement" data-section-label="Barra de anúncio" role="region" aria-label="Avisos da loja"
      style={{ '--ann-color': a.color, '--ann-n': longest, ...(a.bg2 ? { '--ann-bg2': a.bg2 } : {}) } as React.CSSProperties}
      onPointerEnter={e => { if (e.pointerType === 'mouse') setHover(true); }} onPointerLeave={() => setHover(false)} onFocus={e => { if (e.target.matches(':focus-visible')) setHover(true); }} onBlur={() => setHover(false)}>
      <div className="ann-in">
        {insta && !ticker && <a className="ann-ig" href={instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram"><InstaSmall /></a>}
        {ticker ? <Ticker items={items} a={a} /> : (
          <div className="ann-stage">
            {items.map(p => <span key={p.id} className="ann-t ann-ghost" aria-hidden>{p.text}</span>)}
            <AnimatePresence initial={false}>
              <motion.div key={`${step}-${cur.id}`} className="ann-slot" initial={m.initial} animate={m.animate} exit={{ ...m.exit, pointerEvents: 'none' }} transition={m.transition}>
                <Phrase p={cur}>{kind === 'type' && !held && step > 0 ? <Typed key={step} text={cur.text} /> : cur.text}</Phrase>
              </motion.div>
            </AnimatePresence>
          </div>
        )}
        {arrows && <>
          <button type="button" className="ann-arrow l" aria-label="Aviso anterior" onClick={() => setStep(s => s - 1)}><Arrow d="M15 5l-7 7 7 7" /></button>
          <button type="button" className="ann-arrow r" aria-label="Próximo aviso" onClick={() => setStep(s => s + 1)}><Arrow d="M9 5l7 7-7 7" /></button>
        </>}
      </div>
    </div>
  );
}

const Arrow = ({ d }: { d: string }) => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
