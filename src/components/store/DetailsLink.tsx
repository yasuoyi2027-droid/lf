'use client';
import Link from 'next/link';
import { FileText, MessageCircle } from 'lucide-react';
import { openChat } from './ChatWidget';
import { useStore } from './StoreProvider';

const CLS = 'inline-flex min-h-10 items-center gap-2 border-0 bg-transparent p-0 text-[13px] font-semibold underline underline-offset-4';
const ACTION = { color: 'var(--action)' };

/** Product page: goes down to the description. Quick view: opens the product page. */
export function DetailsLink({ href }: { href: string }) {
  if (!href.startsWith('#')) return <Link href={href} className={CLS} style={ACTION}><FileText className="size-4" aria-hidden />Ver mais detalhes</Link>;
  const go = (e: React.MouseEvent) => {
    const el = document.getElementById(href.slice(1));
    if (!el) return;
    e.preventDefault();
    // the header gets shorter while the page scrolls, so the stop is corrected at the end
    const y = () => el.getBoundingClientRect().top + scrollY - (document.querySelector<HTMLElement>('.lf .hdr')?.getBoundingClientRect().bottom ?? 0);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: y(), behavior: calm ? 'instant' : 'smooth' });
    let done = false;
    const fix = () => { if (done) return; done = true; removeEventListener('scrollend', fix); if (Math.abs(y() - scrollY) > 2) window.scrollTo({ top: y(), behavior: calm ? 'instant' : 'smooth' }); };
    addEventListener('scrollend', fix);
    setTimeout(fix, 1200); // browsers without scrollend
  };
  return <a href={href} onClick={go} className={CLS} style={ACTION}><FileText className="size-4" aria-hidden />Detalhes da peça</a>;
}

export function AskAboutPiece() {
  const { chat } = useStore();
  const inner = <><MessageCircle className="size-4" aria-hidden />Ficou com dúvida? Fale com a gente</>;
  return <p className="m-0 mt-4">{chat ? <button type="button" onClick={openChat} className={CLS} style={ACTION}>{inner}</button> : <Link href="/contato/" className={CLS} style={ACTION}>{inner}</Link>}</p>;
}
