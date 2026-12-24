'use client';
import Image from 'next/image';
import { useActionState, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { ReviewSummary } from '@/lib/reviews';
import { submitOrderReview, submitReview, type FormState } from '@/app/(store)/actions';
import { Check, Stars } from './icons';
import { keepValuesSubmit } from './useKeepValues';

const dateFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Sao_Paulo' });

/** One line for the imported reviews, instead of a tag on each: who reads must know they were not bought here. */
function originLine({ items, count, own }: ReviewSummary) {
  const n = count - own.count;
  if (n <= 0) return null;
  const from = [...new Set(items.flatMap(r => (r.source ? [r.source] : [])))].map(s => (/^fornecedor/i.test(s) ? 'com o nosso fornecedor' : `em ${s}`)).join(' e ');
  if (!from) return null;
  return own.count ? `${n} ${n === 1 ? 'avaliação é' : 'avaliações são'} de quem comprou esta peça ${from}.` : `Avaliações de quem comprou esta peça ${from}.`;
}

export function Reviews({ productId, summary }: { productId: number; summary: ReviewSummary }) {
  const [writing, setWriting] = useState(false);
  const [shown, setShown] = useState(8);
  const { avg, count, dist, items } = summary;
  const origin = originLine(summary);
  return (
    <section className="reviews" id="avaliacoes" aria-labelledby="rv-heading">
      <h2 id="rv-heading">Avaliações</h2>
      {count === 0 && !writing && (
        <div className="rv-none">
          <div><b>Esta peça ainda não tem avaliações</b><span>Já comprou? Conte como ficou e ajude outras clientes.</span></div>
          <button className="btn-pill rv-write" onClick={() => setWriting(true)}>Escrever avaliação</button>
        </div>
      )}
      {(count > 0 || writing) && <div className="rv-top" style={count ? undefined : { gridTemplateColumns: '1fr auto' }}>
        {count === 0 && <b>Sua avaliação</b>}
        {count > 0 && <><div className="rv-avg">
          <div className="n">{count ? avg.toLocaleString('pt-BR', { minimumFractionDigits: 1 }) : '–'}</div>
          <Stars value={avg} size={18} />
          <small>{count ? `${count} ${count === 1 ? 'avaliação' : 'avaliações'}` : 'Ainda sem avaliações'}</small>
        </div>
        <div className="rv-dist">
          {[5, 4, 3, 2, 1].map(st => {
            const n = dist[st - 1];
            return (
              <div className="r" key={st}>
                <span>{st} ★</span>
                <div className="bar"><motion.i initial={{ scaleX: 0 }} whileInView={{ scaleX: count ? n / count : 0 }} viewport={{ once: true }} transition={{ duration: 0.8, delay: (5 - st) * 0.06, ease: 'easeOut' }} /></div>
                <span>{n}</span>
              </div>
            );
          })}
        </div></>}
        <button className="btn-pill rv-write" onClick={() => setWriting(w => !w)} aria-expanded={writing}>{writing ? 'Fechar' : 'Escrever avaliação'}</button>
      </div>}
      {origin && <p className="rv-src">{origin}</p>}
      <AnimatePresence initial={false}>
        {writing && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} style={{ overflow: 'hidden' }}>
            <ReviewForm productId={productId} />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="rv-list">
        {items.slice(0, shown).map((r, i) => (
          <motion.article className="rv" key={r.id} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.2 }} transition={{ delay: Math.min(i, 4) * 0.05 }}>
            <div className="rv-h">
              <div className="who">{r.name}{r.verifiedPurchase && <span className="badge-ver"><Check c="#24734a" s={11} />Compra verificada</span>}</div>
              <time dateTime={r.createdAt}>{dateFmt.format(new Date(r.createdAt))}</time>
            </div>
            <div style={{ marginTop: 6 }}><Stars value={r.rating} size={14} /></div>
            {r.title && <h4>{r.title}</h4>}
            <p>{r.body}</p>
            {r.photoUrls.length > 0 && (
              <div className="rv-photos">
                {r.photoUrls.slice(0, 6).map(u => <a key={u} href={u} target="_blank" rel="noopener noreferrer"><Image src={u} alt={`Foto enviada por ${r.name}`} fill sizes="74px" /></a>)}
              </div>
            )}
            {r.adminReply && <div className="rv-reply"><b>Resposta da loja</b>{r.adminReply}</div>}
          </motion.article>
        ))}
      </div>
      {items.length > shown && <button type="button" className="btn-pill ghost-pill rv-more" onClick={() => setShown(n => n + 12)}>Ver mais avaliações</button>}
    </section>
  );
}

