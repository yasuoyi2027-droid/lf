'use client';
// Compact parts of the theme editor. They live inside narrow places (cart drawer, checkout, thank-you page) and also on
// full pages, so they only use Tailwind + the color variables and never depend on the store stylesheet.
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { brasiliaTime } from '@/lib/theme/schema';
import { ChevronDown, CreditCard, MessageCircle, RotateCcw, ShieldCheck, Truck } from 'lucide-react';

const ICONS: Record<string, typeof Truck> = {
  'shipping-circle': Truck, 'credit-card-circle': CreditCard, 'whatsapp-circle': MessageCircle, 'returns-circle': RotateCcw, 'security-circle': ShieldCheck,
};
const ACTION = 'var(--action, var(--color-primary-dark))';
type Tone = 'light' | 'brand' | 'success' | 'warning';
const TONE: Record<Tone, React.CSSProperties> = {
  light: { background: '#fff', color: '#2b2b2b', borderColor: 'rgba(0,0,0,.08)' },
  brand: { background: ACTION, color: '#fff', borderColor: 'transparent' },
  success: { background: '#e8f5ee', color: '#14532d', borderColor: '#bfe3cd' },
  warning: { background: '#fff7e0', color: '#713f12', borderColor: '#f3dfa6' },
};
const tone = (t: string) => TONE[(t in TONE ? t : 'light') as Tone];

export function MaybeLink({ href, className, style, children, label }: { href: string; className?: string; style?: React.CSSProperties; children: React.ReactNode; label?: string }) {
  if (!href) return <span className={className} style={style}>{children}</span>;
  return /^https?:\/\//i.test(href)
    ? <a href={href} target="_blank" rel="noopener noreferrer" className={className} style={style} aria-label={label}>{children}</a>
    : <Link href={href} className={className} style={style} aria-label={label}>{children}</Link>;
}

export function Notice({ icon, title, text, t }: { icon: string; title: string; text: string; t: string }) {
  const I = ICONS[icon] ?? Truck;
  return (
    <div className="flex items-start gap-3 rounded-2xl border px-4 py-3" style={tone(t)}>
      <I className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="min-w-0 text-[13px] leading-snug">
        {title && <p className="m-0 text-[14px] font-bold">{title}</p>}
        {text && <p className="m-0 whitespace-pre-line opacity-85">{text}</p>}
      </div>
    </div>
  );
}

export function SmallBanner({ url, width, height, link, alt }: { url: string; width: number | null; height: number | null; link: string; alt: string }) {
  return (
    <MaybeLink href={link} className="relative block w-full overflow-hidden rounded-2xl" style={{ aspectRatio: `${width || 1000} / ${height || 400}` }} label={alt || 'Banner'}>
      <Image src={url} alt={alt} fill sizes="(max-width: 640px) 100vw, 640px" className="object-cover" />
    </MaybeLink>
  );
}

