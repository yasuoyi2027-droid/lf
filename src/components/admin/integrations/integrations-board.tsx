'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'motion/react';
import {
  ArrowRight, CircleAlert, CircleCheck, CircleDashed, CircleOff, CreditCard, ExternalLink, Eye, EyeOff, Info, Mail, Megaphone, PlugZap, QrCode, Receipt, Save, ShieldCheck, Trash2, Truck, Cloud, Boxes,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  CATEGORY_LABEL, INTEGRATIONS, PAY_METHOD_LABEL, PAYMENT_GATEWAYS, type IntegrationCategory, type IntegrationDef, type IntegrationStatus, type IntegrationView, type PayMethod, type PaymentRouting,
} from '@/lib/admin/integrations-catalog';
import { removeIntegrationAction, saveIntegrationAction, savePaymentRoutingAction, testIntegrationAction, toggleIntegrationAction } from '@/lib/admin/actions/integrations';
import { Badge, Card, cx, inputCls } from '../ui/basic';
import { Button, Switch, useRunAction } from '../ui/controls';
import { Drawer, useConfirm } from '../ui/feedback';
import { CopyField } from '../settings/copy-field';
import { fmtRelative } from '@/lib/admin/format';

const CAT_ICON: Record<IntegrationCategory, LucideIcon> = { pagamentos: CreditCard, frete: Truck, email: Mail, marketing: Megaphone, estoque: Boxes, armazenamento: Cloud };
const STATUS: Record<IntegrationStatus, { label: string; tone: 'green' | 'gray' | 'red' | 'yellow'; icon: LucideIcon }> = {
  connected: { label: 'Conectado', tone: 'green', icon: CircleCheck },
  off: { label: 'Desligado', tone: 'yellow', icon: CircleOff },
  not_configured: { label: 'Não configurado', tone: 'gray', icon: CircleDashed },
  error: { label: 'Erro', tone: 'red', icon: CircleAlert },
};

export function BrandMark({ def, size = 'md' }: { def: IntegrationDef; size?: 'md' | 'lg' }) {
  return (
    <span className={cx('grid shrink-0 place-items-center rounded-xl font-bold tracking-tight shadow-sm ring-1 ring-black/5', size === 'lg' ? 'h-12 w-12 text-base' : 'h-11 w-11 text-sm')}
      style={{ background: def.brand.bg, color: def.brand.fg }} aria-hidden>{def.brand.mark}</span>
  );
}