const LABELS = ['Péssimo', 'Ruim', 'Regular', 'Bom', 'Excelente'];
const STAR = 'M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7.1L12 17.3 5.8 21l1.6-7.1L2 9.2l7.1-.6z';

export function StarInput({ name = 'rating', initial = 0, invalid = false, onChange }: { name?: string; initial?: number; invalid?: boolean; onChange?: (v: number) => void }) {
  const [v, setVal] = useState(initial);
  const setV = (n: number) => { setVal(n); onChange?.(n); };
  const [hover, setHover] = useState(0);
  const shown = hover || v;
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setV(Math.min(5, v + 1)); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setV(Math.max(1, v - 1)); }
  };
  return (
    <div className={'star-input' + (invalid ? ' invalid' : '')}>
      <div className="si-stars" role="radiogroup" aria-label="Sua nota" onMouseLeave={() => setHover(0)} onKeyDown={onKey}>
        <input type="hidden" name={name} value={v || ''} />
        {[1, 2, 3, 4, 5].map(i => (
          <button key={i} type="button" role="radio" aria-checked={v === i} aria-label={`${i} de 5: ${LABELS[i - 1]}`} tabIndex={(v || 1) === i ? 0 : -1}
            onMouseEnter={() => setHover(i)} onFocus={() => setHover(0)} onClick={() => setV(i)}>
            <motion.svg width="34" height="34" viewBox="0 0 24 24" aria-hidden
              animate={{ scale: v === i ? [1, 1.35, 1] : shown >= i ? 1.06 : 1 }} transition={{ duration: 0.3 }}>
              <path d={STAR} fill="#e7e3e4" />
              <motion.path d={STAR} fill="#f5a623" initial={false} animate={{ opacity: shown >= i ? 1 : 0 }} transition={{ duration: 0.15, delay: hover ? 0 : (i - 1) * 0.03 }} />
            </motion.svg>
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={shown} className={'si-label' + (shown ? ' on' : '')} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.14 }}>
          {shown ? LABELS[shown - 1] : 'Toque para avaliar'}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}

function Result({ state }: { state: FormState }) {
  return (
    <AnimatePresence>
      {state && !state.ok && (
        <motion.div className="msg-box" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
          <div className="alert-err" role="alert">{state.message}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Thanks({ message }: { message: string }) {
  const ref = useRef<HTMLDivElement>(null);
  // the form it replaces is taller: bring the confirmation into view so it is never missed
  useEffect(() => { const el = ref.current; if (el && el.getBoundingClientRect().top < 80) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, []);
  return (
    <motion.div ref={ref} className="rv-thanks" role="status" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.3 }}>
      <motion.span className="rv-thanks-ic" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 16, delay: 0.1 }}><Check s={26} /></motion.span>
      <b>Obrigada pela avaliação!</b>
      <p>{message.replace(/^Obrigad[oa]!\s*/, '') || 'Ela aparece aqui depois da moderação da loja.'}</p>
    </motion.div>
  );
}

const Err = ({ s, k }: { s: FormState; k: string }) => (s?.errors?.[k] ? <div className="err">{s.errors[k]}</div> : null);

/** Blocks submit (and the form reset React does after an action) when no star was chosen. */
function useRatingGuard() {
  const [missing, setMissing] = useState(false);
  const check = (e: React.SyntheticEvent, form: HTMLFormElement | null) => {
    const v = (form?.elements.namedItem('rating') as HTMLInputElement | null)?.value;
    if (!v) { e.preventDefault(); setMissing(true); form?.querySelector<HTMLElement>('.si-stars button')?.focus(); } else setMissing(false);
  };
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => check(e, e.currentTarget);
  /** star check, then send without React's form reset (so a server error never wipes the text) */
  const submitWith = (dispatch: (fd: FormData) => void) => { const send = keepValuesSubmit(dispatch); return (e: React.FormEvent<HTMLFormElement>) => { onSubmit(e); send(e); }; };
  // runs before the browser's own required-field bubbles, so the stars are asked for first
  const onClick = (e: React.MouseEvent<HTMLButtonElement>) => check(e, e.currentTarget.form);
  const msg = missing ? <div className="err si-err" role="alert">Escolha de 1 a 5 estrelas.</div> : null;
  return { onSubmit, submitWith, onClick, msg, missing, clear: () => setMissing(false) };
}

const TAGS = ['Caimento perfeito', 'Tecido de qualidade', 'Tamanho certinho', 'Igual às fotos', 'Chegou rápido'];

/** Review text with a live counter and quick tags that append to it (uncontrolled). */
function BodyField({ id, state }: { id: string; state: FormState }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [len, setLen] = useState(0);
  const [used, setUsed] = useState<string[]>([]);
  const add = (t: string) => {
    const el = ref.current;
    if (!el || used.includes(t)) return;
    el.value = (el.value.trim() ? el.value.trim().replace(/[.!]?$/, '. ') : '') + t + '.';
    setLen(el.value.length); setUsed(u => [...u, t]); el.focus();
  };
  return (
    <>
      <label htmlFor={id}>Conte como foi</label>
      <div className="rv-tags" aria-label="Sugestões">
        {TAGS.map(t => <button key={t} type="button" className={used.includes(t) ? 'on' : ''} onClick={() => add(t)} aria-pressed={used.includes(t)}>{used.includes(t) && <Check c="currentColor" s={12} />}{t}</button>)}
      </div>
      <div className="rv-ta">
        <textarea ref={ref} id={id} name="body" required minLength={10} maxLength={3000} placeholder="O que achou do caimento, do tecido, do tamanho…" onInput={e => setLen(e.currentTarget.value.length)} />
        <span className={'rv-count' + (len > 0 && len < 10 ? ' low' : '')} aria-hidden>{len < 10 ? `mín. 10 · ${len}` : `${len}/3000`}</span>
      </div>
      <Err s={state} k="body" />
    </>
  );
}

function ReviewForm({ productId }: { productId: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitReview, null);
  const guard = useRatingGuard();
  if (state?.ok) return <div className="rv-form"><Thanks message={state.message} /></div>;
  return (
    <form className="rv-form form" action={action} onSubmit={guard.submitWith(action)}>
      <div className="rv-form-h">
        <h3>Como foi sua experiência?</h3>
        <p>Sua opinião ajuda outras clientes a escolher.</p>
      </div>
      <Result state={state} />
      <input type="hidden" name="productId" value={productId} />
      <input className="hp" name="website" tabIndex={-1} autoComplete="off" aria-hidden />
      <StarInput invalid={guard.missing} onChange={guard.clear} />
      {guard.msg}
      <Err s={state} k="rating" />
      <div className="f2">
        <div><label htmlFor="rv-name">Nome</label><input id="rv-name" name="name" required maxLength={80} autoComplete="name" placeholder="Como quer aparecer" /><Err s={state} k="name" /></div>
        <div><label htmlFor="rv-email">E-mail</label><input id="rv-email" name="email" type="email" required maxLength={200} autoComplete="email" placeholder="Não será publicado" /><Err s={state} k="email" /></div>
      </div>
      <label htmlFor="rv-title">Título <small>(opcional)</small></label><input id="rv-title" name="title" maxLength={120} placeholder="Resuma em poucas palavras" />
      <BodyField id="rv-body" state={state} />
      <button className="btn-pill" disabled={pending} onClick={guard.onClick}>{pending ? <span className="spinner" aria-label="Enviando" /> : 'Enviar avaliação'}</button>
      <p className="rv-fine"><Lock />Seu e-mail fica protegido. A avaliação aparece após a moderação da loja.</p>
    </form>
  );
}

export function OrderReviewForm({ token, productId, defaultName }: { token: string; productId: number; defaultName: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitOrderReview, null);
  const guard = useRatingGuard();
  if (state?.ok) return <Thanks message={state.message} />;
  return (
    <form className="form rv-order-form" action={action} onSubmit={guard.submitWith(action)}>
      <Result state={state} />
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="productId" value={productId} />
      <StarInput invalid={guard.missing} onChange={guard.clear} />
      {guard.msg}
      <Err s={state} k="rating" />
      <label htmlFor={`n${productId}`}>Nome</label><input id={`n${productId}`} name="name" defaultValue={defaultName} required maxLength={80} />
      <label htmlFor={`t${productId}`}>Título <small>(opcional)</small></label><input id={`t${productId}`} name="title" maxLength={120} placeholder="Resuma em poucas palavras" />
      <BodyField id={`b${productId}`} state={state} />
      <button className="btn-pill" disabled={pending} onClick={guard.onClick}>{pending ? <span className="spinner" aria-label="Enviando" /> : 'Enviar avaliação'}</button>
    </form>
  );
}

const Lock = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></svg>;
