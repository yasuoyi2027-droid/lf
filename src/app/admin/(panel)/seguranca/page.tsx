import type { Metadata } from 'next';
import Link from 'next/link';
import { CircleAlert, CircleCheck, Clock, ShieldCheck } from 'lucide-react';
import { requireOwner } from '@/lib/auth';
import { adminHost } from '@/lib/admin-host';
import { device } from '@/lib/device';
import { onVercel } from '@/lib/env';
import { simulatedAllowed } from '@/lib/payments';
import { recentSecurity, securityCounts } from '@/lib/security-log';
import { SECURITY_KINDS, type SecurityKind } from '@/lib/security-kinds';
import { db, schema } from '@/lib/db';
import { fmtDateTime } from '@/lib/admin/format';
import { Card, CardTitle, EmptyState, Page, PageHeader, cx } from '@/components/admin/ui/basic';

export const metadata: Metadata = { title: 'Segurança' };

type Check = { state: 'ok' | 'todo' | 'later'; title: string; text: string; href?: string; action?: string };

export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const me = await requireOwner();
  const alerts = (await searchParams).ver === 'avisos';
  const [users, counts, log] = await Promise.all([
    db.select({ id: schema.adminUsers.id, name: schema.adminUsers.name, role: schema.adminUsers.role, totp: schema.adminUsers.totpEnabledAt, last: schema.adminUsers.lastLoginAt }).from(schema.adminUsers),
    securityCounts(), recentSecurity(60, alerts),
  ]);
  const live = onVercel();
  const no2fa = users.filter(u => u.role === 'owner' && !u.totp);
  const mine = no2fa.some(u => u.id === me.id);
  const old = users.filter(u => u.id !== me.id && (!u.last || Date.now() - u.last.getTime() > 60 * 86400_000));
  const checks: Check[] = [
    no2fa.length
      ? { state: 'todo', title: 'Ligue a proteção em duas etapas', text: mine ? 'Além da senha, o painel pede um código do seu celular. É o que mais protege a loja.' : `Falta ligar: ${no2fa.map(u => u.name).join(', ')}.`, href: '/admin/conta/', action: 'Ligar' }
      : { state: 'ok', title: 'Proteção em duas etapas ligada', text: 'Só a senha não basta para entrar como dona(o).' },
    old.length
      ? { state: 'todo', title: 'Tem acesso parado há mais de 2 meses', text: `${old.map(u => u.name).join(', ')}. Se a pessoa não trabalha mais aí, exclua.`, href: '/admin/usuarios/', action: 'Ver' }
      : { state: 'ok', title: 'Só entra quem usa', text: `${users.length} ${users.length === 1 ? 'pessoa tem' : 'pessoas têm'} acesso ao painel.` },
    simulatedAllowed()
      ? { state: live ? 'todo' : 'later', title: 'Pagamento de teste ligado', text: 'Só funciona neste computador. Na internet ele se desliga sozinho.' }
      : { state: 'ok', title: 'Pagamento de teste desligado', text: 'Pedido só vira pago quando o banco confirma.' },
    adminHost()
      ? { state: 'ok', title: 'Painel em endereço separado', text: `Só abre em ${adminHost()}. No site da loja ele nem existe.` }
      : { state: live ? 'todo' : 'later', title: 'Painel em endereço separado', text: 'Quando a loja tiver domínio, o painel vai para admin.seudominio.com.br e some do site da loja.' },
    { state: 'later', title: 'Firewall da Vercel', text: 'É ele que segura os ataques gigantes. Liga em 2 minutos depois que a loja estiver no ar (passo a passo abaixo).' },
  ];
  const always = [
    'Senha errada 5 vezes: espera 15 minutos',
    'Acessos em excesso do mesmo lugar são barrados',
    'Robôs procurando brechas não passam da porta',
    'CPF e chaves guardados com criptografia',
    'Preço, frete e desconto conferidos no servidor',
    'Painel sem uso por 1 dia: sai sozinho',
    'E-mail quando alguém entra de um aparelho novo',
    'Limite de pedidos sem pagar, para ninguém prender o estoque',
  ];
  return (
    <Page>
      <PageHeader title="Segurança" description="O que está protegido, quem entrou no painel e o que fazer se atacarem a loja." back={{ href: '/admin/configuracoes/', label: 'Configurações' }} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-5">
        <Card>
          <CardTitle description="Verde está certo. Amarelo precisa de você.">Checklist</CardTitle>
          <ul className="divide-y divide-gray-100">
            {checks.map(c => {
              const Icon = c.state === 'ok' ? CircleCheck : c.state === 'todo' ? CircleAlert : Clock;
              return (
                <li key={c.title} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <Icon className={cx('mt-0.5 h-5 w-5 shrink-0', c.state === 'ok' ? 'text-emerald-600' : c.state === 'todo' ? 'text-amber-600' : 'text-gray-400')} aria-label={c.state === 'ok' ? 'Certo' : c.state === 'todo' ? 'Precisa de você' : 'Depois de publicar'} />
                  <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-gray-900">{c.title}</p><p className="text-[13px] leading-snug text-gray-600">{c.text}</p></div>
                  {c.href && <Link href={c.href} className="inline-flex h-9 shrink-0 items-center rounded-lg border border-gray-200 px-3 text-[13px] font-medium text-gray-800 hover:bg-gray-50">{c.action}</Link>}
                </li>
              );
            })}
          </ul>
        </Card>
        <Card>
          <CardTitle description="Funciona o tempo todo, sem você fazer nada.">Sempre ligado</CardTitle>
          <ul className="grid gap-2.5 text-[13px] leading-snug text-gray-700">
            {always.map(t => <li key={t} className="flex gap-2.5"><ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" /> {t}</li>)}
          </ul>
        </Card>
        <Card className="lg:col-span-2">
          <CardTitle description="Se a loja ficar lenta do nada ou com milhares de acessos estranhos.">Estão atacando a loja. E agora?</CardTitle>
          <ol className="list-decimal space-y-2 pl-5 text-[13px] leading-relaxed text-gray-700 marker:font-semibold">
            <li>Entre em <b>vercel.com</b>, abra o projeto da loja e clique em <b>Firewall</b>.</li>
            <li>Ligue o <b>Attack Challenge Mode</b>. Cada visita passa por uma conferência rápida e os robôs ficam de fora. As clientes continuam comprando.</li>
            <li>Na mesma tela, crie uma regra <b>Bypass</b> para o caminho <b>/api/webhooks/</b>. Sem ela, o aviso de que o Pix foi pago pode não chegar. Deixe essa regra pronta desde já.</li>
            <li>Quando acalmar, desligue. Deixe ligado sempre: <b>Bot Protection</b> e o limite de gastos em <b>Spend Management</b>.</li>
            <li>Se foi com o seu acesso, abra <Link className="font-medium text-[#66253a] underline" href="/admin/conta/">Minha conta</Link> e troque a senha. Todo mundo é desconectado na hora.</li>
          </ol>
        </Card>
        <Card className="lg:col-span-2">
          <CardTitle description={counts.fails + counts.blocks ? `Nos últimos 7 dias: ${counts.fails} ${counts.fails === 1 ? 'senha errada' : 'senhas erradas'} e ${counts.blocks} ${counts.blocks === 1 ? 'bloqueio' : 'bloqueios'}.` : 'Nenhuma tentativa estranha nos últimos 7 dias.'}
            action={<span className="flex gap-1 text-[13px] font-medium">
              <Link href="/admin/seguranca/" scroll={false} aria-current={!alerts} className={cx('rounded-lg px-3 py-1.5', !alerts ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100')}>Tudo</Link>
              <Link href="/admin/seguranca/?ver=avisos" scroll={false} aria-current={alerts} className={cx('rounded-lg px-3 py-1.5', alerts ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100')}>Só importantes</Link>
            </span>}>Quem fez o quê no painel</CardTitle>
          {log.length === 0 ? <EmptyState compact icon={ShieldCheck} title="Nada por aqui ainda" description="Logins, mudanças de senha, chaves e planilhas baixadas aparecem nesta lista." /> : (
            <ul className="divide-y divide-gray-100">
              {log.map(l => {
                const k = SECURITY_KINDS[l.kind as SecurityKind] as { label: string; alert?: boolean } | undefined;
                return (
                  <li key={l.id} className="flex items-start gap-3 py-2.5 text-[13px]">
                    <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', k?.alert ? 'bg-amber-500' : 'bg-gray-300')} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-gray-900"><b className="font-semibold">{l.who}</b> · {k?.label ?? l.kind}{l.detail && <>: {l.detail}</>}</p>
                      <p className="text-xs text-gray-500">{fmtDateTime(l.at)} · {device(l.userAgent).name}{l.ip && ` · ${l.ip}`}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </Page>
  );
}
