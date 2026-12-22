'use client';
// Atendimento: conversations on the left, the open one in the middle, who she is on the right.
import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Check, ExternalLink, Headset, Mail, MessageCircleMore, Package, Phone, RotateCcw, Search, SendHorizontal, Settings2, ShieldAlert, ShieldCheck, Shirt, Trash2, Zap } from 'lucide-react';
import { MAX_MESSAGE, type ChatMsg, type InboxChat, type InboxThread } from '@/lib/chat/types';
import { fmtDateTime, fmtRelative } from '@/lib/admin/format';
import { brl } from '@/lib/money';
import { Linkified } from '@/components/store/ChatWidget';
import { Avatar, EmptyState, btn, cx, inputCls, selectCls } from '../ui/basic';
import { Button, Switch } from '../ui/controls';
import { useConfirm, useToast } from '../ui/feedback';
import { ProductPickerModal, type PickerProduct } from '../ui/product-picker';
import { setChatAvailable } from './pulse';

const URL_ = '/admin/atendimento-dados/';
const ORDER: Record<string, string> = { pending: 'Esperando pagamento', paid: 'Pago', processing: 'Separando', shipped: 'Enviado', delivered: 'Entregue', cancelled: 'Cancelado', refunded: 'Devolvido' };
const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const dayFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', timeZone: 'America/Sao_Paulo' });

type Props = {
  me: { id: string; support: boolean; available: boolean }; enabled: boolean; quickReplies: string[]; products: PickerProduct[]; team: { id: string; name: string }[]; initialChat: number | null;
};

