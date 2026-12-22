'use client';
// Live chat on the store: a person answers from /admin/atendimento/. Asks for news every few seconds while it is open.
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MessageCircleMore, SendHorizontal, X } from 'lucide-react';
import { MAX_MESSAGE, type ChatMsg, type ChatSettings, type ChatState } from '@/lib/chat/types';
import { brl } from '@/lib/money';
import { useEscape } from './useLockScroll';

const ACTION = 'var(--action, var(--color-primary-dark))';
const HAS_CHAT = 'lf_chat_on'; // this browser already talked to the store: keep looking for answers with the chat closed
export const CHAT_OPEN_EVENT = 'lf:chat';
/** Opens the chat from anywhere ("Falar com a gente"). */
export const openChat = () => window.dispatchEvent(new Event(CHAT_OPEN_EVENT));

type Props = { data: Omit<ChatSettings, 'quickReplies' | 'enabled'>; preview?: boolean };
const hour = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const day = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', timeZone: 'America/Sao_Paulo' });

export function ChatWidget({ data, preview = false }: Props) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<Omit<ChatState, 'messages'> | null>(preview ? { online: true, agent: null, chat: null } : null);
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [sending, setSending] = useState('');
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [unread, setUnread] = useState(0);
  const pathname = usePathname();
  const last = useRef(0);
  const busy = useRef(false);
  const typedAt = useRef(0);
  const body = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useEscape(open, () => setOpen(false));

  const refresh = useCallback(async (isOpen: boolean) => {
    if (preview || busy.current) return;
    busy.current = true;
    try {
      const r = await fetch(`/api/store/chat/?after=${last.current}&open=${isOpen ? 1 : 0}&page=${encodeURIComponent(location.pathname)}`, { cache: 'no-store' });
      if (!r.ok) return;
      const { messages, ...s } = (await r.json()) as ChatState;
      setState(s);
      setUnread(s.chat?.unread ?? 0);
      try { if (s.chat) localStorage.setItem(HAS_CHAT, '1'); else localStorage.removeItem(HAS_CHAT); } catch { /* ignore */ }
      if (isOpen && messages.length) {
        last.current = Math.max(last.current, messages[messages.length - 1].id);
        setMsgs(m => { const have = new Set(m.map(x => x.id)); return [...m, ...messages.filter(x => !have.has(x.id))]; });
      }
    } catch { /* offline: next round */ } finally { busy.current = false; }
  }, [preview]);

  // open: every 3.5 s. Closed: every 30 s, only for who already has a conversation
  useEffect(() => {
    if (preview) return;
    const has = () => { try { return localStorage.getItem(HAS_CHAT) === '1'; } catch { return false; } };
    if (open || has()) refresh(open);
    const t = setInterval(() => { if (!document.hidden && (open || has())) refresh(open); }, open ? 3500 : 30_000);
    return () => clearInterval(t);
  }, [open, refresh, preview]);

  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(CHAT_OPEN_EVENT, on);
    if (new URLSearchParams(location.search).get('atendimento') === '1') on(); // link of the "respondemos você" e-mail
    return () => window.removeEventListener(CHAT_OPEN_EVENT, on);
  }, []);
  // on the phone the chat covers the page: following a product link closes it
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) { setLastPath(pathname); if (!preview && typeof window !== 'undefined' && window.innerWidth < 640) setOpen(false); }

  useEffect(() => { const el = body.current; if (el) el.scrollTo({ top: el.scrollHeight }); }, [msgs.length, sending, state?.chat?.typing, open]);

  const post = async (payload: object): Promise<string | null> => {
    try {
      const r = await fetch('/api/store/chat/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      return j.ok ? null : j.error || 'Não foi possível enviar. Tente de novo.';
    } catch { return 'Sem conexão. Tente de novo.'; }
  };
  const send = async () => {
    const message = text.trim();
    if (!message || sending || preview) return;
    setText(''); setError(''); setSending(message);
    const e = await post({ do: 'send', message });
    if (e) { setError(e); setText(message); } else { busy.current = false; await refresh(true); }
    setSending('');
    input.current?.focus();
  };
  const typing = () => {
    if (preview || !state?.chat || Date.now() - typedAt.current < 4000) return;
    typedAt.current = Date.now();
    post({ do: 'typing' });
  };

  const online = !!state?.online;
  const status = !state ? 'Abrindo…' : online ? `${state.agent ?? 'Equipe'} está online` : data.hours || 'Responde assim que voltar';
  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.section role="dialog" aria-label={data.name} initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 24, scale: 0.96 }} transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className="fixed inset-x-2 bottom-2 z-[60] flex h-[min(620px,calc(100dvh-24px))] origin-bottom-right flex-col overflow-hidden rounded-3xl bg-white shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[380px]" style={{ color: '#2b2b2b' }}>
            <header className="flex items-center gap-3 px-4 py-3.5" style={{ background: 'var(--color-primary)', color: 'var(--color-bg)' }}>
              <span className="relative grid size-10 place-items-center rounded-full bg-white/15 text-[16px] font-bold">
                {state?.agent ? state.agent[0].toUpperCase() : <MessageCircleMore className="size-5" aria-hidden />}
                {state && <span className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full border-2" style={{ borderColor: 'var(--color-primary)', background: online ? '#3ecf8e' : '#c9c2c4' }} aria-hidden />}
              </span>
              <span className="min-w-0 flex-1"><b className="block truncate text-[16px]">{data.name}</b><span className="block truncate text-[12px] opacity-90">{status}</span></span>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fechar atendimento" className="grid size-11 place-items-center rounded-full border-0 bg-transparent" style={{ color: 'inherit' }}><X className="size-5" /></button>
            </header>

            <div ref={body} className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-4" style={{ background: 'var(--color-bg)' }} aria-live="polite">
              {!state && <span className="block h-10 w-2/3 animate-pulse rounded-2xl bg-white" />}
              {state && <Bubble>{state.chat || online ? data.welcome : data.offline}</Bubble>}
              {state && !state.chat && <StartForm online={online} me={state.me ?? null} disabled={preview} onStart={async f => { const e = await post({ do: 'start', ...f, page: location.pathname }); if (!e) { busy.current = false; await refresh(true); } return e; }} />}
              {state?.chat && msgs.map((m, i) => {
                const d = day.format(new Date(m.at));
                return (
                  <div key={m.id} className="space-y-2.5">
                    {(i === 0 || day.format(new Date(msgs[i - 1].at)) !== d) && <p className="m-0 pt-1 text-center text-[11px] font-semibold text-black/45">{d}</p>}
                    {m.sender === 'system' ? <p className="m-0 text-center text-[12px] text-black/55">{m.body}</p> : (
                      <Bubble me={m.sender === 'customer'}>
                        {m.sender === 'store' && m.author && <span className="mb-0.5 block text-[11px] font-bold" style={{ color: ACTION }}>{m.author}</span>}
                        {m.product && (
                          <Link href={`/produtos/${m.product.handle}/`} className="mb-1.5 flex w-full items-center gap-2.5 rounded-xl border border-black/10 p-2">
                            <span className="relative block h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-black/5">{m.product.imageUrl && <Image src={m.product.imageUrl} alt="" fill sizes="48px" className="object-cover" />}</span>
                            <span className="min-w-0"><b className="line-clamp-2 block text-[13px] leading-tight">{m.product.title}</b><span className="mt-0.5 block text-[13px]">{m.product.available ? brl(m.product.priceCents) : 'Esgotado'}</span></span>
                          </Link>
                        )}
                        {m.body && <span className="whitespace-pre-line [overflow-wrap:anywhere]"><Linkified text={m.body} /></span>}
                        <span className="mt-0.5 block text-right text-[10px] opacity-60">{hour.format(new Date(m.at))}</span>
                      </Bubble>
                    )}
                  </div>
                );
              })}
              {sending && <Bubble me><span className="whitespace-pre-line opacity-70 [overflow-wrap:anywhere]">{sending}</span></Bubble>}
              {state?.chat?.typing && <Bubble><span className="flex gap-1 py-1" role="img" aria-label="Escrevendo">{[0, 1, 2].map(i => <motion.span key={i} className="size-2 rounded-full" style={{ background: ACTION }} animate={{ opacity: [0.25, 1, 0.25] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />)}</span></Bubble>}
              {state?.chat && !online && msgs[msgs.length - 1]?.sender === 'customer' && <p className="m-0 text-center text-[12px] leading-snug text-black/60">Recebemos! {state.chat.hasContact ? 'A gente responde aqui e no seu contato.' : 'Deixe a página aberta ou volte aqui para ver a resposta.'}</p>}
            </div>

            {error && <p className="m-0 bg-red-50 px-4 py-2 text-[13px] text-red-800" role="alert">{error}</p>}
            {state?.chat && (
              <form onSubmit={e => { e.preventDefault(); send(); }} className="flex items-end gap-2 border-t border-black/10 bg-white p-3">
                <textarea ref={input} rows={1} value={text} maxLength={MAX_MESSAGE} placeholder="Escreva sua mensagem" aria-label="Escreva sua mensagem"
                  onChange={e => { setText(e.target.value); typing(); }}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(); } }}
                  className="max-h-28 min-h-11 min-w-0 flex-1 resize-none rounded-3xl border border-black/15 bg-white px-4 py-2.5 text-[16px] leading-snug outline-none [field-sizing:content] focus:border-black/40 sm:text-[14px]" />
                <button type="submit" disabled={!text.trim() || !!sending} aria-label="Enviar" className="grid size-11 shrink-0 place-items-center rounded-full border-0 disabled:opacity-40" style={{ background: ACTION, color: '#fff' }}><SendHorizontal className="size-5" /></button>
              </form>
            )}
          </motion.section>
        )}
      </AnimatePresence>
      {!open && (
        <motion.button type="button" onClick={() => setOpen(true)} className="wpp" style={{ background: ACTION, color: '#fff', border: 0 }} aria-label={unread ? `Abrir atendimento: ${unread} ${unread === 1 ? 'resposta nova' : 'respostas novas'}` : 'Falar com o atendimento'}
          initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.5, type: 'spring', stiffness: 260, damping: 16 }} whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.94 }}>
          <MessageCircleMore className="size-6" aria-hidden />
          {unread > 0 && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#d92d3a] px-1 text-[11px] font-bold text-white">{unread > 9 ? '9+' : unread}</motion.span>}
        </motion.button>
      )}
    </>
  );
}

