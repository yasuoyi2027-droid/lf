'use client';
import { useActionState, useState } from 'react';
import { CircleAlert, Copy, LoaderCircle, LogOut, ShieldCheck, Smartphone } from 'lucide-react';
import { confirmMfaSetupAction, disableMfaAction, regenerateRecoveryCodesAction, restartMfaSetupAction, verifyMfaAction, type MfaFormState } from '@/lib/admin/actions/two-factor';
import { logoutAction } from '@/lib/admin/actions/auth';
import { Card, CardTitle, Field, btn, inputCls } from './ui/basic';
import { Button, useRunAction } from './ui/controls';

const card = 'rounded-xl border border-gray-200/80 bg-white p-6 shadow-[0_1px_0_rgba(16,24,40,.04),0_8px_24px_rgba(16,24,40,.08)]';

function ErrorLine({ text }: { text?: string }) {
  if (!text) return null;
  return <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {text}</p>;
}

function Header({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-6 flex flex-col items-center text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-xl bg-[#1f1f1f] text-white shadow-sm"><ShieldCheck className="h-5 w-5" /></div>
      <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
      <p className="mt-1 text-sm text-gray-500">{subtitle}</p>
    </div>
  );
}

function LeaveLink() {
  return (
    <form action={logoutAction} className="mt-5 text-center">
      <button className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-700"><LogOut className="h-3.5 w-3.5" /> Sair e entrar com outra conta</button>
    </form>
  );
}

/** Second step of the login. */
export function MfaVerifyForm({ next, email }: { next: string; email: string }) {
  const [state, action, pending] = useActionState<MfaFormState, FormData>(verifyMfaAction, undefined);
  const [recovery, setRecovery] = useState(false);
  return (
    <div className="w-full max-w-sm">
      <Header title="Proteção em duas etapas" subtitle={`Abra o aplicativo autenticador no seu celular e digite o código de 6 números da conta ${email}.`} />
      <form action={action} className={card + ' space-y-4'}>
        <input type="hidden" name="next" value={next} />
        <div className="space-y-1.5">
          <label htmlFor="code" className="text-[13px] font-medium text-gray-700">{recovery ? 'Código de recuperação' : 'Código do aplicativo'}</label>
          {recovery
            ? <input key="rc" id="code" name="code" autoComplete="off" required className={inputCls + ' font-mono uppercase tracking-wider'} placeholder="ABCD-EFGH" maxLength={20} />
            : <input key="totp" id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus
                className={inputCls + ' text-center font-mono text-xl tracking-[0.4em]'} placeholder="000000" />}
        </div>
        <ErrorLine text={state?.error} />
        <button disabled={pending} className={btn('primary') + ' h-11 w-full text-[15px]'}>{pending && <LoaderCircle className="h-4 w-4 animate-spin" />} Confirmar</button>
        <button type="button" onClick={() => setRecovery(r => !r)} className="block w-full text-center text-xs text-gray-500 underline-offset-2 hover:underline">
          {recovery ? 'Usar o código do aplicativo' : 'Perdi o celular: usar um código de recuperação'}
        </button>
      </form>
      <p className="mt-4 text-center text-xs text-gray-400">Sem o celular e sem códigos de recuperação? Peça para outra dona(o) da loja desligar a verificação em Usuários.</p>
      <LeaveLink />
    </div>
  );
}

/** First-time setup with QR code, step by step. */
export function MfaSetupForm({ next, qr, secret, required }: { next: string; qr: string; secret: string; required: boolean }) {
  const [state, action, pending] = useActionState<MfaFormState, FormData>(confirmMfaSetupAction, undefined);
  const [copied, setCopied] = useState(false);
  if (state?.codes) return <RecoveryCodes codes={state.codes} next={state.next ?? next} />;
  return (
    <div className="w-full max-w-lg">
      <Header title="Proteção em duas etapas" subtitle={required
        ? 'Para proteger a loja, o painel agora pede um código do seu celular além da senha. Leva 2 minutos e é só uma vez.'
        : 'Além da senha, o painel vai pedir um código do seu celular. Assim, mesmo que alguém descubra a senha, não consegue entrar.'} />
      <form action={action} className={card + ' space-y-5'}>
        <input type="hidden" name="next" value={next} />
        <Step n={1} title="Instale o aplicativo Google Authenticator no seu celular">
          No iPhone, abra a <b>App Store</b>; no Android, abra a <b>Play Store</b>. Procure por <b>Google Authenticator</b> e instale (é grátis).
          Se você já usa outro autenticador (Microsoft Authenticator, Authy, 1Password), pode usar ele.
        </Step>
        <Step n={2} title="Escaneie o QR code">
          No aplicativo, toque em <b>+</b> e depois em <b>Ler código QR</b>. Aponte a câmera para o quadrado abaixo.
          <div className="mt-3 flex flex-col items-center gap-3 rounded-lg bg-gray-50 p-4 sm:flex-row">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="QR code para o aplicativo autenticador" width={180} height={180} className="rounded-md border border-gray-200 bg-white" />
            <div className="min-w-0 text-xs text-gray-500">
              Não consegue escanear? No aplicativo escolha <b>Inserir chave de configuração</b> e digite esta chave:
              <div className="mt-2 flex items-center gap-2">
                <code className="break-all rounded bg-white px-2 py-1 font-mono text-[13px] text-gray-800 ring-1 ring-gray-200">{secret}</code>
                <button type="button" aria-label="Copiar chave" className="rounded p-1 text-gray-400 hover:text-gray-700"
                  onClick={() => { navigator.clipboard?.writeText(secret.replace(/\s/g, '')).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {}); }}>
                  <Copy className="h-4 w-4" />
                </button>
                {copied && <span className="text-[#7a2e3f]">copiada</span>}
              </div>
            </div>
          </div>
        </Step>
        <Step n={3} title="Digite o código de 6 números que apareceu no aplicativo">
          <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required
            className={inputCls + ' mt-2 max-w-48 text-center font-mono text-xl tracking-[0.4em]'} placeholder="000000" aria-label="Código de 6 números" />
          <p className="mt-1 text-xs text-gray-400">O código muda a cada 30 segundos. Use o que estiver na tela.</p>
        </Step>
        <ErrorLine text={state?.error} />
        <button disabled={pending} className={btn('primary') + ' h-11 w-full text-[15px]'}>{pending && <LoaderCircle className="h-4 w-4 animate-spin" />} Ativar proteção</button>
      </form>
      {required && <LeaveLink />}
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#7a2e3f] text-[13px] font-semibold text-white">{n}</div>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium text-gray-900">{title}</p>
        <div className="mt-1 text-[13px] leading-relaxed text-gray-600">{children}</div>
      </div>
    </div>
  );
}

