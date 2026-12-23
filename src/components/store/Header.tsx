'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useCart } from '@/lib/cart/store';
import type { NavItem } from '@/lib/catalog';
import { Burger, CartIc, ChevDown, Help, InstaSmall, TruckIc, User } from './icons';
import { SearchBox } from './SearchBox';
import { MobileMenu } from './MobileMenu';
import { HeartIc } from './Favorites';
import { useFavorites } from '@/lib/favorites';
import { useStore } from './StoreProvider';
import { openChat } from './ChatWidget';
import { AnnouncementBar } from './AnnouncementBar';
import type { Announcement } from '@/lib/theme/schema';

type Props = { logoUrl: string; storeName: string; menu: NavItem[]; instagram: string; announcement: Announcement };

export function Header({ logoUrl, storeName, menu, instagram, announcement }: Props) {
  // inside the editor the bar follows what is being typed, before it is saved
  const [live, setLive] = useState<Announcement | null>(null);
  const ann = live ?? announcement;
  useEffect(() => {
    const on = (e: Event) => setLive((e as CustomEvent<Announcement>).detail);
    addEventListener('lf:ann', on);
    return () => removeEventListener('lf:ann', on);
  }, []);
  const ref = useRef<HTMLElement>(null);
  const [megaOpen, setMegaOpen] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const pathname = usePathname();
  const { count, setOpen } = useCart();
  const { chat } = useStore();
  const favs = useFavorites().length;
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // compact header on scroll (with hysteresis so it never flickers) + expose the header height for sticky bars
  useEffect(() => {
    const root = ref.current?.closest('.lf') as HTMLElement | null;
    if (!root) return;
    let scrolled = false, raf = 0;
    const update = () => {
      raf = 0;
      const y = window.scrollY;
      const next = scrolled ? y > 20 : y > 120;
      if (next !== scrolled) { scrolled = next; root.classList.toggle('scrolled', next); }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    const ro = new ResizeObserver(() => { if (ref.current) root.style.setProperty('--hdr-h', ref.current.offsetHeight + 'px'); });
    if (ref.current) ro.observe(ref.current);
    return () => { window.removeEventListener('scroll', onScroll); ro.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, []);

  // close menus on navigation
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) { setLastPath(pathname); setMegaOpen(false); setDrawer(false); }

  const mega = menu.find(m => m.children.length);
  const openMega = () => { if (closeTimer.current) clearTimeout(closeTimer.current); setMegaOpen(true); };
  const closeMega = () => { closeTimer.current = setTimeout(() => setMegaOpen(false), 140); };
  const withKids = mega?.children.filter(c => c.children.length) ?? [];
  const leaves = mega?.children.filter(c => !c.children.length) ?? [];

  return (
    <>
      <header className="hdr" ref={ref} data-section-id="header" data-section-label="Cabeçalho">
        {ann.enabled && (ann.items.some(p => p.text.trim()) ? <AnnouncementBar a={ann} instagram={instagram} /> : (
          <div className="adbar" data-section-id="announcement" data-section-label="Barra de anúncio">
            {ann.showInstagram && instagram && <a href={instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram"><InstaSmall /></a>}
          </div>
        ))}
        <div className="head-main">
          <button className="burger" aria-label="Abrir menu" aria-expanded={drawer} onClick={() => setDrawer(true)}><Burger /></button>
          <Link className="logo" href="/" aria-label={storeName}>
            {/* plain <img>: small transparent logo whose height is animated by CSS on scroll */}
            <img src={logoUrl} alt={storeName} width={1000} height={485} fetchPriority="high" />
          </Link>
          <SearchBox />
          <div className="utils">
            {chat ? <button type="button" className="u-help" onClick={openChat}><Help /><span>Atendimento</span></button> : <Link className="u-help" href="/contato/"><Help /><span>Atendimento</span></Link>}
            <Link className="u-track" href="/rastreio/"><TruckIc /><span>Rastrear pedido</span></Link>
            <Link className="u-acc" href="/conta/"><User /><span>Minha conta</span></Link>
            <Link className="u-fav" href="/favoritos/" aria-label={favs ? `Favoritos (${favs})` : 'Favoritos'}><HeartIc s={30} c="var(--color-bg)" />{favs > 0 && <b className="cart-badge">{favs}</b>}<span>Favoritos</span></Link>
            <button className="u-cart" onClick={() => setOpen(true)} aria-label={`Meu carrinho (${count} ${count === 1 ? 'item' : 'itens'})`}>
              <CartIc />
              <motion.b key={count} className="cart-badge" initial={{ scale: count ? 1.6 : 1 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 14 }}>{count}</motion.b>
              <span>Meu carrinho</span>
            </button>
          </div>
        </div>
        <nav className="nav" aria-label="Menu principal">
          {menu.map(m => m.children.length ? (
            <Link key={m.href + m.title} href={m.href} className={megaOpen ? 'open' : ''} onMouseEnter={openMega} onMouseLeave={closeMega}
              onFocus={openMega} onBlur={closeMega} aria-haspopup="true" aria-expanded={megaOpen} style={megaOpen ? { color: 'rgba(250,245,241,.65)' } : undefined}>
              {m.title} <motion.span animate={{ rotate: megaOpen ? 180 : 0 }} style={{ display: 'inline-flex' }}><ChevDown /></motion.span>
            </Link>
          ) : (
            <Link key={m.href + m.title} href={m.href}>{m.title}</Link>
          ))}
        </nav>
        <AnimatePresence>
          {megaOpen && mega && (
            <motion.div className="mega" onMouseEnter={openMega} onMouseLeave={closeMega}
              initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22, ease: 'easeOut' }}>
              {withKids.map((c, i) => (
                <motion.div className="col" key={c.href} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 * i, duration: 0.25 }}>
                  <Link className="h" href={c.href} onFocus={openMega} onBlur={closeMega}>{c.title}</Link>
                  {c.children.map(k => <Link key={k.href} href={k.href} onFocus={openMega} onBlur={closeMega}>{k.title}</Link>)}
                </motion.div>
              ))}
              {leaves.map((c, i) => (
                <motion.div className="col leaf" key={c.href} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 * (i + withKids.length), duration: 0.25 }}>
                  <Link className="h" href={c.href} onFocus={openMega} onBlur={closeMega}>{c.title}</Link>
                </motion.div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </header>
      <MobileMenu open={drawer} onClose={() => setDrawer(false)} menu={menu} instagram={ann.showInstagram ? instagram : ''} />
    </>
  );
}
