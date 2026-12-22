'use client';
import { useState } from 'react';
import { Eye, EyeOff, LogOut, Monitor, Smartphone } from 'lucide-react';
import { changePasswordAction, logoutOtherSessionsAction, updateProfileAction } from '@/lib/admin/actions/auth';
import { device } from '@/lib/device';
import { MIN_PASSWORD } from '@/lib/password-rules';
import { fmtRelative } from '@/lib/admin/format';
import { Card, CardTitle, Field, cx, inputCls } from '../ui/basic';
import { Button, useRunAction } from '../ui/controls';

export function ProfileForm({ name, email, role }: { name: string; email: string; role: 'owner' | 'staff' | 'support' }) {
  const [n, setN] = useState(name);
  const [saved, setSaved] = useState(name);
  const { run, pending } = useRunAction();
  return (
    <Card>
      <CardTitle>Seus dados</CardTitle>
      <div className="space-y-4">
        <Field label="Nome" htmlFor="me-name"><input id="me-name" value={n} onChange={e => setN(e.target.value)} className={inputCls} /></Field>
        <Field label="E-mail de acesso" htmlFor="me-email" hint={role === 'owner' ? 'Para trocar o e-mail, crie outro usuário em Usuários.' : 'Para trocar, fale com a dona da loja.'}>
          <input id="me-email" value={email} readOnly className={cx(inputCls, 'bg-gray-50 text-gray-500')} />
        </Field>
      </div>
      <div className="mt-5 flex justify-end border-t border-gray-100 pt-4">
        <Button variant="primary" loading={pending} disabled={n.trim() === saved} onClick={() => run(() => updateProfileAction({ name: n }), { onSuccess: () => setSaved(n.trim()) })}>Salvar</Button>
      </div>
    </Card>
  );
}

function strength(p: string) {
  let s = 0;
  if (p.length >= MIN_PASSWORD) s++;
  if (p.length >= 14) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p) && /[^a-zA-Z0-9]/.test(p)) s++;
  return s;
}

export function PasswordForm() {
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [show, setShow] = useState(false);
  const { run, pending } = useRunAction();
  const st = strength(f.next);
  const labels = ['Muito fraca', 'Fraca', 'Razoável', 'Boa', 'Forte'];
  const type = show ? 'text' : 'password';
  return (
    <Card>
      <CardTitle description="Ao trocar, os outros aparelhos são desconectados." action={<button type="button" onClick={() => setShow(s => !s)} className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-800">{show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}{show ? 'Esconder' : 'Mostrar'}</button>}>Trocar senha</CardTitle>
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); run(() => changePasswordAction(f), { onSuccess: () => setF({ current: '', next: '', confirm: '' }) }); }}>
        <Field label="Senha atual" htmlFor="pw-cur"><input id="pw-cur" type={type} value={f.current} onChange={e => setF({ ...f, current: e.target.value })} className={inputCls} autoComplete="current-password" /></Field>
        <Field label="Nova senha" htmlFor="pw-new">
          <input id="pw-new" type={type} value={f.next} onChange={e => setF({ ...f, next: e.target.value })} className={inputCls} autoComplete="new-password" />
          {f.next && (
            <div className="mt-2 flex items-center gap-2">
              <div className="flex flex-1 gap-1">{[0, 1, 2, 3].map(i => <span key={i} className={cx('h-1.5 flex-1 rounded-full transition-colors', i < st ? (st <= 1 ? 'bg-red-400' : st === 2 ? 'bg-amber-400' : 'bg-emerald-500') : 'bg-gray-200')} />)}</div>
              <span className="w-20 text-right text-[11px] text-gray-500">{labels[st]}</span>
            </div>
          )}
        </Field>
        <Field label="Repita a nova senha" htmlFor="pw-conf"><input id="pw-conf" type={type} value={f.confirm} onChange={e => setF({ ...f, confirm: e.target.value })} className={inputCls} autoComplete="new-password" /></Field>
        <div className="flex justify-end border-t border-gray-100 pt-4">
          <Button type="submit" variant="primary" loading={pending} disabled={!f.current || f.next.length < MIN_PASSWORD || f.next !== f.confirm}>Trocar senha</Button>
        </div>
      </form>
    </Card>
  );
}

type S = { id: string; current: boolean; ip: string | null; userAgent: string | null; createdAt: string };

export function SessionsCard({ sessions }: { sessions: S[] }) {
  const { run, pending } = useRunAction();
  const others = sessions.filter(s => !s.current).length;
  return (
    <Card>
      <CardTitle description="Aparelhos com o painel aberto na sua conta.">Aparelhos conectados</CardTitle>
      <ul className="space-y-2">
        {sessions.filter((s, i) => s.current || i < 5).map(s => {
          const d = device(s.userAgent);
          const Icon = d.mobile ? Smartphone : Monitor;
          return (
            <li key={s.id} className="flex items-center gap-3 rounded-xl border border-gray-100 p-3">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-gray-100 text-gray-600"><Icon className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-gray-900">{d.name}</p>
                <p className="text-xs text-gray-500">Entrou {fmtRelative(s.createdAt)}</p>
              </div>
              {s.current && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200">Este aparelho</span>}
            </li>
          );
        })}
      </ul>
      {sessions.length > 5 && <p className="mt-2 text-xs text-gray-500">E mais {sessions.length - 5} {sessions.length === 6 ? 'aparelho' : 'aparelhos'} com login antigo.</p>}
      <div className="mt-4 flex justify-end border-t border-gray-100 pt-4">
        <Button loading={pending} disabled={others === 0} onClick={() => run(() => logoutOtherSessionsAction())}><LogOut className="h-4 w-4" /> Desconectar os outros ({others})</Button>
      </div>
    </Card>
  );
}
