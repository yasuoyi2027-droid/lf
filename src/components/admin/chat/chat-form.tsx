'use client';
import Link from 'next/link';
import { Plus, Trash2, UserPlus } from 'lucide-react';
import { saveChatAction } from '@/lib/admin/actions/chat';
import type { ChatSettings } from '@/lib/chat/types';
import { Card, CardTitle, Field, Layout, btn, inputCls, textareaCls } from '../ui/basic';
import { Button } from '../ui/controls';
import { PowerCard, useDraft } from '../offers/shared';

const IDEAS = [
  'Oi! Tudo bem? Como posso te ajudar?',
  'Me passa sua altura e o tamanho que você costuma usar? Assim te indico o tamanho certo.',
  'O envio é feito pelos Correios e você recebe o código de rastreio por e-mail.',
  'Me passa o número do pedido e o CEP, por favor? Vou conferir para você.',
  'Obrigada pelo contato! Qualquer coisa, é só chamar aqui.',
];

export function ChatForm({ initial, owner, assistantOn }: { initial: ChatSettings; owner: boolean; assistantOn: boolean }) {
  const { v, set, bar } = useDraft(initial, saveChatAction);
  const q = v.quickReplies;
  const setQ = (quickReplies: string[]) => set({ quickReplies });
  return (
    <>
      <Layout
        main={<>
          <PowerCard on={v.enabled} onChange={enabled => set({ enabled })} title="Chat na loja" text={`Um botão no canto da tela para a cliente falar com você.${assistantOn ? ' Ele entra no lugar da ajuda automática.' : ''}`} />
          <Card>
            <CardTitle>O que a cliente lê</CardTitle>
            <div className="space-y-3">
              <Field label="Nome do chat" htmlFor="ch-n"><input id="ch-n" className={inputCls} value={v.name} maxLength={30} onChange={e => set({ name: e.target.value })} /></Field>
              <Field label="Mensagem com gente online" htmlFor="ch-w"><textarea id="ch-w" className={textareaCls} value={v.welcome} maxLength={300} onChange={e => set({ welcome: e.target.value })} /></Field>
              <Field label="Mensagem sem ninguém online" htmlFor="ch-o" hint="Ela deixa o WhatsApp ou e-mail e você responde depois."><textarea id="ch-o" className={textareaCls} value={v.offline} maxLength={300} onChange={e => set({ offline: e.target.value })} /></Field>
              <Field label="Horário de atendimento" htmlFor="ch-h" hint="Aparece quando ninguém está online."><input id="ch-h" className={inputCls} value={v.hours} maxLength={80} placeholder="Ex.: Segunda a sexta, das 10h às 18h" onChange={e => set({ hours: e.target.value })} /></Field>
            </div>
          </Card>
          <Card>
            <CardTitle description="Ficam no botão de raio, na hora de responder.">Respostas prontas</CardTitle>
            <ul className="space-y-2">
              {q.map((r, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <textarea value={r} rows={2} maxLength={500} aria-label={`Resposta pronta ${i + 1}`} onChange={e => setQ(q.map((x, j) => (j === i ? e.target.value : x)))} className={textareaCls + ' !min-h-0'} />
                  <button type="button" onClick={() => setQ(q.filter((_, j) => j !== i))} aria-label="Apagar resposta" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              {q.length < 30 && <Button onClick={() => setQ([...q, ''])}><Plus className="h-4 w-4" /> Nova resposta</Button>}
              {!q.length && <Button onClick={() => setQ(IDEAS)}>Começar com exemplos</Button>}
            </div>
          </Card>
        </>}
        aside={<Card>
          <CardTitle>Colocar alguém para atender</CardTitle>
          <ol className="list-decimal space-y-2 pl-4 text-[13px] leading-relaxed text-gray-700">
            <li>Crie um acesso com a permissão <b>Atendente</b>.</li>
            <li>A pessoa entra no painel e só vê o Atendimento: nada de vendas, produtos ou configurações.</li>
            <li>Ela liga <b>Estou atendendo</b> e a loja mostra que tem gente online.</li>
          </ol>
          {owner ? <Link href="/admin/usuarios/" className={btn('secondary') + ' mt-4'}><UserPlus className="h-4 w-4" /> Criar acesso</Link> : <p className="mt-3 text-xs text-gray-500">Só a dona(o) da loja cria acessos.</p>}
        </Card>} />
      {bar}
    </>
  );
}
