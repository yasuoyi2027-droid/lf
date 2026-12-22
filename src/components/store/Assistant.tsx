'use client';
// Help bubble: answers frequent questions by itself (no AI, no message leaves the browser). Everything it says is
// written in the admin (Ofertas e ajuda → Assistente).
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, MessageCircleQuestionMark, SendHorizontal, X } from 'lucide-react';
import type { AssistantItem, AssistantSettings } from '@/lib/offers/types';
import { bestAnswer } from '@/lib/offers/assistant';
import { WaFill } from './icons';
import { useEscape } from './useLockScroll';

type Msg = { id: number; me?: boolean; text: string; link?: { label: string; url: string }; fallback?: boolean };
const ACTION = 'var(--action, var(--color-primary-dark))';

export function Assistant({ data, whatsapp, preview = false }: { data: AssistantSettings; whatsapp: string; preview?: boolean }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(false);
  const [q, setQ] = useState('');
  const n = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pathname = usePathname();
  useEffect(() => { if (!preview) setOpen(false); }, [pathname, preview]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  useEscape(open, () => setOpen(false));
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [msgs, typing]);
  const chips = useMemo(() => { const f = data.items.filter(i => i.featured); return (f.length ? f : data.items).slice(0, 6); }, [data.items]);
  const asked = new Set(msgs.filter(m => m.me).map(m => m.text));
  const wa = data.whatsapp ? whatsapp.replace(/\D/g, '') : '';

  const answer = (question: string, item: AssistantItem | null) => {
    setMsgs(m => [...m, { id: ++n.current, me: true, text: question }]);
    setTyping(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setTyping(false);
      setMsgs(m => [...m, item
        ? { id: ++n.current, text: item.a, ...(item.linkLabel && item.linkUrl ? { link: { label: item.linkLabel, url: item.linkUrl } } : {}) }
        : { id: ++n.current, text: 'Não encontrei essa resposta aqui. Fale com a nossa equipe que a gente te ajuda.', fallback: true }]);
    }, 550);
  };
  const ask = (e: React.FormEvent) => {
    e.preventDefault();
    const text = q.trim().slice(0, 200);
    if (!text || typing) return;
    setQ('');
    answer(text, bestAnswer(text, data.items));
  };

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.section role="dialog" aria-label={data.name} initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 24, scale: 0.96 }} transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className="fixed inset-x-2 bottom-2 z-[60] flex h-[min(620px,calc(100dvh-24px))] origin-bottom-right flex-col overflow-hidden rounded-3xl bg-white shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[380px]" style={{ color: '#2b2b2b' }}>
            <header className="flex items-center gap-3 px-4 py-3.5" style={{ background: 'var(--color-primary)', color: 'var(--color-bg)' }}>
              <span className="grid size-10 place-items-center rounded-full bg-white/15"><MessageCircleQuestionMark className="size-5" aria-hidden /></span>
              <span className="min-w-0 flex-1"><b className="block truncate text-[16px]">{data.name}</b><span className="block text-[12px] opacity-85">Respostas na hora</span></span>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fechar ajuda" className="grid size-11 place-items-center rounded-full border-0 bg-transparent" style={{ color: 'inherit' }}><X className="size-5" /></button>
            </header>
            <div className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-4" style={{ background: 'var(--color-bg)' }} aria-live="polite">
              <Bubble>{data.greeting}</Bubble>
              {msgs.map(m => (
                <Bubble key={m.id} me={m.me}>
                  <span className="whitespace-pre-line">{m.text}</span>
                  {m.link && <Link href={m.link.url} className="mt-2.5 flex w-fit items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-bold" style={{ background: ACTION, color: '#fff' }}>{m.link.label}<ArrowRight className="size-3.5" aria-hidden /></Link>}
                  {m.fallback && (
                    <span className="mt-2.5 flex flex-wrap gap-2">
                      {wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-bold" style={{ background: '#1f7a4a', color: '#fff' }}>Falar no WhatsApp</a>}
                      <Link href="/contato/" className="rounded-full border px-3.5 py-2 text-[13px] font-bold" style={{ borderColor: ACTION, color: ACTION }}>Mandar mensagem</Link>
                    </span>
                  )}
                </Bubble>
              ))}
              {typing && <Bubble><span className="flex gap-1 py-1" aria-label="Escrevendo">{[0, 1, 2].map(i => <motion.span key={i} className="size-2 rounded-full" style={{ background: ACTION }} animate={{ opacity: [0.25, 1, 0.25] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />)}</span></Bubble>}
              {!typing && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {chips.filter(c => !asked.has(c.q)).map(c => (
                    <button key={c.q} type="button" onClick={() => answer(c.q, c)} className="min-h-10 rounded-full border bg-white px-3.5 py-2 text-left text-[13px] font-semibold leading-tight" style={{ borderColor: 'color-mix(in srgb, var(--color-pink) 80%, #fff)', color: ACTION }}>{c.q}</button>
                  ))}
                </div>
              )}
              <div ref={end} />
            </div>
            <form onSubmit={ask} className="flex items-center gap-2 border-t border-black/10 bg-white p-3">
              <input value={q} onChange={e => setQ(e.target.value)} maxLength={200} placeholder="Escreva sua dúvida" aria-label="Escreva sua dúvida" className="h-11 min-w-0 flex-1 rounded-full border border-black/15 bg-white px-4 text-[16px] outline-none sm:text-[14px]" />
              <button type="submit" disabled={!q.trim() || typing} aria-label="Enviar" className="grid size-11 shrink-0 place-items-center rounded-full border-0 disabled:opacity-40" style={{ background: ACTION, color: '#fff' }}><SendHorizontal className="size-[18px]" /></button>
            </form>
            {wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 bg-white pb-3 text-[12px] font-semibold text-black/60"><span className="grid size-5 place-items-center rounded-full bg-[#3fb846] [&_svg]:size-3"><WaFill /></span>Prefere falar com uma pessoa?</a>}
          </motion.section>
        )}
      </AnimatePresence>
      {!open && (
        <motion.button type="button" onClick={() => setOpen(true)} className="wpp" style={{ background: ACTION, color: '#fff', border: 0 }} aria-label={`Abrir ${data.name}: perguntas frequentes`}
          initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.5, type: 'spring', stiffness: 260, damping: 16 }} whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.94 }}>
          <MessageCircleQuestionMark className="size-6" aria-hidden />
        </motion.button>
      )}
    </>
  );
}

function Bubble({ me, children }: { me?: boolean; children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={'w-fit max-w-[86%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-snug ' + (me ? 'ml-auto rounded-br-md' : 'rounded-bl-md bg-white')} style={me ? { background: ACTION, color: '#fff' } : undefined}>{children}</motion.div>
  );
}
