'use client';
import Link from 'next/link';
import { useState } from 'react';
import { AnimatePresence, motion, type Variants } from 'motion/react';
import type { NavItem } from '@/lib/catalog';
import { ChevDown, InstaSmall, TruckIc, User } from './icons';
import { useStore } from './StoreProvider';
import { openChat } from './ChatWidget';
import { HeartIc } from './Favorites';
import { useEscape, useLockScroll } from './useLockScroll';

const list: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.045, delayChildren: 0.12 } } };
const item: Variants = { hidden: { opacity: 0, x: -18 }, show: { opacity: 1, x: 0, transition: { duration: 0.28, ease: 'easeOut' } } };

export function MobileMenu({ open, onClose, menu, instagram }: { open: boolean; onClose: () => void; menu: NavItem[]; instagram: string }) {
  const { chat } = useStore();
  useLockScroll(open);
  useEscape(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div key="ov" className="overlay" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} />
          <motion.aside key="dr" className="drawer-nav" role="dialog" aria-modal="true" aria-label="Menu"
            initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'tween', duration: 0.32, ease: [0.32, 0.72, 0, 1] }}>
            <div className="adbar">{instagram && <a href={instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram"><InstaSmall /></a>}</div>
            <button className="dn-close" onClick={onClose} aria-label="Fechar menu">
              <svg width="22" height="22" viewBox="0 0 24 24" stroke="var(--color-bg)" strokeWidth="2" aria-hidden><path d="M4 4l16 16M20 4L4 20" /></svg>
            </button>
            <motion.nav className="dn-list" variants={list} initial="hidden" animate="show">
              {menu.map(m => <motion.div key={m.href + m.title} variants={item}><Entry m={m} depth={0} onNavigate={onClose} /></motion.div>)}
            </motion.nav>
            <Link className="dn-track" href="/rastreio/" onClick={onClose}><TruckIc s={24} />Rastrear pedido</Link>
            <Link className="dn-track" href="/favoritos/" onClick={onClose}><HeartIc s={22} c="var(--color-bg)" />Favoritos</Link>
            <div className="dn-acc"><User s={26} /><Link href="/conta/" onClick={onClose}>Minha conta</Link>{chat ? <button type="button" onClick={() => { onClose(); openChat(); }}>Atendimento</button> : <Link href="/contato/" onClick={onClose}>Atendimento</Link>}</div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function Entry({ m, depth, onNavigate }: { m: NavItem; depth: number; onNavigate: () => void }) {
  const [open, setOpen] = useState(false);
  if (!m.children.length) return <div className="dn-item"><Link href={m.href} onClick={onNavigate}>{m.title}</Link></div>;
  return (
    <div className={'dn-item' + (open ? ' open' : '')}>
      <button onClick={() => setOpen(o => !o)} aria-expanded={open}>{m.title} <ChevDown s={14} /></button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div className="dn-sub" initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} transition={{ duration: 0.28, ease: [0.4, 0, 0.2, 1] }}>
            <div className="dn-item"><Link className="all" href={m.href} onClick={onNavigate}>{depth ? 'Ver todos' : 'Ver todos os produtos'}</Link></div>
            {m.children.map(c => <Entry key={c.href + c.title} m={c} depth={depth + 1} onNavigate={onNavigate} />)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
