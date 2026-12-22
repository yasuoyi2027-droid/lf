'use client';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { brl } from '@/lib/money';
import { Search } from './icons';

type Sugg = { handle: string; title: string; image: string | null; priceCents: number; compareAtCents: number | null };

export function SearchBox() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(pathname.startsWith('/busca') ? params.get('q') ?? '' : '');
  const [open, setOpen] = useState(false);
  const [res, setRes] = useState<{ q: string; items: Sugg[]; total: number } | null>(null);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLFormElement>(null);
  const listId = useId();

  // debounced instant suggestions
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/store/search/?q=${encodeURIComponent(term)}`, { signal: ctl.signal })
        .then(r => (r.ok ? r.json() : null))
        .then(d => { if (d) { setRes({ q: term, items: d.items, total: d.total }); setActive(-1); } })
        .catch(() => {});
    }, 220);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q]);

  useEffect(() => {
    const h = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', h);
    return () => document.removeEventListener('pointerdown', h);
  }, []);

  const term = q.trim();
  const show = open && term.length >= 2 && res !== null;
  const items = res?.items ?? [];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (active >= 0 && items[active]) { router.push(`/produtos/${items[active].handle}/`); setOpen(false); return; }
    if (!term) return;
    setOpen(false);
    router.push(`/busca/?q=${encodeURIComponent(term)}`);
  };

  return (
    <form className="search" role="search" ref={box} onSubmit={submit} action="/busca/">
      <input
        type="search" name="q" value={q} placeholder="O que você está buscando?" autoComplete="off" aria-label="Buscar produtos"
        role="combobox" aria-expanded={show} aria-controls={listId} aria-autocomplete="list"
        onChange={e => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={e => {
          if (e.key === 'Escape') setOpen(false);
          if (!show || !items.length) return;
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(items.length - 1, a + 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(-1, a - 1)); }
        }}
      />
      <button type="submit" aria-label="Buscar"><Search /></button>
      <AnimatePresence>
        {show && (
          <motion.div className="sugg" id={listId} role="listbox"
            initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
            {items.length ? (
              <>
                {items.map((s, i) => (
                  <Link key={s.handle} href={`/produtos/${s.handle}/`} className={'it' + (i === active ? ' on' : '')} role="option" aria-selected={i === active}
                    onClick={() => setOpen(false)}>
                    {s.image ? <Image src={s.image} alt="" width={44} height={58} sizes="44px" /> : <span />}
                    <span>{s.title}</span>
                    <b>{brl(s.priceCents)}</b>
                  </Link>
                ))}
                <Link className="all" href={`/busca/?q=${encodeURIComponent(term)}`} onClick={() => setOpen(false)}>
                  VER TODOS OS RESULTADOS ({res?.total})
                </Link>
              </>
            ) : <div className="none">Nenhum produto encontrado para “{res?.q}”.</div>}
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  );
}