function StartForm({ online, me, disabled, onStart }: { online: boolean; me: { name: string; contact: string } | null; disabled: boolean; onStart: (f: { name: string; contact: string; message: string; website: string }) => Promise<string | null> }) {
  const [f, setF] = useState({ name: me?.name ?? '', contact: me?.contact ?? '', message: '', website: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const field = 'mt-1 block w-full rounded-xl border border-black/15 bg-white px-3.5 text-[16px] font-normal outline-none focus:border-black/40 sm:text-[14px]';
  return (
    <form className="space-y-3 rounded-2xl bg-white p-4" onSubmit={async e => {
      e.preventDefault();
      if (disabled || busy) return;
      setBusy(true); setError('');
      const r = await onStart(f);
      setBusy(false);
      if (r) setError(r);
    }}>
      <label className="block text-[13px] font-semibold">Seu nome<input required minLength={2} maxLength={80} autoComplete="given-name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} className={field + ' h-11'} /></label>
      <label className="block text-[13px] font-semibold">WhatsApp ou e-mail{online && <span className="font-normal text-black/55"> (opcional)</span>}
        <input required={!online} maxLength={200} autoComplete="email" value={f.contact} onChange={e => setF({ ...f, contact: e.target.value })} className={field + ' h-11'} /></label>
      <label className="block text-[13px] font-semibold">Como podemos ajudar?<textarea required maxLength={MAX_MESSAGE} rows={3} value={f.message} onChange={e => setF({ ...f, message: e.target.value })} className={field + ' resize-none py-2.5'} /></label>
      <input tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={e => setF({ ...f, website: e.target.value })} className="absolute -left-[9999px] h-0 w-0 opacity-0" />
      {error && <p className="m-0 text-[13px] text-red-700" role="alert">{error}</p>}
      <button type="submit" disabled={busy} className="h-12 w-full rounded-full border-0 text-[15px] font-bold disabled:opacity-60" style={{ background: ACTION, color: '#fff' }}>{busy ? 'Enviando…' : online ? 'Começar conversa' : 'Deixar mensagem'}</button>
    </form>
  );
}

/** Text with https links turned into links (nothing else is interpreted). */
export function Linkified({ text }: { text: string }) {
  return <>{text.split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)])/g).map((t, i) => (i % 2 ? <a key={i} href={t} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2" style={{ textDecoration: 'underline' }}>{t}</a> : t))}</>;
}

function Bubble({ me, children }: { me?: boolean; children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={'w-fit max-w-[86%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-snug ' + (me ? 'ml-auto rounded-br-md' : 'rounded-bl-md bg-white')} style={me ? { background: ACTION, color: '#fff' } : undefined}>
      {children}
    </motion.div>
  );
}
