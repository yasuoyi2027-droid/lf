'use client';
// Add-a-part gallery, page selector, versions drawer and the first-time tour.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import { AnimatePresence, motion } from 'motion/react';
import { CreditCard, PartyPopper, Truck, ArrowLeft, Check, ChevronDown, ChevronRight, FileText, History, LayoutGrid, MessageCircle, Package, RotateCcw, Search, ShoppingCart, X, House } from 'lucide-react';
import { SECTIONS, type SectionType } from '@/lib/theme/schema';
import type { VersionInfo } from '@/lib/theme/actions';
import { useEditorData } from './context';
import { SECTION_ICON } from './panels';
import { Btn, Modal, Popover, cx, inputCls } from './ui';
import { pageLabel, type PageSel } from './types';

/* ---------------- add a part ---------------- */

// little drawings of each part, so the choice is visual
function Sketch({ type }: { type: SectionType }) {
  const bar = 'rounded-full bg-[#7a2e3f]/35';
  const box = 'rounded-md bg-[#dcaeb5]/60';
  switch (type) {
    case 'slideshow': return <div className="flex h-full flex-col gap-1.5"><div className={box + ' flex-1'} /><div className="flex justify-center gap-1"><span className="h-1.5 w-3 rounded-full bg-[#7a2e3f]/60" /><span className="h-1.5 w-1.5 rounded-full bg-[#7a2e3f]/30" /><span className="h-1.5 w-1.5 rounded-full bg-[#7a2e3f]/30" /></div></div>;
    case 'services': return <div className="grid h-full grid-cols-3 items-center gap-2">{[0, 1, 2].map(i => <div key={i} className="flex flex-col items-center gap-1"><span className="h-5 w-5 rounded-full border-2 border-[#7a2e3f]/50" /><span className={bar + ' h-1.5 w-8'} /></div>)}</div>;
    case 'product-carousel': return <div className="flex h-full flex-col gap-1.5"><span className={bar + ' mx-auto h-1.5 w-14'} /><div className="grid flex-1 grid-cols-4 gap-1.5">{[0, 1, 2, 3].map(i => <div key={i} className={box} />)}</div></div>;
    case 'collection-grid': return <div className="grid h-full grid-cols-3 gap-1.5">{[0, 1, 2].map(i => <div key={i} className={box + ' flex items-end p-1'}><span className="h-1.5 w-full rounded bg-white/90" /></div>)}</div>;
    case 'image-with-text': return <div className="grid h-full grid-cols-2 gap-2"><div className={box} /><div className="flex flex-col justify-center gap-1.5"><span className={bar + ' h-2 w-16'} /><span className="h-1.5 w-full rounded-full bg-gray-300" /><span className="h-1.5 w-4/5 rounded-full bg-gray-300" /><span className="mt-1 h-3 w-10 rounded-full bg-[#7a2e3f]/60" /></div></div>;
    case 'rich-text': return <div className="flex h-full flex-col items-center justify-center gap-1.5"><span className={bar + ' h-2 w-20'} /><span className="h-1.5 w-28 rounded-full bg-gray-300" /><span className="h-1.5 w-24 rounded-full bg-gray-300" /></div>;
    case 'image-banner': return <div className={box + ' flex h-full flex-col items-center justify-center gap-1'}><span className="h-2 w-16 rounded-full bg-white/90" /><span className="h-3 w-10 rounded-full bg-white" /></div>;
    case 'video': return <div className="grid h-full place-items-center rounded-md bg-gray-800"><span className="grid h-7 w-7 place-items-center rounded-full bg-[#7a2e3f]"><span className="ml-0.5 h-0 w-0 border-y-[5px] border-l-[8px] border-y-transparent border-l-white" /></span></div>;
    case 'instagram': return <div className="flex h-full flex-col items-center justify-center gap-1.5"><span className="h-6 w-6 rounded-lg border-2 border-[#7a2e3f]/60" /><span className={bar + ' h-1.5 w-16'} /><span className="h-3 w-12 rounded-full border border-[#7a2e3f]/60" /></div>;
    case 'newsletter': return <div className="flex h-full flex-col items-center justify-center gap-1.5 rounded-md bg-[#dcaeb5]"><span className="h-2 w-16 rounded-full bg-white/90" /><span className="h-4 w-28 rounded-md bg-white" /></div>;
    case 'testimonials': return <div className="grid h-full grid-cols-3 gap-1.5">{[0, 1, 2].map(i => <div key={i} className="flex flex-col gap-1 rounded-md bg-white p-1.5 ring-1 ring-gray-200"><span className="text-[8px] leading-none text-amber-400">★★★★★</span><span className="h-1 w-full rounded bg-gray-200" /><span className="h-1 w-3/4 rounded bg-gray-200" /></div>)}</div>;
    case 'faq': return <div className="flex h-full flex-col justify-center gap-1.5">{[0, 1, 2].map(i => <div key={i} className="flex items-center justify-between rounded bg-white px-1.5 py-1 ring-1 ring-gray-200"><span className={bar + ' h-1.5 w-14'} /><span className="text-[8px] leading-none text-[#7a2e3f]">⌄</span></div>)}</div>;
    case 'countdown': return <div className="flex h-full items-center justify-center gap-1.5">{['02', '14', '59'].map(n => <span key={n} className="grid h-7 w-7 place-items-center rounded-md bg-[#7a2e3f] text-[10px] font-bold text-white">{n}</span>)}</div>;
    case 'marquee': return <div className="flex h-full items-center overflow-hidden"><div className="w-full whitespace-nowrap bg-[#7a2e3f] py-1.5 text-[8px] font-bold text-white">FRETE GRÁTIS ✦ FRETE GRÁTIS ✦</div></div>;
    case 'notice': return <div className="flex h-full items-center"><div className="flex w-full items-center gap-2 rounded-lg bg-white p-2 ring-1 ring-gray-200"><span className="h-5 w-5 shrink-0 rounded-full bg-[#dcaeb5]" /><span className="flex-1"><span className={bar + ' block h-1.5 w-10'} /><span className="mt-1 block h-1 w-full rounded bg-gray-200" /></span></div></div>;
    case 'small-banner': return <div className="flex h-full items-center"><div className={box + ' h-8 w-full'} /></div>;
    case 'benefits': return <div className="flex h-full flex-col justify-center gap-1.5">{[0, 1, 2].map(i => <div key={i} className="flex items-center gap-1.5"><span className="h-3.5 w-3.5 rounded-full bg-[#dcaeb5]" /><span className={bar + ' h-1.5 w-14'} /></div>)}</div>;
  }
}