export function ChatDesk({ me, enabled, quickReplies, products, team, initialChat }: Props) {
  const toast = useToast();
  const confirm = useConfirm();
  const [available, setAvailable] = useState(me.available);
  const [tab, setTab] = useState<'abertas' | 'encerradas'>('abertas');
  const [q, setQ] = useState('');
  const [list, setList] = useState<InboxChat[] | null>(null);
  const [sel, setSel] = useState<number | null>(initialChat);
  const [info, setInfo] = useState<Omit<InboxThread, 'messages' | 'more'> | null>(null);
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [more, setMore] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [picking, setPicking] = useState(false);
  const [quick, setQuick] = useState(false);
  const last = useRef(0);
  const current = useRef<number | null>(initialChat);
  const round = useRef(0);
  const typedAt = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  const load = useCallback(async () => {
    const id = current.current, mine = ++round.current;
    const p = new URLSearchParams({ ver: tab, q, ...(id ? { c: String(id), after: String(last.current) } : {}) });
    try {
      const r = await fetch(`${URL_}?${p}`, { cache: 'no-store' });
      if (r.status === 401) { location.reload(); return; }
      if (!r.ok) return;
      const j = (await r.json()) as { chats: InboxChat[]; thread: InboxThread | null };
      if (mine !== round.current || id !== current.current) return; // an older answer arrived late
      setList(j.chats);
      if (id && !j.thread) { current.current = null; setSel(null); return; }
      if (j.thread) {
        const { messages, more: m, ...rest } = j.thread;
        setInfo(rest);
        if (last.current === 0) setMore(m);
        if (messages.length) {
          last.current = messages[messages.length - 1].id;
          setMsgs(old => { const have = new Set(old.map(x => x.id)); return [...old, ...messages.filter(x => !have.has(x.id))]; });
        }
      }
    } catch { /* offline: next round */ }
  }, [tab, q]);

  useEffect(() => {
    const first = setTimeout(load, q ? 250 : 0);
    const t = setInterval(() => { if (!document.hidden) load(); }, 3500);
    const back = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', back);
    return () => { clearTimeout(first); clearInterval(t); document.removeEventListener('visibilitychange', back); };
  }, [load, q]);

  const openChat = (id: number | null) => {
    if (id === current.current) return;
    current.current = id; last.current = 0;
    setSel(id); setMsgs([]); setInfo(null); setMore(false); setText(''); setQuick(false);
    window.history.replaceState(null, '', id ? `?c=${id}` : location.pathname);
    load();
  };
  const older = async () => {
    const el = box.current, h = el?.scrollHeight ?? 0;
    const r = await fetch(`${URL_}?c=${sel}&before=${msgs[0]?.id}`, { cache: 'no-store' }).then(x => x.json() as Promise<{ messages: ChatMsg[]; more: boolean }>).catch(() => null);
    if (!r) return;
    keep.current = true;
    setMsgs(m => [...r.messages, ...m]); setMore(r.more);
    requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - h; });
  };
  const keep = useRef(false);
  useEffect(() => { if (keep.current) { keep.current = false; return; } const el = box.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs.length, info?.typing, sel]);

  const post = async (body: object): Promise<boolean> => {
    try {
      const r = await fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (r.ok) return true;
      toast.error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? 'Não deu certo. Tente de novo.');
    } catch { toast.error('Sem conexão. Tente de novo.'); }
    return false;
  };
  const send = async (message: string, productId: number | null = null) => {
    if (!sel || sending || (!message.trim() && !productId)) return;
    setSending(true);
    const ok = await post({ do: 'send', id: sel, message: message.trim(), productId });
    if (ok) { if (!productId) setText(''); await load(); }
    setSending(false);
    input.current?.focus();
  };
  const act = async (body: object) => { if (await post(body)) load(); };
  const toggle = async (on: boolean) => { setAvailable(on); if (!(await setChatAvailable(on))) { setAvailable(!on); toast.error('Não deu certo. Tente de novo.'); } };

  return (
    <div>
      <div className={cx('mb-4 flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-4 py-3 transition-colors', sel ? 'hidden lg:flex' : 'flex', available && enabled ? 'border-emerald-200 bg-emerald-50' : 'border-gray-200 bg-white')}>
        <span className={cx('h-2.5 w-2.5 rounded-full', available && enabled ? 'bg-emerald-500' : 'bg-gray-300')} aria-hidden />
        <p className="min-w-[70%] flex-1 text-[13px] text-gray-700 sm:min-w-0">
          {!enabled ? <><b className="text-gray-900">O chat está desligado na loja.</b> {me.support ? 'Peça para a dona da loja ligar.' : <Link className="font-medium text-[#66253a] underline" href="/admin/atendimento/configurar/">Ligar o chat</Link>}</>
            : available ? <><b className="text-gray-900">Você está online.</b> As clientes veem que tem gente atendendo. Deixe o painel aberto.</> : <><b className="text-gray-900">Você está offline.</b> As clientes ainda podem deixar mensagem.</>}
        </p>
        {enabled && <Switch checked={available} onChange={toggle} label={<b className="text-[13px]">Estou atendendo</b>} />}
        {!me.support && <Link href="/admin/atendimento/configurar/" className={btn('secondary', 'sm')}><Settings2 className="h-3.5 w-3.5" /> Configurar</Link>}
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200/80 bg-white shadow-sm lg:grid lg:h-[calc(100dvh-230px)] lg:min-h-[520px] lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)_270px]">
        {/* list */}
        <div className={cx('min-h-0 flex-col lg:flex lg:border-r lg:border-gray-100', sel ? 'hidden' : 'flex')}>
          <div className="flex gap-1 border-b border-gray-100 p-2" role="tablist">
            {(['abertas', 'encerradas'] as const).map(t => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setList(null); }} className={cx('h-9 flex-1 rounded-lg text-[13px] font-medium capitalize', tab === t ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100')}>{t}</button>)}
          </div>
          <div className="relative border-b border-gray-100 p-2">
            <Search className="pointer-events-none absolute left-5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar nome ou contato" aria-label="Buscar conversa" className={inputCls + ' pl-9'} />
          </div>
          <ul className="min-h-[240px] flex-1 overflow-y-auto">
            {list === null && [0, 1, 2].map(i => <li key={i} className="flex gap-3 px-4 py-3"><span className="h-9 w-9 animate-pulse rounded-full bg-gray-100" /><span className="flex-1 space-y-2 pt-1"><span className="block h-3 w-1/2 animate-pulse rounded bg-gray-100" /><span className="block h-3 w-full animate-pulse rounded bg-gray-100" /></span></li>)}
            {list?.length === 0 && <li><EmptyState compact icon={MessageCircleMore} title={q ? 'Nada encontrado' : tab === 'abertas' ? 'Nenhuma conversa aberta' : 'Nenhuma conversa encerrada'} description={q || tab !== 'abertas' ? undefined : 'Quando uma cliente chamar na loja, a conversa aparece aqui com um aviso sonoro.'} /></li>}
            {list?.map(c => (
              <li key={c.id}>
                <button type="button" onClick={() => openChat(c.id)} aria-current={sel === c.id ? 'true' : undefined} className={cx('flex w-full items-start gap-3 border-b border-gray-100 px-4 py-3 text-left transition-colors', sel === c.id ? 'bg-[#f5f1f2]' : 'hover:bg-gray-50')}>
                  <span className="relative"><Avatar name={c.name} size={36} />{c.here && <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" title="Está na loja agora" />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2"><span className={cx('truncate text-[13px]', c.unread ? 'font-bold text-gray-900' : 'font-medium text-gray-800')}>{c.name}</span><span className="shrink-0 text-[11px] text-gray-400">{fmtRelative(c.lastAt)}</span></span>
                    <span className="mt-0.5 flex items-center gap-2"><span className={cx('min-w-0 flex-1 truncate text-xs', c.unread ? 'font-medium text-gray-800' : 'text-gray-500')}>{c.lastSender === 'store' && 'Você: '}{c.last}</span>
                      {c.unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#7a2e3f] px-1.5 text-[11px] font-bold text-white">{c.unread > 9 ? '9+' : c.unread}</span>}</span>
                    {c.assignedName && c.assignedTo !== me.id && <span className="mt-0.5 block text-[11px] text-gray-400">Com {c.assignedName}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* conversation */}
        <div className={cx('min-h-0 min-w-0 flex-col lg:flex', sel ? 'flex h-[calc(100dvh-190px)] min-h-[420px] lg:h-auto' : 'hidden')}>
          {!sel ? <div className="grid flex-1 place-items-center"><EmptyState icon={Headset} title="Escolha uma conversa" description="Clique em uma conversa ao lado para responder." /></div> : <>
            <div className="flex items-center gap-2 border-b border-gray-100 px-2 py-2 sm:px-3">
              <button type="button" onClick={() => openChat(null)} aria-label="Voltar para as conversas" className="grid h-10 w-10 place-items-center rounded-lg text-gray-600 hover:bg-gray-100 lg:hidden"><ArrowLeft className="h-5 w-5" /></button>
              <span className="min-w-0 flex-1 pl-1"><b className="block truncate text-sm text-gray-900">{info?.name ?? '…'}</b><span className={cx('block truncate text-xs', info?.here ? 'text-emerald-700' : 'text-gray-500')}>{!info ? '' : info.typing ? 'Escrevendo…' : info.here ? 'Está na loja agora' : info.seenAt ? `Visto ${fmtRelative(info.seenAt)}` : ''}</span></span>
              {info?.status === 'open' ? <Button size="sm" onClick={() => act({ do: 'status', id: sel, status: 'closed' })}><Check className="h-3.5 w-3.5" /> Encerrar</Button> : info && <Button size="sm" onClick={() => act({ do: 'status', id: sel, status: 'open' })}><RotateCcw className="h-3.5 w-3.5" /> Reabrir</Button>}
            </div>
            <div ref={box} className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain bg-gray-50/70 p-3 sm:p-4">
              {more && <div className="text-center"><button type="button" onClick={older} className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-gray-600 shadow-sm ring-1 ring-gray-200 hover:bg-gray-50">Ver mensagens antigas</button></div>}
              {msgs.map((m, i) => {
                const d = dayFmt.format(new Date(m.at));
                const store = m.sender === 'store';
                return (
                  <div key={m.id}>
                    {(i === 0 || dayFmt.format(new Date(msgs[i - 1].at)) !== d) && <p className="py-2 text-center text-[11px] font-medium text-gray-400">{d}</p>}
                    {m.sender === 'system' ? <p className="py-1 text-center text-xs text-gray-500">{m.body} {m.author && `(${m.author})`}</p> : (
                      <div className={cx('w-fit max-w-[82%] rounded-2xl px-3.5 py-2 text-[14px] leading-snug', store ? 'ml-auto rounded-br-md bg-[#5a1f2d] text-white' : 'rounded-bl-md bg-white text-gray-900 shadow-sm ring-1 ring-gray-200/70')}>
                        {m.product && (
                          <a href={`/produtos/${m.product.handle}/`} target="_blank" rel="noreferrer" className={cx('mb-1 flex items-center gap-2.5 rounded-xl p-1.5', store ? 'bg-white/10' : 'bg-gray-50')}>
                            <span className="relative h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-black/10">{m.product.imageUrl && <Image src={m.product.imageUrl} alt="" fill sizes="44px" className="object-cover" />}</span>
                            <span className="min-w-0 text-[13px]"><b className="line-clamp-2 font-semibold leading-tight">{m.product.title}</b>{brl(m.product.priceCents)}</span>
                          </a>
                        )}
                        {m.body && <span className="whitespace-pre-line [overflow-wrap:anywhere]"><Linkified text={m.body} /></span>}
                        <span className={cx('mt-0.5 block text-right text-[10px]', store ? 'text-white/65' : 'text-gray-400')}>{store && m.author ? `${m.author} · ` : ''}{time.format(new Date(m.at))}</span>
                      </div>
                    )}
                  </div>
                );
              })}
              {info?.typing && <p className="w-fit rounded-2xl rounded-bl-md bg-white px-3.5 py-2 text-[13px] text-gray-500 shadow-sm ring-1 ring-gray-200/70">Escrevendo…</p>}
            </div>
            <div className="relative border-t border-gray-100 p-2.5">
              <AnimatePresence>
                {quick && (
                  <motion.ul initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} className="absolute inset-x-2.5 bottom-full z-10 mb-1 max-h-64 overflow-y-auto rounded-xl border border-gray-200 bg-white p-1 shadow-xl">
                    {quickReplies.map(r => <li key={r}><button type="button" onClick={() => { setText(r); setQuick(false); input.current?.focus(); }} className="w-full rounded-lg px-3 py-2.5 text-left text-[13px] text-gray-800 hover:bg-gray-100">{r}</button></li>)}
                    {!quickReplies.length && <li className="px-3 py-3 text-[13px] text-gray-500">Nenhuma resposta pronta ainda. Crie em Configurar.</li>}
                  </motion.ul>
                )}
              </AnimatePresence>
              <form className="flex items-end gap-1.5" onSubmit={e => { e.preventDefault(); send(text); }}>
                <button type="button" onClick={() => setQuick(v => !v)} aria-expanded={quick} aria-label="Respostas prontas" title="Respostas prontas" className="grid h-11 w-10 shrink-0 place-items-center rounded-lg text-gray-500 hover:bg-gray-100"><Zap className="h-5 w-5" /></button>
                <button type="button" onClick={() => setPicking(true)} aria-label="Enviar uma peça" title="Enviar uma peça" className="grid h-11 w-10 shrink-0 place-items-center rounded-lg text-gray-500 hover:bg-gray-100"><Shirt className="h-5 w-5" /></button>
                <textarea ref={input} rows={1} value={text} maxLength={MAX_MESSAGE} placeholder="Escreva a resposta" aria-label="Escreva a resposta"
                  onChange={e => { setText(e.target.value); if (Date.now() - typedAt.current > 4000) { typedAt.current = Date.now(); fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ do: 'typing', id: sel }) }).catch(() => {}); } }}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(text); } }}
                  className={cx(inputCls, '!h-auto max-h-36 min-h-11 resize-none py-2.5 text-[16px] [field-sizing:content] sm:text-sm')} />
                <Button type="submit" variant="primary" loading={sending} disabled={!text.trim()} aria-label="Enviar" className="!h-11 shrink-0">{!sending && <SendHorizontal className="h-4 w-4" />}<span className="hidden sm:inline">Enviar</span></Button>
              </form>
            </div>
          </>}
        </div>

        {/* who she is */}
        <aside className="hidden min-h-0 overflow-y-auto border-l border-gray-100 p-4 text-[13px] text-gray-700 xl:block">
          {info && sel && <div className="space-y-5">
            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-gray-900">{info.name}</p>
              {info.phone && <a href={`https://wa.me/55${info.phone}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 hover:underline"><Phone className="h-3.5 w-3.5 text-gray-400" />{info.phone}</a>}
              {info.email && <a href={`mailto:${info.email}`} className="flex items-center gap-2 hover:underline"><Mail className="h-3.5 w-3.5 shrink-0 text-gray-400" /><span className="truncate">{info.email}</span></a>}
              {!info.phone && !info.email && <p className="text-gray-500">Não deixou contato. Se ela sair da loja, só vê a resposta quando voltar.</p>}
              {info.page && <a href={info.page} target="_blank" rel="noreferrer" className="flex items-center gap-2 hover:underline"><ExternalLink className="h-3.5 w-3.5 shrink-0 text-gray-400" /><span className="truncate">{info.page === '/' ? 'Página inicial' : info.page}</span></a>}
              <p className="text-xs text-gray-400">Começou em {fmtDateTime(info.startedAt)}</p>
            </div>
            <div>
              <p className="mb-2 flex items-center gap-1.5 font-semibold text-gray-900"><Package className="h-4 w-4 text-gray-400" /> Pedidos</p>
              {info.orders.list.length === 0 ? <p className="text-gray-500">Nenhum pedido com esse contato.</p> : <>
                <p className={cx('mb-2 flex gap-1.5 rounded-lg px-2.5 py-2 text-xs leading-snug', info.orders.verified ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900')}>
                  {info.orders.verified ? <><ShieldCheck className="h-4 w-4 shrink-0" /> Ela entrou na conta: é ela mesmo.</> : <><ShieldAlert className="h-4 w-4 shrink-0" /> O e-mail só foi digitado no chat. Confirme o número do pedido e o CEP antes de passar qualquer dado.</>}
                </p>
                <ul className="space-y-2">{info.orders.list.map(o => {
                  const inner = <><span className="flex justify-between gap-2"><b>#{o.number}</b><span className="tabular-nums">{brl(o.totalCents)}</span></span><span className="block text-xs text-gray-500">{ORDER[o.status] ?? o.status} · {fmtRelative(o.at)}</span>{o.tracking && <span className="block font-mono text-xs text-gray-600">{o.tracking}</span>}</>;
                  return <li key={o.id}>{me.support ? <span className="block rounded-lg border border-gray-200 px-3 py-2">{inner}</span> : <Link href={`/admin/pedidos/${o.id}/`} className="block rounded-lg border border-gray-200 px-3 py-2 hover:bg-gray-50">{inner}</Link>}</li>;
                })}</ul>
              </>}
            </div>
            {team.length > 1 && <label className="block font-semibold text-gray-900">Quem está atendendo
              <select value={info.assignedTo ?? ''} onChange={e => act({ do: 'assign', id: sel, to: e.target.value || null })} className={selectCls + ' mt-1.5 w-full font-normal'}>
                <option value="">Ninguém ainda</option>{team.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select></label>}
            {!me.support && <button type="button" onClick={async () => { if (await confirm({ title: 'Apagar esta conversa?', message: 'Ela some para você e para a cliente. Não dá para desfazer.', confirmLabel: 'Apagar', danger: true }) && await post({ do: 'delete', id: sel })) openChat(null); }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:underline"><Trash2 className="h-3.5 w-3.5" /> Apagar conversa</button>}
          </div>}
        </aside>
      </div>
      <ProductPickerModal open={picking} onClose={() => setPicking(false)} products={products} selected={[]} single title="Enviar uma peça" onConfirm={ids => { setPicking(false); if (ids[0]) send('', ids[0]); }} />
    </div>
  );
}
