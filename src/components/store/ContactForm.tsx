'use client';
import { useActionState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { sendContact, type FormState } from '@/app/(store)/actions';
import { keepValuesSubmit } from './useKeepValues';

export function ContactForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(sendContact, null);
  const form = useRef<HTMLFormElement>(null);
  // the typed text survives an error; it is only cleared once the message was sent
  useEffect(() => { if (state?.ok) form.current?.reset(); }, [state]);
  const err = (k: string) => (state?.errors?.[k] ? <div className="err" id={`c-${k}-err`}>{state.errors[k]}</div> : null);
  const inv = (k: string) => (state?.errors?.[k] ? { 'aria-invalid': true, 'aria-describedby': `c-${k}-err` } : {});
  return (
    <form ref={form} className="box form" action={action} onSubmit={keepValuesSubmit(action)}>
      <AnimatePresence>
        {state && (
          <motion.div className="msg-box" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className={state.ok ? 'alert-ok' : 'alert-err'} role={state.ok ? 'status' : 'alert'}>{state.message}</div>
          </motion.div>
        )}
      </AnimatePresence>
      <input className="hp" name="website" tabIndex={-1} autoComplete="off" aria-hidden />
      <label htmlFor="c-name">Nome</label><input id="c-name" name="name" required minLength={2} maxLength={120} autoComplete="name" {...inv('name')} />{err('name')}
      <label htmlFor="c-email">E-mail</label><input id="c-email" name="email" type="email" required maxLength={200} autoComplete="email" {...inv('email')} />{err('email')}
      <label htmlFor="c-phone">Telefone <small>(opcional)</small></label><input id="c-phone" name="phone" type="tel" maxLength={30} autoComplete="tel" inputMode="tel" pattern="[\d\s\(\)\+\-]*" title="Use só números, espaços, parênteses, + ou -" {...inv('phone')} />{err('phone')}
      <label htmlFor="c-msg">Mensagem</label><textarea id="c-msg" name="message" required minLength={5} maxLength={4000} {...inv('message')} />{err('message')}
      <button className="btn-pill" disabled={pending}>{pending ? 'Enviando…' : 'Enviar'}</button>
    </form>
  );
}