export function AddSectionModal({ open, types, onClose, onPick }: { open: boolean; types: SectionType[]; onClose: () => void; onPick: (t: SectionType) => void }) {
  return (
    <Modal open={open} onClose={onClose} title="O que você quer adicionar?" wide>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {types.map((t, i) => {
          const d = SECTIONS[t];
          const I = SECTION_ICON[t];
          return (
            <motion.button key={t} type="button" onClick={() => onPick(t)} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.025 }}
              className="group flex gap-3 rounded-2xl border-2 border-gray-100 bg-white p-3 text-left transition hover:border-[#7a2e3f] hover:shadow-lg active:scale-[.99]">
              <div className="h-[72px] w-28 shrink-0 rounded-xl bg-gray-50 p-2 ring-1 ring-gray-100 transition group-hover:bg-[#dcaeb5]/10"><Sketch type={t} /></div>
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[15px] font-bold text-gray-900"><I className="h-4 w-4 text-[#66253a]" />{d.name}</p>
                <p className="mt-0.5 text-[13px] leading-snug text-gray-500">{d.description}</p>
              </div>
            </motion.button>
          );
        })}
      </div>
    </Modal>
  );
}

/* ---------------- page selector ---------------- */

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function PageSelector({ value, onChange, compact }: { value: PageSel; onChange: (p: PageSel) => void; compact?: boolean }) {
  const { products, collections, pages } = useEditorData();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'main' | 'product' | 'collection' | 'page'>('main');
  const [q, setQ] = useState('');
  const ref = useRef<HTMLButtonElement>(null);
  const pick = (p: PageSel) => { onChange(p); setOpen(false); setStep('main'); setQ(''); };
  const items = useMemo(() => {
    if (step === 'product') return products.filter(p => p.active && (!q || norm(p.title).includes(norm(q)))).slice(0, 60).map(p => ({ key: p.handle, title: p.title, image: p.image, go: () => pick({ kind: 'product', handle: p.handle, title: p.title }) }));
    if (step === 'collection') return collections.filter(c => c.count > 0 && (!q || norm(c.title).includes(norm(q)))).map(c => ({ key: c.path, title: c.title, image: c.image, depth: c.depth, go: () => pick({ kind: 'collection', path: c.path, title: c.title }) }));
    if (step === 'page') return pages.filter(p => !q || norm(p.title).includes(norm(q))).map(p => ({ key: String(p.id), title: p.visible ? p.title : `${p.title} (escondida da loja)`, image: null, go: () => pick({ kind: 'page', id: p.id, handle: p.handle, title: p.title }) }));
    return [];
  }, [step, q, products, collections, pages]); // eslint-disable-line react-hooks/exhaustive-deps -- pick is stable enough
  const main: { icon: typeof House; label: string; sub: string; on: boolean; go: () => void; more?: boolean }[] = [
    { icon: House, label: 'Página inicial', sub: 'Banners, vitrines e tudo da primeira página', on: value.kind === 'home', go: () => pick({ kind: 'home' }) },
    { icon: Package, label: 'Página de produto', sub: 'Escolha um produto para ver', on: value.kind === 'product', go: () => setStep('product'), more: true },
    { icon: LayoutGrid, label: 'Página de categoria', sub: 'Lista de produtos com filtros', on: value.kind === 'collection', go: () => setStep('collection'), more: true },
    { icon: ShoppingCart, label: 'Carrinho', sub: 'A gaveta que abre ao comprar', on: value.kind === 'cart', go: () => pick({ kind: 'cart' }) },
    { icon: CreditCard, label: 'Finalizar compra', sub: 'Onde a cliente coloca os dados e paga', on: value.kind === 'checkout', go: () => pick({ kind: 'checkout' }) },
    { icon: PartyPopper, label: 'Página de obrigado', sub: 'Aparece depois da compra', on: value.kind === 'thanks', go: () => pick({ kind: 'thanks' }) },
    { icon: Truck, label: 'Rastrear pedido', sub: 'Onde a cliente acompanha a entrega', on: value.kind === 'tracking', go: () => pick({ kind: 'tracking' }) },
    { icon: MessageCircle, label: 'Contato', sub: 'Página de atendimento', on: value.kind === 'contact', go: () => pick({ kind: 'contact' }) },
    { icon: FileText, label: 'Páginas de texto', sub: 'Trocas, dúvidas, sobre nós…', on: value.kind === 'page', go: () => setStep('page'), more: true },
  ];
  return (
    <>
      <button ref={ref} onClick={() => { setOpen(o => !o); setStep('main'); }} data-tour="pages" aria-label={`Página que está editando: ${pageLabel(value)}`} title={pageLabel(value)}
        className={cx('flex h-11 min-w-0 items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 text-left shadow-sm transition hover:border-gray-300', compact ? 'shrink-0' : 'w-72')}>
        {compact ? (() => { const I = (main.find(m => m.on) ?? main[0]).icon; return <I className="h-5 w-5 text-gray-700" />; })() : (
          <span className="min-w-0 flex-1">
            <span className="block text-[11px] font-semibold uppercase leading-none tracking-wide text-gray-400">Editando</span>
            <span className="block truncate text-[14px] font-bold text-gray-900">{pageLabel(value)}</span>
          </span>
        )}
        <ChevronDown className={cx('h-4 w-4 shrink-0 text-gray-500 transition', open && 'rotate-180')} />
      </button>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={360}>
        <AnimatePresence mode="wait" initial={false}>
          {step === 'main' ? (
            <motion.div key="main" initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -20, opacity: 0 }} transition={{ duration: 0.15 }} className="max-h-[calc(100dvh-90px)] overflow-y-auto p-2">
              <p className="px-2 pb-1 pt-1 text-[13px] font-semibold text-gray-500">Qual página você quer arrumar?</p>
              {main.map(m => (
                <button key={m.label} onClick={m.go} className={cx('flex w-full items-center gap-3 rounded-xl p-2.5 text-left hover:bg-gray-50', m.on && 'bg-[#dcaeb5]/15')}>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#dcaeb5]/25 text-[#5a1f2d]"><m.icon className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold text-gray-900">{m.label}</span><span className="block truncate text-[12px] text-gray-500">{m.sub}</span></span>
                  {m.more ? <ChevronRight className="h-4 w-4 text-gray-400" /> : m.on ? <Check className="h-4 w-4 text-[#66253a]" /> : null}
                </button>
              ))}
            </motion.div>
          ) : (
            <motion.div key={step} initial={{ x: 20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 20, opacity: 0 }} transition={{ duration: 0.15 }} className="p-2">
              <div className="flex items-center gap-1 pb-2">
                <button onClick={() => { setStep('main'); setQ(''); }} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-gray-100" aria-label="Voltar"><ArrowLeft className="h-5 w-5" /></button>
                <p className="text-[15px] font-bold text-gray-900">{step === 'product' ? 'Escolha um produto' : step === 'collection' ? 'Escolha uma categoria' : 'Escolha uma página'}</p>
              </div>
              <div className="relative px-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar pelo nome" className={inputCls + ' h-11 pl-10'} />
              </div>
              <div className="mt-2 max-h-80 overflow-y-auto">
                {items.length === 0 && <p className="py-8 text-center text-[13px] text-gray-500">Nada encontrado.</p>}
                {items.map(it => (
                  <button key={it.key} onClick={it.go} style={{ paddingLeft: 8 + ('depth' in it ? (it.depth as number) * 14 : 0) }} className="flex w-full items-center gap-3 rounded-xl py-2 pr-2 text-left hover:bg-gray-50">
                    {step !== 'page' ? (
                      <span className="relative h-11 w-9 shrink-0 overflow-hidden rounded-lg bg-gray-100">{it.image && <Image src={it.image} alt="" fill sizes="40px" className="object-cover" />}</span>
                    ) : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-gray-100 text-gray-500"><FileText className="h-4 w-4" /></span>}
                    <span className="min-w-0 flex-1 truncate text-[14px] text-gray-800">{it.title}</span>
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Popover>
    </>
  );
}

/* ---------------- versions ---------------- */

const fmt = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export function VersionsDrawer({ open, onClose, load, onRestore }: { open: boolean; onClose: () => void; load: () => Promise<VersionInfo[]>; onRestore: (id: string) => void }) {
  const [list, setList] = useState<VersionInfo[] | null>(null);
  useEffect(() => { if (open) { setList(null); load().then(setList); } }, [open, load]);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[140]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-gray-900/30" onClick={onClose} />
          <motion.aside initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 40 }}
            className="absolute inset-y-0 right-0 flex w-full max-w-sm flex-col bg-white shadow-2xl">
            <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-4">
              <History className="h-5 w-5 text-[#66253a]" />
              <div className="flex-1"><h2 className="text-[17px] font-bold text-gray-900">Versões publicadas</h2><p className="text-[12px] text-gray-500">As 10 últimas vezes que a loja foi publicada.</p></div>
              <button onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full text-gray-500 hover:bg-gray-100" aria-label="Fechar"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              {!list ? <div className="grid place-items-center py-16"><span className="h-8 w-8 animate-spin rounded-full border-[3px] border-[#7a2e3f]/25 border-t-[#7a2e3f]" /></div>
                : list.length === 0 ? <p className="px-4 py-14 text-center text-[14px] text-gray-500">Nenhuma versão ainda. Cada vez que você clicar em <b>Publicar</b>, uma cópia fica guardada aqui.</p>
                  : list.map((v, i) => (
                    <div key={v.id} className="mb-2 flex items-center gap-3 rounded-2xl border border-gray-100 p-3">
                      <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', i === 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-100 text-gray-500')}>{i === 0 ? <Check className="h-5 w-5" /> : <History className="h-5 w-5" />}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-semibold text-gray-900">{v.label || fmt(v.at)}</p>
                        <p className="text-[12px] text-gray-500">{i === 0 ? 'No ar agora · ' : ''}por {v.by}</p>
                      </div>
                      {i > 0 && <Btn className="h-10 px-3" onClick={() => onRestore(v.id)}><RotateCcw className="h-4 w-4" /> Voltar</Btn>}
                    </div>
                  ))}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/* ---------------- first-time tour ---------------- */

const STEPS = [
  { sel: '[data-tour="preview"]', title: 'Clique em qualquer parte da loja', text: 'É só clicar no banner, numa vitrine ou no rodapé que as opções aparecem aqui do lado.' },
  { sel: '[data-tour="tree"]', title: 'Arraste para mudar a ordem', text: 'Segure nos pontinhos ⋮⋮ e arraste. O olho esconde a parte sem apagar.' },
  { sel: '[data-tour="pages"]', title: 'Arrume outras páginas', text: 'Aqui você troca para a página de produto, de categoria, o carrinho e o contato.' },
  { sel: '[data-tour="publish"]', title: 'Quando terminar, clique em Publicar', text: 'Tudo é salvo sozinho, mas as clientes só veem as mudanças depois que você publicar.' },
];

export function Tour({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const upd = () => setRect(document.querySelector(STEPS[i].sel)?.getBoundingClientRect() ?? null);
    upd();
    const t = setInterval(upd, 300);
    addEventListener('resize', upd);
    return () => { clearInterval(t); removeEventListener('resize', upd); };
  }, [open, i]);
  if (!open || typeof document === 'undefined') return null;
  const s = STEPS[i];
  const pad = 8;
  const r = rect ?? new DOMRect(innerWidth / 2 - 100, innerHeight / 2 - 50, 200, 100);
  const cardW = 320;
  const below = r.bottom + 200 < innerHeight;
  const left = Math.max(12, Math.min(r.left + r.width / 2 - cardW / 2, innerWidth - cardW - 12));
  const right = r.width > innerWidth * 0.5; // big targets (the preview): put the card inside
  const top = right ? r.top + 24 : below ? r.bottom + 14 : Math.max(12, r.top - 190);
  const next = () => (i < STEPS.length - 1 ? setI(i + 1) : onClose());
  return createPortal(
    <div className="fixed inset-0 z-[300]">
      <motion.div className="absolute rounded-2xl" animate={{ left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 }} transition={{ type: 'spring', stiffness: 260, damping: 30 }}
        style={{ boxShadow: '0 0 0 9999px rgba(17,24,39,.55)', outline: '3px solid #fff' }} />
      <motion.div key={i} initial={{ opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className="absolute rounded-2xl bg-white p-5 shadow-2xl" style={{ left, top, width: cardW }}>
        <p className="text-[12px] font-bold uppercase tracking-wider text-[#7a2e3f]">Passo {i + 1} de {STEPS.length}</p>
        <p className="mt-1 text-[18px] font-bold leading-tight text-gray-900">{s.title}</p>
        <p className="mt-1.5 text-[14px] leading-snug text-gray-600">{s.text}</p>
        <div className="mt-4 flex items-center gap-2">
          <div className="flex flex-1 gap-1.5">{STEPS.map((_, k) => <span key={k} className={cx('h-2 rounded-full transition-all', k === i ? 'w-6 bg-[#66253a]' : 'w-2 bg-gray-200')} />)}</div>
          <button onClick={onClose} className="h-10 rounded-xl px-3 text-[14px] font-semibold text-gray-500 hover:bg-gray-100">Pular</button>
          <Btn variant="primary" onClick={next}>{i < STEPS.length - 1 ? 'Próximo' : 'Entendi!'}</Btn>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
