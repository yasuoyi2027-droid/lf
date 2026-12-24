'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight, Check, ChevronDown, CircleAlert, CircleCheck, Eye, EyeOff, Globe, Info, Music2, Save, Send, Server, ShieldCheck, ShoppingBag, Trash2, X,
} from 'lucide-react';
import { INTEGRATION_FIELDS } from '@/lib/integrations/catalog';
import type { Delivery, Platform, TrackingOptions } from '@/lib/tracking/types';
import type { PlatformView } from '@/app/admin/(panel)/marketing/data';
import {
  removeTrackingAction, saveTrackingAction, saveTrackingOptionsAction, sendTestEventAction, toggleTrackingAction,
} from '@/app/admin/(panel)/marketing/actions';
import { fmtDateTime, fmtRelative } from '@/lib/admin/format';
import { Card, cx, inputCls } from '../ui/basic';
import { Button, Switch, useRunAction } from '../ui/controls';
import { Drawer, useConfirm } from '../ui/feedback';

/* ---------------- copy (plain pt-BR) ---------------- */

const INFO: Record<Platform, { name: string; short: string; what: string; steps: React.ReactNode[]; link: { href: string; label: string } }> = {
  meta: {
    name: 'Meta', short: 'Facebook e Instagram',
    what: 'Conta para a Meta quem visitou, quem pôs no carrinho e quem comprou. Assim os anúncios acham mais gente parecida com quem compra.',
    steps: [
      <>Abra o <b>Gerenciador de Eventos</b> da Meta (botão abaixo).</>,
      <>Clique no seu <b>Pixel</b> na lista da esquerda. Embaixo do nome aparece um número grande: é o <b>ID</b>. Copie e cole no campo <b>1</b>.</>,
      <>Clique em <b>Configurações</b>, desça até <b>API de Conversões</b> e clique em <b>Gerar token de acesso</b>. Copie o código enorme e cole no campo <b>2</b>.</>,
      <>Clique em <b>Salvar</b>. Pronto!</>,
      <>Quer conferir? Na Meta, abra a aba <b>Testar eventos</b>, copie o código que começa com <b>TEST</b>, cole no campo <b>3</b>, salve e clique em <b>Enviar evento de teste</b>. Depois apague esse código.</>,
    ],
    link: { href: 'https://business.facebook.com/events_manager2', label: 'Abrir Gerenciador de Eventos' },
  },
  tiktok: {
    name: 'TikTok', short: 'TikTok Ads',
    what: 'Conta para o TikTok quem viu um produto, quem pôs no carrinho e quem comprou. Assim os anúncios do TikTok vendem mais.',
    steps: [
      <>Entre no <b>TikTok Ads</b> e clique em <b>Ferramentas → Eventos</b> (botão abaixo).</>,
      <>Em <b>Eventos da Web</b>, abra o seu pixel. Copie o código ao lado do nome (começa com <b>C</b>) e cole no campo <b>1</b>.</>,
      <>Abra a aba <b>Configurações</b> do pixel e clique em <b>Gerar token de acesso</b>. Copie e cole no campo <b>2</b>.</>,
      <>Clique em <b>Salvar</b>. Pronto!</>,
      <>Quer conferir? Abra a aba <b>Testar eventos</b> no TikTok, copie o código de teste, cole no campo <b>3</b>, salve e clique em <b>Enviar evento de teste</b>. Depois apague esse código.</>,
    ],
    link: { href: 'https://ads.tiktok.com/i18n/events_manager', label: 'Abrir Eventos do TikTok' },
  },
  google: {
    name: 'Google', short: 'Analytics 4 e Google Ads',
    what: 'Mostra no Google Analytics de onde vêm as vendas e avisa o Google Ads quando alguém compra.',
    steps: [
      <>Abra o <b>Google Analytics</b>, clique na engrenagem <b>Administrador</b> (canto de baixo) → <b>Fluxos de dados</b> → clique no seu site.</>,
      <>Copie o <b>ID da métrica</b> (começa com <b>G-</b>) e cole no campo <b>1</b>.</>,
      <>Na mesma tela, clique em <b>Chaves secretas da API do Measurement Protocol</b> → <b>Criar</b> → dê o nome “Loja” → copie o <b>Valor do segredo</b> e cole no campo <b>2</b>.</>,
      <>Anuncia no Google Ads? Lá, vá em <b>Metas → Conversões</b>, abra sua conversão de compra → <b>Configuração da tag</b> → <b>Usar o Google Tag Manager</b>. Copie o <b>ID de conversão</b> (campo <b>3</b>, com AW- na frente) e o <b>Rótulo</b> (campo <b>4</b>). Ligue também as <b>Conversões otimizadas</b>.</>,
      <>Para o Google Ads contar também o <b>Pix e o boleto pagos depois</b>: no Google Ads, <b>Metas → Conversões → Nova ação → Importar → Google Analytics 4 → purchase</b>. Deixe essa como <b>Principal</b> e a do passo 4 como <b>Secundária</b> (assim nada conta duas vezes).</>,
    ],
    link: { href: 'https://analytics.google.com', label: 'Abrir Google Analytics' },
  },
};

