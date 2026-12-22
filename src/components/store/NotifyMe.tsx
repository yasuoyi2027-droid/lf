'use client';
import { useState, useTransition } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { requestStockAlert } from '@/app/(store)/actions';
import { Check } from './icons';

/** "Avise-me quando chegar": one field that takes WhatsApp or e-mail. */
export function NotifyMe({ variantId, label }: { variantId: number; label: string }) {
  const [value, setValue] = useState('');
  const [trap, setTrap] = useState('');
  const [state, setState] = useState<{ ok: boolean; message: string; variantId: number } | null>(null);
  const [pending, start] = useTransition();
  const mine = state?.variantId === variantId ? state : null;
  return (
    <motion.div className="notify-box" key={variantId} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
      <AnimatePresence mode="wait" initial={false}>
        {mine?.ok ? (
          <motion.div key="ok" className="notify-ok" role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }}><Check c="#1f7a4a" s={20} /><span><b>{mine.message}</b></span></motion.div>
        ) : (
          <motion.form key="f" exit={{ opacity: 0 }} onSubmit={e => {
            e.preventDefault();
            start(async () => {
              try { setState({ ...(await requestStockAlert(variantId, value, trap)), variantId }); }
              catch { setState({ ok: false, message: 'Não deu certo agora. Tente de novo.', variantId }); }
            });
          }}>
            <b className="t">Quer que a gente te avise?</b>
            <p>{label ? <><b>{label}</b> esgotou. </> : 'Esta peça esgotou. '}Deixe seu WhatsApp ou e-mail e avisamos quando chegar.</p>
            <div className="row">
              <input value={value} onChange={e => setValue(e.target.value)} placeholder="WhatsApp ou e-mail" aria-label="Seu WhatsApp ou e-mail" autoComplete="off" autoCapitalize="none" required maxLength={200} aria-invalid={mine ? !mine.ok : undefined} />
              <input className="hp" value={trap} onChange={e => setTrap(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden name="website" />
              <button className="btn-pill" disabled={pending}>{pending ? <span className="spinner" aria-label="Enviando" /> : 'Avise-me'}</button>
            </div>
            {mine && !mine.ok && <div className="err" role="alert">{mine.message}</div>}
            <small>Usamos seu contato só para este aviso.</small>
          </motion.form>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