export function StatusBadge({ status }: { status: IntegrationStatus }) {
  const s = STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

const inCat = (cat: IntegrationCategory) => INTEGRATIONS.filter(i => i.category === cat);

export function IntegrationsBoard({ views, webhookBase }: { views: IntegrationView[]; webhookBase: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const [openId, setOpenId] = useState<string | null>(params.get('abrir'));
  useEffect(() => { setOpenId(params.get('abrir')); }, [params]);
  const close = () => { setOpenId(null); if (params.get('abrir')) router.replace('/admin/integracoes/', { scroll: false }); };
  const byId = useMemo(() => new Map(views.map(v => [v.id, v])), [views]);
  const cats = Object.keys(CATEGORY_LABEL) as IntegrationCategory[];
  const connected = views.filter(v => v.status === 'connected').length;
  const openDef = INTEGRATIONS.find(i => i.id === openId);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#dcaeb5]/50 bg-gradient-to-r from-[#dcaeb5]/25 via-white to-white p-4 sm:p-5">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-white text-[#66253a] shadow-sm ring-1 ring-[#dcaeb5]/60"><PlugZap className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-gray-900">{connected} de {views.length} integrações conectadas</p>
          <p className="text-xs leading-relaxed text-gray-600">Clique em <b>Configurar</b>, cole as chaves e pronto: o painel testa a conexão na hora. Nada de mexer em código ou na Vercel.</p>
        </div>
      </div>

      {[cats.filter(c => inCat(c).length > 1), cats.filter(c => inCat(c).length === 1)].map((group, gi) => (
        <div key={gi} className={gi ? 'grid grid-cols-1 gap-x-3 gap-y-8 lg:grid-cols-2' : 'space-y-8'}>
      {group.map(cat => {
        const Icon = CAT_ICON[cat];
        const defs = inCat(cat);
        return (
          <section key={cat} className={gi ? 'flex min-w-0 flex-col' : undefined}>
            <div className="mb-3 flex items-start gap-2.5">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
              <div>
                <h2 className="text-sm font-semibold text-gray-900">{CATEGORY_LABEL[cat].title}</h2>
                <p className="text-xs text-gray-500">{CATEGORY_LABEL[cat].description}</p>
              </div>
            </div>
            <div className={gi ? 'mt-auto grid' : 'grid grid-cols-1 gap-3 lg:grid-cols-2'}>
              {defs.map((d, i) => <IntegrationCard key={d.id} def={d} view={byId.get(d.id)!} index={i} onOpen={() => setOpenId(d.id)} />)}
            </div>
          </section>
        );
      })}
        </div>
      ))}

      {openDef && <ConfigDrawer key={openDef.id} def={openDef} view={byId.get(openDef.id)!} webhookBase={webhookBase} onClose={close} />}
    </div>
  );
}

function IntegrationCard({ def, view, index, onOpen }: { def: IntegrationDef; view: IntegrationView; index: number; onOpen: () => void }) {
  const { run, pending } = useRunAction();
  const configured = view.status !== 'not_configured';
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04, duration: 0.25 }}
      className="group flex flex-col rounded-2xl border border-gray-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,.04)] transition hover:border-gray-300 hover:shadow-md">
      <div className="flex items-start gap-3">
        <BrandMark def={def} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-semibold text-gray-900">{def.name}</p>
            <Switch aria-label={`${def.name} ligado`} checked={view.enabled && configured} disabled={!configured || pending} onChange={on => run(() => toggleIntegrationAction(def.id, on))} />
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-gray-500">{def.tagline}</p>
        </div>
      </div>
      {def.methods && (
        <div className="mt-3 flex flex-wrap items-center gap-1">
          {def.methods.map(m => {
            const live = !configured || (view.methods ?? def.methods!).includes(m);
            return <span key={m} title={live ? undefined : 'Falta configuração para este meio'} className={cx('rounded-md px-1.5 py-0.5 text-[11px] font-medium', live ? 'bg-gray-100 text-gray-600' : 'bg-gray-50 text-gray-400 line-through')}>{PAY_METHOD_LABEL[m]}</span>;
          })}
          {def.experimental && <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-inset ring-amber-200" title="Feito a partir da documentação pública. Faça uma venda de teste antes de usar.">Beta</span>}
        </div>
      )}
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-gray-100 pt-3">
        <div className="flex min-w-0 items-center gap-2">
          <StatusBadge status={view.status} />
          {view.viaEnv && <span className="truncate text-[11px] text-gray-400">via Vercel</span>}
        </div>
        <Button size="sm" variant={configured ? 'secondary' : 'primary'} onClick={onOpen}>{configured ? 'Gerenciar' : 'Configurar'} <ArrowRight className="h-3.5 w-3.5" /></Button>
      </div>
    </motion.div>
  );
}