export function Benefits({ title, items }: { title: string; items: { icon: string; title: string; description: string }[] }) {
  return (
    <div className="rounded-2xl border border-black/[.08] bg-white px-4 py-3">
      {title && <p className="m-0 mb-2 text-[14px] font-bold">{title}</p>}
      <ul className="m-0 grid list-none gap-3 p-0">
        {items.map((it, i) => {
          const I = ICONS[it.icon] ?? ShieldCheck;
          return (
            <li key={i} className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full" style={{ background: 'color-mix(in srgb, var(--color-pink) 35%, #fff)', color: ACTION }}><I className="size-[18px]" aria-hidden /></span>
              <span className="min-w-0 text-[13px] leading-tight"><b className="block">{it.title}</b>{it.description && <span className="text-black/60">{it.description}</span>}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function useTimeLeft(until: number) {
  const [now, setNow] = useState<number | null>(null); // null on the server: the HTML never carries a stale clock
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);
  if (now == null || !Number.isFinite(until)) return null;
  const s = Math.max(0, Math.floor((until - now) / 1000));
  return { over: s === 0, d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

export function Clock({ until, dark = false }: { until: number; dark?: boolean }) {
  const l = useTimeLeft(until);
  const box = (n: number | null, label: string) => (
    <span key={label} className="flex flex-col items-center">
      <span className="grid h-10 min-w-11 place-items-center rounded-lg px-2 text-[18px] font-bold tabular-nums" style={dark ? { background: 'rgba(255,255,255,.18)' } : { background: ACTION, color: '#fff' }}>{n == null ? '--' : String(n).padStart(2, '0')}</span>
      <span className="mt-1 text-[10px] font-semibold uppercase tracking-wide opacity-75">{label}</span>
    </span>
  );
  return <span className="inline-flex gap-1.5" role="timer">{(l == null || l.d > 0) && box(l?.d ?? null, 'dias')}{box(l?.h ?? null, 'horas')}{box(l?.m ?? null, 'min')}{box(l?.s ?? null, 'seg')}</span>;
}

export function Countdown({ title, endsAt, buttonLabel, buttonLink, t }: { title: string; endsAt: string; buttonLabel: string; buttonLink: string; t: string }) {
  const until = brasiliaTime(endsAt);
  const l = useTimeLeft(until);
  if (l?.over) return null;
  const st = tone(t);
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 rounded-2xl border px-4 py-4 text-center" style={st}>
      {title && <span className="text-[15px] font-bold">{title}</span>}
      <Clock until={until} dark={t === 'brand'} />
      {buttonLabel && <MaybeLink href={buttonLink} className="rounded-full px-5 py-2.5 text-[13px] font-bold" style={t === 'brand' ? { background: '#fff', color: ACTION } : { background: ACTION, color: '#fff' }}>{buttonLabel}</MaybeLink>}
    </div>
  );
}

export function Faq({ title, items, compact }: { title: string; items: { q: string; a: string }[]; compact?: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div>
      {title && <h2 className={compact ? 'm-0 mb-2 text-[15px] font-bold' : 'm-0 mb-5 text-center text-[24px] font-bold'}>{title}</h2>}
      <div className="grid gap-2">
        {items.map((it, i) => (
          <div key={i} className="overflow-hidden rounded-2xl border border-black/[.08] bg-white">
            <button type="button" onClick={() => setOpen(o => (o === i ? null : i))} aria-expanded={open === i} className="flex w-full items-center justify-between gap-3 border-0 bg-transparent px-4 py-3.5 text-left text-[14px] font-semibold">
              {it.q}<motion.span animate={{ rotate: open === i ? 180 : 0 }} className="shrink-0"><ChevronDown className="size-4" aria-hidden /></motion.span>
            </button>
            <AnimatePresence initial={false}>
              {open === i && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
                  <p className="m-0 whitespace-pre-line px-4 pb-4 text-[14px] leading-relaxed text-black/70">{it.a}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
    </div>
  );
}

const SPEED: Record<string, number> = { slow: 40, normal: 26, fast: 15 };
export function Marquee({ text, link, speed, t }: { text: string; link: string; speed: string; t: string }) {
  const half = (hidden: boolean) => (
    <span className="flex shrink-0" aria-hidden={hidden || undefined}>
      {Array.from({ length: 8 }, (_, i) => <span key={i} className="px-6" aria-hidden={i > 0 || undefined}>{text}<span className="pl-12 opacity-60" aria-hidden>✦</span></span>)}
    </span>
  );
  return (
    <MaybeLink href={link} className="lf-marquee block w-full overflow-hidden border-y py-2.5 text-[13px] font-bold uppercase tracking-wider" style={{ ...tone(t) }}>
      <span className="lf-marquee-track flex w-max" style={{ animationDuration: `${SPEED[speed] ?? 26}s` }}>{half(false)}{half(true)}</span>
    </MaybeLink>
  );
}
