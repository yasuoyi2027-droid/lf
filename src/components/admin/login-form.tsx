'use client';
import { useActionState, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CircleAlert, Eye, EyeOff, LoaderCircle, Lock } from 'lucide-react';
import { loginAction, type LoginState } from '@/lib/admin/actions/auth';
import { btn, inputCls } from './ui/basic';

export function LoginForm({ storeName, next }: { storeName: string; next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, undefined);
  const [show, setShow] = useState(false);
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: 'easeOut' }}
      className="relative w-full max-w-sm">
      <div className="mb-6 flex flex-col items-center text-center">
        <div className="mb-3 grid h-12 w-12 place-items-center rounded-xl bg-[#1f1f1f] text-white shadow-sm">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="text-xl font-semibold text-gray-900">{storeName}</h1>
        <p className="mt-1 text-sm text-gray-500">Entre para acessar o painel</p>
      </div>
      <form action={action} className="space-y-4 rounded-xl border border-gray-200/80 bg-white p-6 shadow-[0_1px_0_rgba(16,24,40,.04),0_8px_24px_rgba(16,24,40,.08)]">
        <input type="hidden" name="next" value={next} />
        <div className="space-y-1.5">
          <label htmlFor="email" className="text-[13px] font-medium text-gray-700">E-mail</label>
          <input id="email" name="email" type="email" autoComplete="username" required defaultValue={state?.email} className={inputCls} placeholder="voce@exemplo.com" />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="password" className="text-[13px] font-medium text-gray-700">Senha</label>
          <div className="relative">
            <input id="password" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" required className={inputCls + ' pr-10'} />
            <button type="button" onClick={() => setShow(s => !s)} className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-gray-400 hover:text-gray-700" aria-label={show ? 'Esconder senha' : 'Mostrar senha'}>
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <AnimatePresence>
          {state?.error && (
            <motion.p key="login-error" initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: [0, -6, 6, -3, 3, 0] }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}
              role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {state.error}
            </motion.p>
          )}
        </AnimatePresence>
        <button disabled={pending} className={btn('primary') + ' h-11 w-full text-[15px]'}>
          {pending && <LoaderCircle className="h-4 w-4 animate-spin" />} Entrar
        </button>
      </form>
      <p className="mt-6 text-center text-xs text-gray-400">Área restrita · acesso registrado</p>
    </motion.div>
  );
}
