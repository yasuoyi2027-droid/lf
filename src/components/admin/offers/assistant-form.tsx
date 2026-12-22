'use client';
// Question-and-answer helper: the list of questions, with a test box that answers exactly like the store does.
import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, ArrowUp, ChevronDown, MessageCircleQuestion, Plus, Send, Star, Trash2, WandSparkles } from 'lucide-react';
import { readyQuestionsAction, saveAssistantAction } from '@/lib/admin/actions/offers';
import { bestAnswer } from '@/lib/offers/assistant';
import type { AssistantItem, AssistantSettings } from '@/lib/offers/types';
import { Badge, Card, CardTitle, EmptyState, Field, Layout, cx, inputCls, textareaCls } from '../ui/basic';
import { Button, Switch, useRunAction } from '../ui/controls';
import { useToast } from '../ui/feedback';
import { ChipsInput } from '../ui/editors';
import { PowerCard, useDraft } from './shared';

const BLANK: AssistantItem = { q: '', a: '', keywords: '', linkLabel: '', linkUrl: '', featured: false };
const chips = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean);
const iconBtn = 'grid h-9 w-9 place-items-center rounded-lg text-gray-500 hover:bg-gray-100 disabled:opacity-30';

export function AssistantForm({ initial, hasWhatsapp }: { initial: AssistantSettings; hasWhatsapp: boolean }) {
  const { v, set, bar } = useDraft(initial, saveAssistantAction);
  const [open, setOpen] = useState<number | null>(null);
  const [ask, setAsk] = useState('');
  const [tested, setTested] = useState<{ q: string; item: AssistantItem | null } | null>(null);
  const toast = useToast();
  const ready = useRunAction();
  const items = v.items;
  const patch = (i: number, p: Partial<AssistantItem>) => set({ items: items.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const move = (i: number, d: number) => { const l = [...items]; [l[i], l[i + d]] = [l[i + d], l[i]]; set({ items: l }); setOpen(null); };
  const addReady = () => ready.run(() => readyQuestionsAction(), { success: false, onSuccess: list => {
    const fresh = (list ?? []).filter(n => !items.some(x => x.q.trim().toLowerCase() === n.q.toLowerCase()));
    if (!fresh.length) { toast.success('Você já tem todas as perguntas prontas.'); return; }
    set({ items: [...items, ...fresh] });
    toast.success(`${fresh.length} ${fresh.length === 1 ? 'pergunta adicionada' : 'perguntas adicionadas'}. Confira e salve.`);
  } });
  return (
    <>
      <Layout
        main={<>
          <PowerCard on={v.enabled} onChange={enabled => set({ enabled })} title="Assistente na loja" text="Um botão no canto da tela que responde as dúvidas na hora, no lugar do botão do WhatsApp." />
          <Card>
            <CardTitle>Como ele se apresenta</CardTitle>
            <div className="space-y-3">
              <Field label="Nome" htmlFor="as-n"><input id="as-n" className={inputCls} value={v.name} maxLength={30} onChange={e => set({ name: e.target.value })} /></Field>
              <Field label="Primeira mensagem" htmlFor="as-g"><textarea id="as-g" className={textareaCls} value={v.greeting} maxLength={200} onChange={e => set({ greeting: e.target.value })} /></Field>
              <div className="flex items-center justify-between gap-4 border-t border-gray-100 pt-3.5">
                <div><p className="text-[13px] font-semibold text-gray-900">Oferecer o WhatsApp quando ele não souber</p><p className="text-[13px] text-gray-500">{hasWhatsapp ? 'Aparece um botão para falar com uma pessoa.' : 'Coloque o número em Configurações, Dados da loja.'}</p></div>
                <Switch checked={v.whatsapp} onChange={whatsapp => set({ whatsapp })} aria-label="Oferecer o WhatsApp" />
              </div>
            </div>
          </Card>
          <Card>
            <CardTitle description="As que têm estrela aparecem como botões assim que a cliente abre." action={<Button size="sm" loading={ready.pending} onClick={addReady}><WandSparkles className="h-3.5 w-3.5" /> Usar prontas</Button>}>Perguntas e respostas</CardTitle>
            {!items.length && <EmptyState compact icon={MessageCircleQuestion} title="Nenhuma pergunta ainda" description="Toque em “Usar prontas” para começar com as dúvidas mais comuns, já com os dados da sua loja." />}
            <ul className="space-y-2">
              {items.map((it, i) => (
                <li key={i} className={cx('rounded-xl border', open === i ? 'border-[#7a2e3f]/40' : 'border-gray-200')}>
                  <div className="flex items-center gap-1 pl-3 pr-1.5">
                    <button type="button" onClick={() => patch(i, { featured: !it.featured })} className={iconBtn} aria-pressed={it.featured} aria-label={it.featured ? 'Tirar dos botões' : 'Mostrar como botão'} title={it.featured ? 'Aparece como botão' : 'Mostrar como botão'}><Star className={cx('h-4 w-4', it.featured ? 'fill-amber-400 text-amber-400' : 'text-gray-300')} /></button>
                    <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)} className="flex min-h-12 min-w-0 flex-1 items-center gap-2 text-left">
                      <span className={cx('min-w-0 flex-1 truncate text-sm font-medium', it.q ? 'text-gray-900' : 'text-gray-400')}>{it.q || 'Pergunta nova'}</span>
                      {!it.a.trim() && <Badge tone="yellow">Sem resposta</Badge>}
                      <ChevronDown className={cx('mr-1 h-4 w-4 shrink-0 text-gray-400 transition', open === i && 'rotate-180')} />
                    </button>
                  </div>
                  <AnimatePresence initial={false}>
                    {open === i && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                        <div className="space-y-3 border-t border-gray-100 p-3.5">
                          <Field label="Pergunta" htmlFor={`as-q${i}`}><input id={`as-q${i}`} className={inputCls} value={it.q} maxLength={140} onChange={e => patch(i, { q: e.target.value })} placeholder="Ex.: Vocês entregam na minha cidade?" /></Field>
                          <Field label="Resposta" htmlFor={`as-a${i}`}><textarea id={`as-a${i}`} className={textareaCls} value={it.a} maxLength={1200} onChange={e => patch(i, { a: e.target.value })} /></Field>
                          <Field label="Outras palavras que as clientes usam" hint="Ajuda o assistente a entender. Ex.: envio, frete, sedex"><ChipsInput value={chips(it.keywords)} onChange={x => patch(i, { keywords: x.join(', ') })} lower placeholder="Escreva e aperte Enter" /></Field>
                          <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="Botão (opcional)" htmlFor={`as-l${i}`}><input id={`as-l${i}`} className={inputCls} value={it.linkLabel} maxLength={40} onChange={e => patch(i, { linkLabel: e.target.value })} placeholder="Ex.: Rastrear pedido" /></Field>
                            <Field label="O botão abre" htmlFor={`as-u${i}`}><input id={`as-u${i}`} className={inputCls} value={it.linkUrl} maxLength={500} onChange={e => patch(i, { linkUrl: e.target.value })} placeholder="Ex.: /rastreio/" /></Field>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="flex"><button type="button" className={iconBtn} disabled={i === 0} onClick={() => move(i, -1)} aria-label="Subir"><ArrowUp className="h-4 w-4" /></button><button type="button" className={iconBtn} disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label="Descer"><ArrowDown className="h-4 w-4" /></button></span>
                            <button type="button" onClick={() => { set({ items: items.filter((_, j) => j !== i) }); setOpen(null); }} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-red-600 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /> Apagar pergunta</button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </li>
              ))}
            </ul>
            {items.length < 60 && <Button className="mt-3" onClick={() => { set({ items: [...items, BLANK] }); setOpen(items.length); }}><Plus className="h-4 w-4" /> Adicionar pergunta</Button>}
          </Card>
        </>}
        aside={
          <Card className="lg:sticky lg:top-20">
            <CardTitle description="Escreva como uma cliente escreveria e veja o que ele responde.">Testar o assistente</CardTitle>
            <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (ask.trim()) { setTested({ q: ask.trim(), item: bestAnswer(ask, items.filter(x => x.q && x.a)) }); setAsk(''); } }}>
              <input className={inputCls} value={ask} onChange={e => setAsk(e.target.value)} placeholder="Ex.: demora pra chegar?" aria-label="Pergunta de teste" />
              <Button type="submit" variant="primary" size="icon" aria-label="Perguntar"><Send className="h-4 w-4" /></Button>
            </form>
            {tested && (
              <div className="mt-4 space-y-2 text-[13px] leading-relaxed">
                <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-[#5a1f2d] px-3 py-2 text-white">{tested.q}</p>
                {tested.item ? <><p className="w-fit max-w-[90%] whitespace-pre-line rounded-2xl rounded-bl-md bg-gray-100 px-3 py-2 text-gray-800">{tested.item.a}</p><p className="text-xs text-gray-500">Usou a pergunta “{tested.item.q}”.</p></>
                  : <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">Ele não sabe responder isso{v.whatsapp && hasWhatsapp ? ' e vai oferecer o WhatsApp' : ''}. Crie a pergunta ou coloque essas palavras em uma que já existe.</p>}
              </div>
            )}
          </Card>} />
      {bar}
    </>
  );
}