/** Shown once after setup (and after generating new ones in Minha conta). */
export function RecoveryCodes({ codes, next }: { codes: string[]; next?: string }) {
  const [saved, setSaved] = useState(false);
  const text = codes.join('\n');
  return (
    <div className="w-full max-w-lg">
      <Header title="Pronto! Proteção ativada" subtitle="Guarde estes 10 códigos de recuperação. Cada um funciona uma vez, se você perder o celular." />
      <div className={card + ' space-y-4'}>
        <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-800">
          <Smartphone className="mt-0.5 h-4 w-4 shrink-0" /> Eles não serão mostrados de novo. Anote no papel, tire um print ou salve no gerenciador de senhas.
        </div>
        <ul className="grid grid-cols-2 gap-2 font-mono text-[15px] text-gray-800">
          {codes.map(c => <li key={c} className="rounded-md bg-gray-50 px-3 py-1.5 text-center ring-1 ring-gray-200">{c}</li>)}
        </ul>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn('secondary')} onClick={() => navigator.clipboard?.writeText(text).catch(() => {})}><Copy className="h-4 w-4" /> Copiar</button>
          <a className={btn('secondary')} download="codigos-de-recuperacao.txt" href={`data:text/plain;charset=utf-8,${encodeURIComponent(text + '\n')}`}>Baixar .txt</a>
        </div>
        {next && (
          <>
            <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={saved} onChange={e => setSaved(e.target.checked)} /> Já guardei os códigos</label>
            <a href={next} aria-disabled={!saved} onClick={e => { if (!saved) e.preventDefault(); }}
              className={btn('primary') + ' h-11 w-full text-[15px]' + (saved ? '' : ' pointer-events-none opacity-50')}>Continuar para o painel</a>
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------- Minha conta card ---------------- */

export function TwoFactorCard({ enabled, enabledAt, codesLeft, canDisable }: { enabled: boolean; enabledAt: string | null; codesLeft: number; canDisable: boolean }) {
  const { run, pending } = useRunAction();
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  if (codes) return <Card><RecoveryCodes codes={codes} /><div className="mt-4 flex justify-end"><Button onClick={() => setCodes(null)}>Fechar</Button></div></Card>;
  return (
    <Card>
      <CardTitle description="Além da senha, o painel pede um código do aplicativo autenticador do seu celular.">Proteção em duas etapas</CardTitle>
      {!enabled ? (
        <div className="space-y-3">
          <p className="text-sm text-gray-600">Desligada. É opcional, mas recomendamos ligar: mesmo que alguém descubra sua senha, não consegue entrar.</p>
          <a href="/admin/login/configurar-2fa/?next=%2Fadmin%2Fconta%2F" className={btn('primary')}><ShieldCheck className="h-4 w-4" /> Ativar agora</a>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="flex items-center gap-2 text-sm text-gray-700"><ShieldCheck className="h-4 w-4 text-[#7a2e3f]" /> Ativada{enabledAt ? ` desde ${new Date(enabledAt).toLocaleDateString('pt-BR')}` : ''}. Códigos de recuperação restantes: <b>{codesLeft}</b></p>
          <Field label="Código atual do aplicativo" htmlFor="mfa-code" hint="Necessário para as opções abaixo.">
            <input id="mfa-code" value={code} onChange={e => setCode(e.target.value)} inputMode="numeric" maxLength={20} className={inputCls + ' max-w-48 font-mono'} placeholder="000000" />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button loading={pending} disabled={!code.trim()} onClick={() => run(() => regenerateRecoveryCodesAction({ code }), { onSuccess: d => { setCode(''); if (d) setCodes(d); } })}>Gerar novos códigos de recuperação</Button>
            <Button loading={pending} disabled={!code.trim()} onClick={() => run(() => restartMfaSetupAction({ code }), { success: false, onSuccess: () => { window.location.href = '/admin/login/configurar-2fa/?next=%2Fadmin%2Fconta%2F'; } })}>Trocar de celular</Button>
            {canDisable && <Button variant="danger" loading={pending} disabled={!code.trim()} onClick={() => run(() => disableMfaAction({ code }), { onSuccess: () => setCode('') })}>Desligar</Button>}
          </div>
        </div>
      )}
    </Card>
  );
}