const EVENT_LABEL: Record<Delivery['event'], string> = {
  PageView: 'Visitou a loja', ViewContent: 'Viu um produto', AddToCart: 'Pôs no carrinho', InitiateCheckout: 'Começou a compra',
  AddPaymentInfo: 'Escolheu o pagamento', Purchase: 'Comprou', Test: 'Teste',
};

/* ---------------- logos (simple marks) ---------------- */

export function PlatformLogo({ id, size = 48 }: { id: Platform; size?: number }) {
  const box = 'grid shrink-0 place-items-center rounded-2xl shadow-sm ring-1 ring-black/5';
  if (id === 'meta') {
    return (
      <span className={box} style={{ width: size, height: size, background: 'linear-gradient(135deg,#0064e0,#0a7cff)' }} aria-hidden>
        <svg viewBox="0 0 48 24" width={size * 0.62} fill="none" stroke="#fff" strokeWidth={4.2} strokeLinecap="round">
          <path d="M4 18c0-7 3.5-14 8-14 6 0 10 14 16 14 3.5 0 4.5-3 4.5-6S31 4 26 4M44 18c0-7-3.5-14-8-14-6 0-10 14-16 14-3.5 0-4.5-3-4.5-6S17 4 22 4" />
        </svg>
      </span>
    );
  }
  if (id === 'tiktok') {
    return (
      <span className={box} style={{ width: size, height: size, background: '#010101' }} aria-hidden>
        <Music2 style={{ width: size * 0.5, height: size * 0.5, color: '#fff', filter: 'drop-shadow(-1.5px -1px 0 #25f4ee) drop-shadow(1.5px 1px 0 #fe2c55)' }} strokeWidth={2.6} />
      </span>
    );
  }
  return (
    <span className={cx(box, 'bg-white')} style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 48 48" width={size * 0.58}>
        <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.7 17.8 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z" />
        <path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.5 0 20.1 0 24s1 7.5 2.7 10.7l7.8-6.1z" />
        <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.2 0-11.5-4.2-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
      </svg>
    </span>
  );
}

/* ---------------- board ---------------- */

export function MarketingBoard({ platforms, options, initialOpen }: { platforms: PlatformView[]; options: TrackingOptions; initialOpen: Platform | null }) {
  const [open, setOpen] = useState<Platform | null>(initialOpen);
  const router = useRouter();
  const close = () => { setOpen(null); if (initialOpen) router.replace('/admin/marketing/', { scroll: false }); };
  const openView = platforms.find(p => p.id === open);
  return (
    <div className="space-y-6">
      <HowItWorks />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {platforms.map((p, i) => <PlatformCard key={p.id} view={p} index={i} onOpen={() => setOpen(p.id)} />)}
      </div>
      <WhenCard options={options} />
      <StartCard options={options} />
      <ConsentCard options={options} />
      {openView && <ConfigDrawer key={openView.id} view={openView} onClose={close} />}
    </div>
  );
}