function ConfigDrawer({ def, view, webhookBase, onClose }: { def: IntegrationDef; view: IntegrationView; webhookBase: string; onClose: () => void }) {
  const init = () => Object.fromEntries(def.fields.map(f => [f.key, f.secret ? '' : (view.fields[f.key]?.fromEnv ? '' : view.fields[f.key]?.value ?? '')]));
  const [vals, setVals] = useState<Record<string, string>>(init);
  const [clear, setClear] = useState<string[]>([]);
  const [show, setShow] = useState<Record<string, boolean>>({});
  const [test, setTest] = useState(view.lastTest);
  const save = useRunAction();
  const tester = useRunAction();
  const remover = useRunAction();
  const confirm = useConfirm();
  const configured = view.status !== 'not_configured';
  const savedInPanel = !!view.updatedAt;
  const dirty = def.fields.some(f => (f.secret ? vals[f.key] !== '' : vals[f.key] !== (view.fields[f.key]?.fromEnv ? '' : view.fields[f.key]?.value ?? ''))) || clear.length > 0;

  const doSave = () => save.run(() => saveIntegrationAction(def.id, { values: vals, clear, enable: configured ? undefined : true }), {
    success: false,
    onSuccess: d => {
      setClear([]);
      setVals(v => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, def.fields.find(f => f.key === k)?.secret ? '' : x])));
      if (d?.test) setTest({ ...d.test, at: new Date().toISOString() });
    },
  });

  return (
    <Drawer open onClose={onClose} title={def.name} description={def.tagline} icon={<BrandMark def={def} />}
      footer={<>
        {savedInPanel && (
          <Button variant="ghost" className="mr-auto !text-red-600 hover:!bg-red-50" loading={remover.pending} onClick={async () => {
            if (await confirm({ title: `Apagar credenciais do ${def.name}?`, message: 'A integração para de funcionar até você configurar de novo.', confirmLabel: 'Apagar', danger: true }))
              remover.run(() => removeIntegrationAction(def.id), { onSuccess: onClose });
          }} aria-label="Apagar credenciais"><Trash2 className="h-4 w-4" /> <span className="hidden sm:inline">Apagar</span></Button>
        )}
        <Button onClick={onClose}>Fechar</Button>
        <Button variant="primary" loading={save.pending} disabled={!dirty} onClick={doSave}><Save className="h-4 w-4" /> Salvar e testar</Button>
      </>}>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 p-3">
          <div className="flex items-center gap-2"><StatusBadge status={view.status} />{view.updatedAt && <span className="text-[11px] text-gray-500">salvo {fmtRelative(view.updatedAt)}</span>}</div>
          <Button size="sm" loading={tester.pending} disabled={!configured} onClick={() => tester.run(() => testIntegrationAction(def.id), { success: false, onSuccess: d => d && setTest({ ...d, at: new Date().toISOString() }) })}>
            <PlugZap className="h-4 w-4" /> Testar conexão
          </Button>
        </div>

        {test && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} key={test.at}
            className={cx('flex items-start gap-2.5 rounded-xl border p-3 text-sm', test.ok === true ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : test.ok === false ? 'border-red-200 bg-red-50 text-red-800' : 'border-sky-200 bg-sky-50 text-sky-900')}>
            {test.ok === true ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" /> : test.ok === false ? <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> : <Info className="mt-0.5 h-4 w-4 shrink-0" />}
            <div><p>{test.message}</p><p className="mt-0.5 text-[11px] opacity-70">Testado {fmtRelative(test.at)}</p></div>
          </motion.div>
        )}

        {configured && !!view.notes?.length && (
          <ul className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {view.notes.map(n => <li key={n} className="flex items-start gap-2"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />{n}</li>)}
          </ul>
        )}
        {def.experimental && (
          <p className="flex items-start gap-2 rounded-xl bg-amber-50/60 p-3 text-xs leading-relaxed text-amber-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0" /> Integração nova (beta), feita a partir da documentação pública. Antes de divulgar, faça uma compra de teste de valor baixo.
          </p>
        )}

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Como conseguir as chaves</p>
          <ol className="space-y-2">
            {def.steps.map((s, i) => (
              <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-gray-700">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#dcaeb5]/40 text-[11px] font-semibold text-[#5a1f2d]">{i + 1}</span>{s}
              </li>
            ))}
          </ol>
          <a href={def.docsUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-[#66253a] hover:underline">{def.docsLabel} <ExternalLink className="h-3.5 w-3.5" /></a>
        </div>

        {def.webhookPath && (
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">URL do webhook</p>
            <CopyField value={view.webhookUrl ?? webhookBase + def.webhookPath} />
            <p className="mt-1.5 text-xs text-gray-500">{def.webhookHelp ?? 'Cole no painel do gateway, na área de webhooks/postback.'}</p>
            {(view.webhookUrl ?? webhookBase).startsWith('http://') && <p className="mt-1 text-xs text-amber-600">Este endereço é local. Depois de publicar a loja, volte aqui para copiar o endereço final (https).</p>}
          </div>
        )}

        <div className="space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Credenciais</p>
          {def.fields.map(f => {
            const st = view.fields[f.key];
            const id = `int-${def.id}-${f.key}`;
            const cleared = clear.includes(f.key);
            if (f.type === 'boolean') {
              const on = ['true', '1', 'on'].includes(vals[f.key] ?? '');
              return (
                <div key={f.key} className="flex items-start justify-between gap-3 rounded-xl border border-gray-200 p-3">
                  <div><p className="text-sm font-medium text-gray-800">{f.label}</p><p className="text-xs text-gray-500">{f.help}</p></div>
                  <Switch aria-label={f.label} checked={on} onChange={v => setVals(s => ({ ...s, [f.key]: v ? 'true' : '' }))} />
                </div>
              );
            }
            return (
              <div key={f.key}>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor={id} className="text-sm font-medium text-gray-800">{f.label}{f.required && <span className="text-red-500"> *</span>}</label>
                  {f.secret && st?.set && !st.fromEnv && (
                    cleared
                      ? <button type="button" onClick={() => setClear(c => c.filter(k => k !== f.key))} className="text-xs text-gray-500 hover:underline">desfazer</button>
                      : <button type="button" onClick={() => setClear(c => [...c, f.key])} className="text-xs text-red-600 hover:underline">apagar</button>
                  )}
                </div>
                <div className="relative">
                  <input id={id} type={f.secret && !show[f.key] ? 'password' : f.type === 'email' ? 'email' : 'text'} autoComplete="off" spellCheck={false}
                    value={vals[f.key] ?? ''} disabled={cleared}
                    onChange={e => setVals(s => ({ ...s, [f.key]: e.target.value }))}
                    placeholder={cleared ? 'Será apagado ao salvar' : f.secret && st?.set ? `${st.masked}  (deixe em branco para manter)` : st?.fromEnv ? `${st.value || st.masked} (da Vercel)` : f.placeholder}
                    className={cx(inputCls, 'font-mono text-[13px]', f.secret && 'pr-10', cleared && 'bg-red-50/50')} />
                  {f.secret && (
                    <button type="button" onClick={() => setShow(s => ({ ...s, [f.key]: !s[f.key] }))} className="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label={show[f.key] ? 'Esconder' : 'Mostrar o que digitei'}>
                      {show[f.key] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  )}
                </div>
                <p className="mt-1 text-xs text-gray-500">{f.help}{st?.fromEnv && ' Hoje vem das variáveis da Vercel; o que você salvar aqui passa a valer.'}</p>
              </div>
            );
          })}
        </div>

        <p className="flex items-start gap-2 rounded-xl bg-gray-50 p-3 text-xs leading-relaxed text-gray-600">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#7a2e3f]" />
          As chaves ficam criptografadas no banco de dados e nunca aparecem inteiras de novo, nem para você. Para trocar, é só colar a nova.
        </p>
      </div>
    </Drawer>
  );
}

const METHOD_ICON: Record<PayMethod, LucideIcon> = { pix: QrCode, credit_card: CreditCard, boleto: Receipt };
/** The server only reports 'simulated' as effective where test payments are allowed (never in production). */
const SIMULATED_LABEL = 'Pagamento de teste (só no seu computador)';

export function RoutingEditor({ views, saved, effective }: { views: IntegrationView[]; saved: Partial<PaymentRouting>; effective: Partial<PaymentRouting> }) {
  const [r, setR] = useState<PaymentRouting>({ pix: saved.pix ?? '', credit_card: saved.credit_card ?? '', boleto: saved.boleto ?? '' });
  const [base, setBase] = useState(JSON.stringify(r));
  const { run, pending } = useRunAction();
  const usable = (id: string) => { const v = views.find(x => x.id === id); return !!v && v.enabled && v.status !== 'not_configured'; };
  const anyGateway = PAYMENT_GATEWAYS.some(g => usable(g.id));
  const usingTest = Object.values(effective).includes('simulated');
  return (
    <div className="space-y-4">
      {!anyGateway && (
        <Card className="border-amber-200 bg-amber-50/60">
          <div className="flex items-start gap-3 text-sm text-amber-900">
            <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" />
            <div><p className="font-medium">Nenhum gateway de pagamento ligado.</p><p className="text-amber-800">Configure pelo menos um na aba Integrações para a loja poder vender.{usingTest && ' Por enquanto, só o pagamento de teste funciona (no seu computador); ele não existe na loja no ar.'}</p></div>
          </div>
        </Card>
      )}
      <Card>
        <p className="mb-4 text-sm text-gray-600">Escolha qual gateway recebe cada forma de pagamento. Em <b>Automático</b>, a loja usa o primeiro gateway ligado que aceita aquele meio.</p>
        <div className="space-y-3">
          {(['pix', 'credit_card', 'boleto'] as PayMethod[]).map(m => {
            const Icon = METHOD_ICON[m];
            const options = PAYMENT_GATEWAYS.filter(g => g.methods?.includes(m));
            const canTake = (id: string) => (views.find(x => x.id === id)?.methods ?? []).includes(m);
            const eff = effective[m];
            const effName = eff === 'simulated' ? SIMULATED_LABEL : PAYMENT_GATEWAYS.find(g => g.id === eff)?.name;
            return (
              <div key={m} className="rounded-2xl border border-gray-200 p-3.5 sm:p-4">
                <div className="mb-3 flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#dcaeb5]/30 text-[#5a1f2d]"><Icon className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-gray-900">{PAY_METHOD_LABEL[m]}</p>
                    <p className="text-xs text-gray-500">{eff ? <>Hoje vai para <b className="text-gray-700">{effName}</b></> : <span className="text-amber-700">Indisponível na loja: nenhum gateway ligado aceita {PAY_METHOD_LABEL[m].toLowerCase()}.</span>}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={PAY_METHOD_LABEL[m]}>
                  {[{ id: '', name: 'Automático' }, ...options].map(g => {
                    const ok = g.id === '' || (usable(g.id) && canTake(g.id));
                    const on = r[m] === g.id;
                    return (
                      <button key={g.id || 'auto'} type="button" role="radio" aria-checked={on} disabled={!ok} onClick={() => setR(x => ({ ...x, [m]: g.id }))}
                        title={ok ? undefined : usable(g.id) ? 'Falta configuração para este meio (veja Integrações)' : 'Configure e ligue este gateway primeiro'}
                        className={cx('relative rounded-xl border px-3.5 py-2 text-sm font-medium transition',
                          on ? 'border-[#7a2e3f] bg-[#dcaeb5]/20 text-[#5a1f2d] ring-1 ring-[#7a2e3f]' : 'border-gray-200 text-gray-700 hover:border-gray-300 hover:bg-gray-50',
                          !ok && 'cursor-not-allowed opacity-45 hover:bg-transparent')}>
                        {g.name}{!ok && <span className="ml-1 text-[11px] font-normal">({usable(g.id) ? 'incompleto' : 'desligado'})</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-5 flex justify-end border-t border-gray-100 pt-4">
          <Button variant="primary" loading={pending} disabled={JSON.stringify(r) === base} onClick={() => run(() => savePaymentRoutingAction(r), { onSuccess: () => setBase(JSON.stringify(r)) })}>Salvar roteamento</Button>
        </div>
      </Card>
    </div>
  );
}
