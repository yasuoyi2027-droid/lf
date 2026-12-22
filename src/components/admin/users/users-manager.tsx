'use client';
import { useState } from 'react';
import { motion } from 'motion/react';
import { Crown, Headset, KeyRound, LockOpen, MoreHorizontal, RefreshCw, Shield, ShieldCheck, ShieldOff, Trash2, UserPlus, Users } from 'lucide-react';
import { createUserAction, deleteUserAction, resetUserMfaAction, resetUserPasswordAction, setUserRoleAction, unlockUserLoginAction } from '@/lib/admin/actions/users';
import { fmtDateTime, fmtRelative } from '@/lib/admin/format';
import { Badge, Card, EmptyState, Field, cx, inputCls } from '../ui/basic';
import { Button, useRunAction } from '../ui/controls';
import { Modal, useConfirm } from '../ui/feedback';

type U = { id: string; name: string; email: string; role: 'owner' | 'staff' | 'support'; createdAt: string; lastLoginAt: string | null; mfa: boolean };

const genPassword = () => {
  const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const r = crypto.getRandomValues(new Uint32Array(16));
  return Array.from(r, n => a[n % a.length]).join('');
};

function PasswordInput({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  return (
    <div className="flex gap-2">
      <input id={id} value={value} onChange={e => onChange(e.target.value)} className={cx(inputCls, 'font-mono')} autoComplete="new-password" spellCheck={false} />
      <Button className="shrink-0" onClick={() => onChange(genPassword())}><RefreshCw className="h-4 w-4" /> Gerar</Button>
    </div>
  );
}

const ROLE_INFO = {
  owner: { label: 'Dona(o)', icon: Crown, desc: 'Acesso total: configurações, integrações e usuários.' },
  staff: { label: 'Equipe', icon: Shield, desc: 'Pedidos, produtos, clientes e loja. Não vê configurações nem integrações.' },
  support: { label: 'Atendente', icon: Headset, desc: 'Só responde o chat da loja. Não vê vendas, produtos nem clientes.' },
} as const;

export function UsersManager({ users, meId }: { users: U[]; meId: string }) {
  const [creating, setCreating] = useState(false);
  const [resetting, setResetting] = useState<U | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const { run, pending } = useRunAction();
  const confirm = useConfirm();

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button variant="primary" onClick={() => setCreating(true)}><UserPlus className="h-4 w-4" /> Adicionar pessoa</Button>
      </div>
      {users.length === 0 ? (
        <Card><EmptyState icon={Users} title="Nenhum usuário" /></Card>
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-gray-100">
            {users.map((u, i) => {
              const R = ROLE_INFO[u.role];
              const me = u.id === meId;
              return (
                <motion.li key={u.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                  <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-semibold', u.role === 'owner' ? 'bg-[#dcaeb5] text-[#3b1420]' : 'bg-gray-100 text-gray-600')}>
                    {u.name.split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 truncate text-sm font-semibold text-gray-900">{u.name}{me && <span className="rounded-full bg-gray-100 px-1.5 py-px text-[10px] font-medium text-gray-500">você</span>}</p>
                    <p className="truncate text-xs text-gray-500">{u.email}</p>
                  </div>
                  <div className="hidden text-right sm:block">
                    <p className="text-xs text-gray-500" title={u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : undefined}>{u.lastLoginAt ? `Último acesso ${fmtRelative(u.lastLoginAt)}` : 'Nunca entrou'}</p>
                    <p className={cx('mt-0.5 inline-flex items-center gap-1 text-[11px]', u.mfa ? 'text-[#7a2e3f]' : 'text-gray-400')}>{u.mfa ? <><ShieldCheck className="h-3 w-3" /> 2 etapas ativa</> : <><ShieldOff className="h-3 w-3" /> sem 2 etapas</>}</p>
                  </div>
                  <Badge tone={u.role === 'owner' ? 'teal' : 'gray'} dot={false} className="gap-1"><R.icon className="h-3 w-3" />{R.label}</Badge>
                  {!me ? (
                    <div className="relative">
                      <button onClick={() => setMenu(m => (m === u.id ? null : u.id))} className="grid h-8 w-8 place-items-center rounded-lg text-gray-500 hover:bg-gray-100" aria-label={`Ações para ${u.name}`} aria-haspopup="menu"><MoreHorizontal className="h-4 w-4" /></button>
                      {menu === u.id && (
                        <>
                          <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
                          <motion.div role="menu" initial={{ opacity: 0, scale: 0.97, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} className="absolute right-0 z-50 mt-1 w-56 origin-top-right rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl">
                            {(['support', 'staff', 'owner'] as const).filter(r => r !== u.role).map(r => {
                              const I = ROLE_INFO[r].icon;
                              return (
                                <button key={r} role="menuitem" disabled={pending} onClick={async () => {
                                  setMenu(null);
                                  // giving full access (settings, integrations, users) is one misclick away: ask first
                                  if (r === 'owner' && !(await confirm({ title: `Dar acesso total para ${u.name}?`, message: 'Ela(e) vai poder mexer em configurações, integrações, pagamentos e em outros usuários.', confirmLabel: 'Dar acesso total' }))) return;
                                  run(() => setUserRoleAction(u.id, r));
                                }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"><I className="h-4 w-4" /> {r === 'owner' ? 'Tornar Dona(o)' : `Mudar para ${ROLE_INFO[r].label}`}</button>
                              );
                            })}
                            <button role="menuitem" onClick={() => { setMenu(null); setResetting(u); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"><KeyRound className="h-4 w-4" /> Redefinir senha</button>
                            <button role="menuitem" disabled={pending} onClick={() => { setMenu(null); run(() => unlockUserLoginAction(u.id)); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"><LockOpen className="h-4 w-4" /> Desbloquear login</button>
                            {u.mfa && <button role="menuitem" disabled={pending} onClick={async () => {
                              setMenu(null);
                              if (await confirm({ title: `Desligar a verificação em duas etapas de ${u.name}?`, message: 'Use só se a pessoa perdeu o celular. Ela será desconectada e vai configurar de novo no próximo login.', confirmLabel: 'Desligar', danger: true })) run(() => resetUserMfaAction(u.id));
                            }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"><ShieldOff className="h-4 w-4" /> Desligar 2 etapas (perdeu o celular)</button>}
                            <button role="menuitem" onClick={async () => {
                              setMenu(null);
                              if (await confirm({ title: `Excluir ${u.name}?`, message: 'A pessoa perde o acesso ao painel na hora.', confirmLabel: 'Excluir', danger: true })) run(() => deleteUserAction(u.id));
                            }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" /> Excluir</button>
                          </motion.div>
                        </>
                      )}
                    </div>
                  ) : <span className="w-8" />}
                </motion.li>
              );
            })}
          </ul>
        </Card>
      )}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {(['owner', 'staff', 'support'] as const).map(r => {
          const R = ROLE_INFO[r];
          return (
            <div key={r} className="flex items-start gap-3 rounded-xl border border-dashed border-gray-200 p-3.5 text-xs text-gray-600">
              <R.icon className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" /><p><b className="text-gray-800">{R.label}:</b> {R.desc}</p>
            </div>
          );
        })}
      </div>
      <CreateUserModal open={creating} onClose={() => setCreating(false)} />
      <ResetPasswordModal user={resetting} onClose={() => setResetting(null)} />
    </>
  );
}

function CreateUserModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [f, setF] = useState({ name: '', email: '', password: '', role: 'staff' as U['role'] });
  const { run, pending } = useRunAction();
  const submit = () => run(() => createUserAction(f), { onSuccess: () => { setF({ name: '', email: '', password: '', role: 'staff' }); onClose(); } });
  return (
    <Modal open={open} onClose={onClose} title="Adicionar pessoa" description="Ela entra em /admin com este e-mail e senha. Peça para trocar a senha no primeiro acesso."
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" loading={pending} onClick={submit}>Criar acesso</Button></>}>
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); submit(); }}>
        <Field label="Nome" htmlFor="nu-name"><input id="nu-name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} className={inputCls} autoFocus /></Field>
        <Field label="E-mail" htmlFor="nu-email"><input id="nu-email" type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} className={inputCls} autoComplete="off" /></Field>
        <Field label="Senha inicial" htmlFor="nu-pass" hint="Mínimo 10 caracteres. Use Gerar e envie para a pessoa por um canal seguro."><PasswordInput id="nu-pass" value={f.password} onChange={password => setF({ ...f, password })} /></Field>
        <div>
          <p className="mb-2 text-sm font-medium text-gray-700">Permissão</p>
          <div className="grid grid-cols-1 gap-2" role="radiogroup">
            {(['support', 'staff', 'owner'] as const).map(r => {
              const R = ROLE_INFO[r];
              const on = f.role === r;
              return (
                <button key={r} type="button" role="radio" aria-checked={on} onClick={() => setF({ ...f, role: r })}
                  className={cx('rounded-xl border p-3 text-left transition', on ? 'border-[#7a2e3f] bg-[#dcaeb5]/15 ring-1 ring-[#7a2e3f]' : 'border-gray-200 hover:bg-gray-50')}>
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-900"><R.icon className="h-4 w-4" /> {R.label}</p>
                  <p className="mt-0.5 text-xs text-gray-500">{R.desc}</p>
                </button>
              );
            })}
          </div>
        </div>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}

function ResetPasswordModal({ user, onClose }: { user: U | null; onClose: () => void }) {
  const [pw, setPw] = useState('');
  const { run, pending } = useRunAction();
  return (
    <Modal open={!!user} onClose={onClose} size="sm" title="Redefinir senha" description={user ? `Nova senha para ${user.name}. Ela será desconectada de todos os aparelhos.` : ''}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" loading={pending} onClick={() => user && run(() => resetUserPasswordAction(user.id, pw), { onSuccess: () => { setPw(''); onClose(); } })}>Salvar senha</Button></>}>
      <Field label="Nova senha" htmlFor="rp-pass"><PasswordInput id="rp-pass" value={pw} onChange={setPw} /></Field>
    </Modal>
  );
}