function HowItWorks() {
  const items = [
    { icon: Globe, title: 'Pixel', text: 'Fica no site e vê o que a cliente faz no celular dela.' },
    { icon: Server, title: 'API', text: 'A loja avisa direto, do servidor. Funciona mesmo com bloqueador de anúncios, iPhone e Pix pago depois.' },
    { icon: ShoppingBag, title: 'Os dois juntos', text: 'Cada venda conta uma vez só. Nenhuma fica de fora.' },
  ];
  return (
    <div className="rounded-2xl border border-[#dcaeb5]/50 bg-gradient-to-br from-[#dcaeb5]/25 via-white to-white p-4 sm:p-5">
      <p className="text-sm font-semibold text-gray-900">Como funciona, em 10 segundos</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {items.map((it, i) => (
          <motion.div key={it.title} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }} className="flex items-start gap-3 rounded-xl bg-white/80 p-3 ring-1 ring-black/5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#dcaeb5]/35 text-[#5a1f2d]"><it.icon className="h-5 w-5" /></span>
            <div><p className="text-sm font-semibold text-gray-900">{it.title}</p><p className="text-xs leading-relaxed text-gray-600">{it.text}</p></div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function Pill({ on, label, hint, error }: { on: boolean; label: string; hint: string; error?: boolean }) {
  return (
    <span title={hint} className={cx('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ring-inset',
      error ? 'bg-red-50 text-red-700 ring-red-200' : on ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-gray-50 text-gray-400 ring-gray-200')}>
      {error ? <CircleAlert className="h-4 w-4" /> : on ? <Check className="h-4 w-4" strokeWidth={3} /> : <X className="h-4 w-4" />}
      {label}
    </span>
  );
}

function statusLine(v: PlatformView): { tone: 'ok' | 'todo' | 'error' | 'off'; text: string } {
  if (!v.pixel && !v.saved) return { tone: 'todo', text: 'Ainda não conectado. Clique em Configurar.' };
  if (!v.enabled) return { tone: 'off', text: 'Desligado: nada é enviado.' };
  if (!v.pixel) return { tone: 'todo', text: v.id === 'google' ? 'Falta o ID do GA4 (G-…).' : 'Falta o ID do pixel.' };
  if (v.apiError) return { tone: 'error', text: `A API deu erro: ${v.apiError}` };
  if (!v.api) return { tone: 'todo', text: v.id === 'google' ? 'Falta 1 passo: a chave secreta da API, para as compras de Pix e boleto chegarem.' : 'Falta 1 passo: o token da API, para não perder vendas.' };
  if (v.testCode) return { tone: 'todo', text: 'Tudo ligado, mas o código de teste ainda está salvo. Apague depois de testar.' };
  return { tone: 'ok', text: 'Tudo certo! Nenhuma venda fica de fora.' };
}

function PlatformCard({ view, index, onOpen }: { view: PlatformView; index: number; onOpen: () => void }) {
  const info = INFO[view.id];
  const toggle = useRunAction();
  const tester = useRunAction();
  const [result, setResult] = useState<{ ok: boolean | null; message: string } | null>(null);
  const s = statusLine(view);
  const configured = view.pixel || view.saved;
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.06, duration: 0.3 }}
      className="flex flex-col rounded-2xl border border-gray-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,.04)]" data-platform={view.id}>
      <div className="flex items-start gap-3">
        <PlatformLogo id={view.id} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-lg font-semibold leading-tight text-gray-900">{info.name}</p>
              <p className="text-xs text-gray-500">{info.short}</p>
            </div>
            {view.saved && <Switch aria-label={`${info.name} ligado`} checked={view.enabled} disabled={toggle.pending} onChange={on => toggle.run(() => toggleTrackingAction(view.id, on))} />}
          </div>
        </div>
      </div>
      <p className="mt-3 text-[13px] leading-relaxed text-gray-600">{info.what}</p>

      <div className="mt-4 flex flex-wrap gap-2">
        <Pill on={view.pixel && view.enabled} label="Pixel" hint="No navegador da cliente" />
        <Pill on={view.api && view.enabled} error={!!view.apiError && view.enabled} label="API" hint="Direto do servidor da loja" />
      </div>

      <div className={cx('mt-4 flex items-start gap-2 rounded-xl p-3 text-sm',
        s.tone === 'ok' ? 'bg-emerald-50 text-emerald-900' : s.tone === 'error' ? 'bg-red-50 text-red-800' : s.tone === 'off' ? 'bg-gray-50 text-gray-600' : 'bg-amber-50 text-amber-900')}>
        {s.tone === 'ok' ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" /> : s.tone === 'error' ? <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> : <Info className="mt-0.5 h-4 w-4 shrink-0" />}
        <span className="min-w-0 break-words">{s.text}</span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
        <Button variant={configured ? 'secondary' : 'primary'} className="h-11 text-[15px]" onClick={onOpen}>{configured ? 'Configurar' : 'Conectar'} <ArrowRight className="h-4 w-4" /></Button>
        <Button className="h-11 text-[15px]" loading={tester.pending} disabled={!view.pixel || !view.enabled}
          onClick={() => tester.run(() => sendTestEventAction(view.id), { success: false, onSuccess: r => r && setResult(r) })}>
          <Send className="h-4 w-4" /> Enviar evento de teste
        </Button>
      </div>
      <AnimatePresence>
        {result && (
          <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className={cx('mt-2 overflow-hidden rounded-xl px-3 py-2 text-xs leading-relaxed', result.ok ? 'bg-emerald-50 text-emerald-900' : result.ok === false ? 'bg-red-50 text-red-800' : 'bg-sky-50 text-sky-900')}
            role="status">{result.message}</motion.p>
        )}
      </AnimatePresence>

      <Deliveries list={view.deliveries} />
    </motion.div>
  );
}

function Deliveries({ list }: { list: Delivery[] }) {
  const [open, setOpen] = useState(false);
  const shown = open ? list : list.slice(0, 4);
  return (
    <div className="mt-5 border-t border-gray-100 pt-4">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Últimos eventos enviados</p>
      {!list.length ? (
        <p className="rounded-xl bg-gray-50 px-3 py-3 text-xs text-gray-500">Nada enviado pelo servidor ainda. Assim que alguém visitar ou comprar, aparece aqui.</p>
      ) : (
        <ul className="space-y-1.5">
          {shown.map((d, i) => (
            <li key={`${d.at}-${d.eventId}-${i}`} className="flex items-start gap-2 text-[13px]" title={`${fmtDateTime(d.at)} · ${d.eventId}`}>
              {d.ok ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />}
              <div className="min-w-0 flex-1">
                <p className="text-gray-800">
                  {EVENT_LABEL[d.event] ?? d.event}{d.order ? <span className="text-gray-500"> · pedido #{d.order}</span> : null}
                  {d.test && <span className="ml-1.5 rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700">teste</span>}
                </p>
                {!d.ok && <p className="break-words text-xs text-red-700">{d.message}</p>}
              </div>
              <span className="shrink-0 text-[11px] text-gray-400">{fmtRelative(d.at)}</span>
            </li>
          ))}
        </ul>
      )}
      {list.length > 4 && (
        <button type="button" onClick={() => setOpen(o => !o)} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#66253a] hover:underline">
          {open ? 'Ver menos' : `Ver todos (${list.length})`}<ChevronDown className={cx('h-3.5 w-3.5 transition', open && 'rotate-180')} />
        </button>
      )}
    </div>
  );
}

const WHEN = [
  { v: 'pix', t: 'Quando o Pix é gerado', d: 'Conta na hora, mesmo que ela ainda não tenha pago. O anúncio recebe mais compras e aprende mais rápido.' },
  { v: 'paid', t: 'Só quando o Pix é pago', d: 'Conta menos, mas cada compra do relatório é dinheiro que entrou.' },
] as const;

/** When Meta and TikTok count the purchase. Card is always counted when approved. */
function WhenCard({ options }: { options: TrackingOptions }) {
  const [when, setWhen] = useState(options.purchaseWhen);
  const { run, pending } = useRunAction();
  useEffect(() => { setWhen(options.purchaseWhen); }, [options.purchaseWhen]);
  const pick = (v: TrackingOptions['purchaseWhen']) => { if (v === when) return; setWhen(v); run(() => saveTrackingOptionsAction({ ...options, purchaseWhen: v })); };
  return (
    <Card>
      <p className="text-sm font-semibold text-gray-900">Quando marcar a compra no Facebook e no TikTok?</p>
      <div role="radiogroup" aria-label="Quando marcar a compra" className="mt-3 grid gap-2 sm:grid-cols-2">
        {WHEN.map(o => (
          <button key={o.v} type="button" role="radio" aria-checked={when === o.v} disabled={pending} onClick={() => pick(o.v)}
            className={cx('rounded-xl border p-3.5 text-left transition', when === o.v ? 'border-[#7a2e3f] bg-[#dcaeb5]/10 ring-1 ring-[#7a2e3f]' : 'border-gray-200 hover:bg-gray-50')}>
            <span className="block text-[14px] font-semibold text-gray-900">{o.t}</span>
            <span className="mt-0.5 block text-[13px] leading-snug text-gray-600">{o.d}</span>
          </button>
        ))}
      </div>
      <p className="mt-3 text-[13px] leading-relaxed text-gray-600">Cada pedido conta uma vez só. Cartão conta quando é aprovado e boleto quando é pago. No Google e aqui no Início do painel, vale sempre o que foi <b>pago</b>.</p>
      {when === 'pix' && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[13px] leading-relaxed text-amber-900">O Facebook vai mostrar mais vendas do que você recebeu, porque nem todo Pix gerado é pago. Para saber o lucro da campanha, olhe os pedidos pagos aqui no painel.</p>}
    </Card>
  );
}

const START = [
  { v: 'accept', t: 'Só depois do “Aceitar”', d: 'A loja mostra o aviso de cookies. Quem não responde não aparece no pixel. Mais seguro na lei (LGPD).' },
  { v: 'visit', t: 'Assim que ela entra na loja', d: 'Sem aviso de cookies: conta todo mundo desde a entrada.' },
] as const;

/** When the pixels start for a visitor who has not answered the cookie notice. */
function StartCard({ options }: { options: TrackingOptions }) {
  const [start, setStart] = useState(options.pixelWhen);
  const { run, pending } = useRunAction();
  useEffect(() => { setStart(options.pixelWhen); }, [options.pixelWhen]);
  const pick = (v: TrackingOptions['pixelWhen']) => { if (v === start) return; setStart(v); run(() => saveTrackingOptionsAction({ ...options, pixelWhen: v })); };
  return (
    <Card>
      <p className="text-sm font-semibold text-gray-900">Quando o pixel começa a contar?</p>
      <div role="radiogroup" aria-label="Quando o pixel começa a contar" className="mt-3 grid gap-2 sm:grid-cols-2">
        {START.map(o => (
          <button key={o.v} type="button" role="radio" aria-checked={start === o.v} disabled={pending} onClick={() => pick(o.v)}
            className={cx('rounded-xl border p-3.5 text-left transition', start === o.v ? 'border-[#7a2e3f] bg-[#dcaeb5]/10 ring-1 ring-[#7a2e3f]' : 'border-gray-200 hover:bg-gray-50')}>
            <span className="block text-[14px] font-semibold text-gray-900">{o.t}</span>
            <span className="mt-0.5 block text-[13px] leading-snug text-gray-600">{o.d}</span>
          </button>
        ))}
      </div>
      {start === 'visit' && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[13px] leading-relaxed text-amber-900">Muitas lojas usam assim, mas a orientação da autoridade de dados é pedir o aceite antes para cookies de anúncio. A escolha e o risco são da loja. Ajuste também o texto da sua política de privacidade.</p>}
    </Card>
  );
}

function ConsentCard({ options }: { options: TrackingOptions }) {
  const [on, setOn] = useState(options.purchaseWithoutConsent);
  const { run, pending } = useRunAction();
  useEffect(() => { setOn(options.purchaseWithoutConsent); }, [options.purchaseWithoutConsent]);
  return (
    <Card>
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#dcaeb5]/35 text-[#5a1f2d]"><ShieldCheck className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1 space-y-2 text-[13px] leading-relaxed text-gray-600">
          <p className="text-sm font-semibold text-gray-900">Privacidade (LGPD)</p>
          <p>{options.pixelWhen === 'visit' ? <>Os pixels ligam assim que a cliente entra na loja, e o aviso de cookies não aparece. Só fica de fora quem já tinha clicado em <b>Recusar</b> antes.</> : <>Os pixels só ligam depois que a cliente clica em <b>Aceitar</b> no aviso de cookies. Se ela clicar em <b>Recusar</b>, nada vai para a Meta, o TikTok ou o Google: nem pelo navegador, nem pelo servidor.</>}</p>
          <p>A única exceção é a <b>compra</b>: ela é um pedido feito na loja, então pode ser avisada usando os dados do próprio pedido (e-mail, telefone e cidade, sempre embaralhados, que ninguém consegue ler), sem cookies nem identificadores do navegador. Se preferir não enviar nem isso, desligue abaixo.</p>
          <div className="pt-1">
            <Switch checked={on} disabled={pending} onChange={v => { setOn(v); run(() => saveTrackingOptionsAction({ ...options, purchaseWithoutConsent: v })); }}
              label={<span className="font-medium text-gray-800">Avisar compras mesmo de quem recusou cookies</span>} />
          </div>
        </div>
      </div>
    </Card>
  );
}

/* ---------------- drawer ---------------- */

function ConfigDrawer({ view, onClose }: { view: PlatformView; onClose: () => void }) {
  const info = INFO[view.id];
  const def = INTEGRATION_FIELDS[view.id];
  const initial = () => Object.fromEntries(def.fields.map(f => [f.key, f.secret || view.fields[f.key]?.fromEnv ? '' : view.fields[f.key]?.value ?? '']));
  const [vals, setVals] = useState<Record<string, string>>(initial);
  const [clear, setClear] = useState<string[]>([]);
  const [show, setShow] = useState<Record<string, boolean>>({});
  const [result, setResult] = useState<{ ok: boolean | null; message: string } | null>(null);
  const save = useRunAction();
  const tester = useRunAction();
  const remover = useRunAction();
  const confirm = useConfirm();
  const dirty = def.fields.some(f => (f.secret ? vals[f.key] !== '' : vals[f.key] !== (view.fields[f.key]?.fromEnv ? '' : view.fields[f.key]?.value ?? ''))) || clear.length > 0;

  const doSave = () => save.run(() => saveTrackingAction(view.id, { values: vals, clear }), {
    success: false,
    onSuccess: r => {
      setClear([]);
      setVals(v => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, def.fields.find(f => f.key === k)?.secret ? '' : x])));
      setResult(r ? { ok: r.ok, message: `Salvo! ${r.message}` } : { ok: true, message: 'Salvo!' });
    },
  });

  return (
    <Drawer open onClose={onClose} title={`${info.name} · ${info.short}`} description="Siga os passos, cole os códigos e clique em Salvar." icon={<PlatformLogo id={view.id} size={44} />}
      footer={<>
        {view.saved && (
          <Button variant="ghost" className="mr-auto !text-red-600 hover:!bg-red-50" loading={remover.pending} aria-label="Apagar" onClick={async () => {
            if (await confirm({ title: `Desconectar ${info.name}?`, message: 'Os códigos são apagados e nada mais é enviado para essa plataforma.', confirmLabel: 'Desconectar', danger: true }))
              remover.run(() => removeTrackingAction(view.id), { onSuccess: onClose });
          }}><Trash2 className="h-4 w-4" /> <span className="hidden sm:inline">Desconectar</span></Button>
        )}
        <Button onClick={onClose}>Fechar</Button>
        <Button variant="primary" loading={save.pending} disabled={!dirty} onClick={doSave}><Save className="h-4 w-4" /> Salvar</Button>
      </>}>
      <div className="space-y-6">
        <div>
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-gray-500">Passo a passo</p>
          <ol className="space-y-2.5">
            {info.steps.map((s, i) => (
              <li key={i} className="flex gap-3 text-sm leading-relaxed text-gray-700">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#dcaeb5]/45 text-xs font-bold text-[#5a1f2d]">{i + 1}</span><span>{s}</span>
              </li>
            ))}
          </ol>
          <a href={info.link.href} target="_blank" rel="noreferrer" className="mt-3 inline-flex h-10 items-center gap-2 rounded-lg bg-[#dcaeb5]/25 px-4 text-sm font-medium text-[#5a1f2d] hover:bg-[#dcaeb5]/40">
            {info.link.label} <ArrowRight className="h-4 w-4" />
          </a>
        </div>

        <div className="space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Cole aqui</p>
          {def.fields.map((f, i) => {
            const st = view.fields[f.key];
            const id = `mk-${view.id}-${f.key}`;
            const cleared = clear.includes(f.key);
            return (
              <div key={f.key}>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor={id} className="flex items-center gap-2 text-sm font-medium text-gray-800">
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-gray-900 text-[11px] font-bold text-white">{i + 1}</span>{f.label}
                  </label>
                  {st?.set && !st.fromEnv && (f.secret || f.key === 'testEventCode') && (
                    cleared
                      ? <button type="button" onClick={() => setClear(c => c.filter(k => k !== f.key))} className="text-xs text-gray-500 hover:underline">desfazer</button>
                      : <button type="button" onClick={() => setClear(c => [...c, f.key])} className="text-xs text-red-600 hover:underline">apagar</button>
                  )}
                </div>
                <div className="relative">
                  <input id={id} name={f.key} type={f.secret && !show[f.key] ? 'password' : 'text'} autoComplete="off" spellCheck={false} disabled={cleared}
                    value={vals[f.key] ?? ''} onChange={e => setVals(s => ({ ...s, [f.key]: e.target.value }))}
                    placeholder={cleared ? 'Será apagado ao salvar' : f.secret && st?.set ? `${st.masked}  (já salvo; deixe em branco para manter)` : st?.fromEnv ? `${st.value || st.masked} (da Vercel)` : f.placeholder}
                    className={cx(inputCls, 'h-11 font-mono text-[13px]', f.secret && 'pr-10', cleared && 'bg-red-50/50')} />
                  {f.secret && (
                    <button type="button" onClick={() => setShow(s => ({ ...s, [f.key]: !s[f.key] }))} aria-label={show[f.key] ? 'Esconder' : 'Mostrar o que digitei'}
                      className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                      {show[f.key] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  )}
                </div>
                <p className="mt-1 text-xs text-gray-500">{f.help}</p>
              </div>
            );
          })}
        </div>

        <AnimatePresence>
          {result && (
            <motion.div key={result.message} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="status"
              className={cx('flex items-start gap-2.5 rounded-xl border p-3 text-sm', result.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : result.ok === false ? 'border-red-200 bg-red-50 text-red-800' : 'border-sky-200 bg-sky-50 text-sky-900')}>
              {result.ok ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" /> : result.ok === false ? <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> : <Info className="mt-0.5 h-4 w-4 shrink-0" />}
              <p>{result.message}</p>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="rounded-xl border border-gray-200 p-3.5">
          <p className="text-sm font-semibold text-gray-900">Quer ver funcionando?</p>
          <p className="mt-0.5 text-xs leading-relaxed text-gray-500">Depois de salvar, clique abaixo. O evento de teste aparece na tela de teste da plataforma e não entra nos seus relatórios.</p>
          <Button className="mt-3 h-10 w-full" loading={tester.pending} disabled={dirty || !view.pixel}
            onClick={() => tester.run(() => sendTestEventAction(view.id), { success: false, onSuccess: r => r && setResult(r) })}>
            <Send className="h-4 w-4" /> Enviar evento de teste
          </Button>
          {dirty && <p className="mt-1.5 text-center text-[11px] text-gray-400">Salve primeiro.</p>}
        </div>

        <p className="flex items-start gap-2 rounded-xl bg-gray-50 p-3 text-xs leading-relaxed text-gray-600">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#7a2e3f]" />
          Os tokens ficam guardados com criptografia e nunca aparecem no site da loja. Os dados das clientes vão embaralhados (SHA-256), do jeito que as plataformas pedem.
        </p>
        {view.updatedAt && <p className="text-center text-[11px] text-gray-400">Salvo {fmtRelative(view.updatedAt)}</p>}
      </div>
    </Drawer>
  );
}
