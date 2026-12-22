'use client';
// Card capture. The card goes from the browser straight to the gateway's SDK; our server only receives a token.
// - Mercado Pago: MercadoPago.js v2 CardForm with secure iframes.
// - Appmax: Appmax JS (AppmaxScripts) reads a form with fixed input names and returns a token in onTokenize.
// - Simulated (dev only): a plain fake form; only "sim_<last4>" is sent (number ending 0000 -> rejected).
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { CreditCard, LoaderCircle, Lock } from 'lucide-react';
import { onlyDigits } from '@/lib/checkout/validation';
import type { CardTokenization } from '@/lib/payments/types';
import { cx, Field } from './ui';

export type CardToken = { token: string; paymentMethodId: string; issuerId?: string; deviceId?: string; gateway: CardTokenization['kind']; holderName?: string };
export type CardHandle = { tokenize: () => Promise<CardToken> };

type MpCardForm = {
  createCardToken: () => Promise<{ token: string }>;
  getCardFormData: () => { token?: string; paymentMethodId?: string; issuerId?: string };
  unmount: () => void;
};
type MpInstance = { cardForm: (opts: unknown) => MpCardForm };
declare global {
  interface Window {
    MercadoPago?: new (key: string, opts?: { locale?: string }) => MpInstance; MP_DEVICE_SESSION_ID?: string;
    AppmaxScripts?: { init: (opts: { externalId: string; onIp?: (ip: unknown) => void; onTokenize?: (r: { token?: string } | string) => void; onError?: (e: unknown) => void }) => void };
  }
}

const scripts = new Map<string, Promise<void>>();
function loadScript(src: string, name: string): Promise<void> {
  let p = scripts.get(src);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { scripts.delete(src); s.remove(); reject(new Error(`Não foi possível carregar o pagamento seguro (${name}). Verifique sua conexão.`)); };
      document.head.appendChild(s);
    });
    scripts.set(src, p);
  }
  return p;
}
const loadSdk = () => (window.MercadoPago ? Promise.resolve() : loadScript('https://sdk.mercadopago.com/js/v2', 'Mercado Pago'));

const box = 'h-12 w-full rounded-xl border border-black/15 bg-white px-3.5 transition focus-within:border-primary-dark focus-within:ring-4 focus-within:ring-primary/30';
const label = 'mb-1 block text-[13px] font-semibold text-ink/80';

function MercadoPagoCard({ publicKey, amountCents, cpf, email, ref }: { publicKey: string; amountCents: number; cpf: string; email: string; ref: Ref<CardHandle> }) {
  const formRef = useRef<MpCardForm | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const amountRef = useRef(amountCents);
  amountRef.current = amountCents;

  useEffect(() => {
    let cancelled = false;
    loadSdk().then(() => {
      if (cancelled || !window.MercadoPago) return;
      const mp = new window.MercadoPago(publicKey, { locale: 'pt-BR' });
      formRef.current = mp.cardForm({
        amount: (amountRef.current / 100).toFixed(2),
        iframe: true,
        form: {
          id: 'mp-card-form',
          cardNumber: { id: 'mp-cardNumber', placeholder: '0000 0000 0000 0000' },
          expirationDate: { id: 'mp-expirationDate', placeholder: 'MM/AA' },
          securityCode: { id: 'mp-securityCode', placeholder: 'CVV' },
          cardholderName: { id: 'mp-cardholderName', placeholder: 'Como está no cartão' },
          issuer: { id: 'mp-issuer' },
          installments: { id: 'mp-installments' },
          identificationType: { id: 'mp-identificationType' },
          identificationNumber: { id: 'mp-identificationNumber' },
          cardholderEmail: { id: 'mp-cardholderEmail' },
        },
        callbacks: {
          onFormMounted: (err: unknown) => { if (cancelled) return; if (err) { setState('error'); setError('Não foi possível carregar o formulário do cartão.'); } else setState('ready'); },
          onSubmit: (e: Event) => e.preventDefault(),
        },
      });
    }).catch(e => { if (!cancelled) { setState('error'); setError(e instanceof Error ? e.message : 'Erro ao carregar o Mercado Pago'); } });
    return () => { cancelled = true; try { formRef.current?.unmount(); } catch { /* already gone */ } formRef.current = null; };
  }, [publicKey]);

  useImperativeHandle(ref, () => ({
    async tokenize() {
      const f = formRef.current;
      if (!f || state !== 'ready') throw new Error('O formulário do cartão ainda está carregando.');
      try {
        const { token } = await f.createCardToken();
        const d = f.getCardFormData();
        if (!token || !d.paymentMethodId) throw new Error('x');
        return { token, paymentMethodId: d.paymentMethodId, issuerId: d.issuerId ? String(d.issuerId) : undefined, deviceId: window.MP_DEVICE_SESSION_ID, gateway: 'mercadopago' as const };
      } catch {
        throw new Error('Confira os dados do cartão: número, validade, CVV e nome.');
      }
    },
  }), [state]);

  return (
    <form id="mp-card-form" onSubmit={e => e.preventDefault()} className="relative grid grid-cols-2 gap-3">
      {state === 'loading' ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-white/80 text-sm text-muted"><LoaderCircle className="mr-2 size-4 animate-spin" />Carregando pagamento seguro…</div>
      ) : null}
      <div className="col-span-2"><span className={label}>Número do cartão</span><div id="mp-cardNumber" className={box} /></div>
      <div><span className={label}>Validade</span><div id="mp-expirationDate" className={box} /></div>
      <div><span className={label}>CVV</span><div id="mp-securityCode" className={box} /></div>
      <div className="col-span-2">
        <label htmlFor="mp-cardholderName" className={label}>Nome impresso no cartão</label>
        <input id="mp-cardholderName" autoComplete="cc-name" className={cx(box, 'text-[15px] outline-none')} />
      </div>
      {/* filled by MP / by us, not shown: issuer, MP installments (we use our own "sem juros" select), CPF and e-mail from step 1 */}
      {!cpf ? (
        <div className="col-span-2">
          <label htmlFor="mp-identificationNumber" className={label}>CPF do titular do cartão</label>
          <input id="mp-identificationNumber" inputMode="numeric" autoComplete="off" placeholder="Somente números" className={cx(box, 'text-[15px] outline-none')} />
        </div>
      ) : null}
      <div className="hidden" aria-hidden>
        <select id="mp-issuer" /><select id="mp-installments" /><select id="mp-identificationType" />
        {cpf ? <input id="mp-identificationNumber" defaultValue={onlyDigits(cpf)} readOnly /> : null}<input id="mp-cardholderEmail" defaultValue={email} readOnly />
      </div>
      {error ? <p className="col-span-2 text-sm font-medium text-red-600">{error}</p> : null}
    </form>
  );
}

const brandOf = (n: string) => (/^4/.test(n) ? 'visa' : /^(5[1-5]|2[2-7])/.test(n) ? 'master' : /^3[47]/.test(n) ? 'amex' : /^(606282|3841)/.test(n) ? 'hipercard' : 'elo');

function SimulatedCard({ ref }: { ref: Ref<CardHandle> }) {
  const [num, setNum] = useState('');
  const [name, setName] = useState('');
  const [exp, setExp] = useState('');
  const [cvv, setCvv] = useState('');
  const [err, setErr] = useState<string | null>(null);
  useImperativeHandle(ref, () => ({
    async tokenize() {
      const n = onlyDigits(num);
      if (n.length < 13 || name.trim().length < 3 || !/^\d{2}\/\d{2}$/.test(exp) || cvv.length < 3) { setErr('Preencha todos os dados do cartão'); throw new Error('Confira os dados do cartão.'); }
      setErr(null);
      return { token: `sim_${n.slice(-4)}`, paymentMethodId: brandOf(n), gateway: 'simulated' as const, holderName: name.trim() };
    },
  }), [num, name, exp, cvv]);
  return (
    <div className="grid grid-cols-2 gap-3">
      <p className="col-span-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
        <strong>Modo de teste:</strong> nenhum valor é cobrado. Cartão terminando em <code>0000</code> é recusado; qualquer outro é aprovado.
      </p>
      <Field className="col-span-2" label="Número do cartão" inputMode="numeric" autoComplete="off" placeholder="4111 1111 1111 1111"
        value={num} onChange={e => setNum(onlyDigits(e.target.value).slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 '))}
        right={<CreditCard className="size-5 text-black/30" />} error={err} />
      <Field label="Validade" inputMode="numeric" placeholder="MM/AA" value={exp} onChange={e => setExp(onlyDigits(e.target.value).slice(0, 4).replace(/^(\d{2})(\d)/, '$1/$2'))} />
      <Field label="CVV" inputMode="numeric" placeholder="123" value={cvv} onChange={e => setCvv(onlyDigits(e.target.value).slice(0, 4))} />
      <Field className="col-span-2" label="Nome impresso no cartão" value={name} onChange={e => setName(e.target.value)} />
    </div>
  );
}

/**
 * Appmax JS reads, once at init, a form[data-appmax-checkout] whose inputs are named card-number, card-holder-name,
 * exp-month, exp-year and cvv; submitting that form makes it call onTokenize({ token }). A hidden form[data-appmax-customer]
 * lets it collect the buyer IP. The inputs stay uncontrolled so the DOM nodes Appmax bound to never change.
 */
function AppmaxCard({ script, externalId, ref }: { script: string; externalId: string; ref: Ref<CardHandle> }) {
  const formRef = useRef<HTMLFormElement>(null);
  const pending = useRef<{ resolve: (t: string) => void; reject: (e: Error) => void } | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadScript(script, 'Appmax').then(() => {
      if (cancelled) return;
      if (!window.AppmaxScripts) throw new Error('Appmax indisponível');
      window.AppmaxScripts.init({
        externalId,
        onTokenize: r => {
          const token = typeof r === 'string' ? r : r?.token;
          if (token) pending.current?.resolve(token); else pending.current?.reject(new Error('Confira os dados do cartão.'));
          pending.current = null;
        },
        onError: () => { pending.current?.reject(new Error('Confira os dados do cartão: número, validade, CVV e nome.')); pending.current = null; },
      });
      setState('ready');
    }).catch(e => { if (!cancelled) { setState('error'); setError(e instanceof Error ? e.message : 'Erro ao carregar a Appmax'); } });
    return () => { cancelled = true; };
  }, [script, externalId]);

  useImperativeHandle(ref, () => ({
    async tokenize() {
      const f = formRef.current;
      if (!f || state !== 'ready') throw new Error('O formulário do cartão ainda está carregando.');
      const val = (n: string) => (f.elements.namedItem(n) as HTMLInputElement | null)?.value.trim() ?? '';
      const num = onlyDigits(val('card-number'));
      if (num.length < 13 || val('card-holder-name').length < 3 || !/^\d{2}$/.test(val('exp-month')) || !/^\d{2,4}$/.test(val('exp-year')) || val('cvv').length < 3) {
        throw new Error('Confira os dados do cartão: número, validade, CVV e nome.');
      }
      const token = await new Promise<string>((resolve, reject) => {
        pending.current = { resolve, reject };
        setTimeout(() => { if (pending.current) { pending.current = null; reject(new Error('A Appmax demorou para responder. Tente de novo.')); } }, 20_000);
        f.requestSubmit();
      });
      return { token, paymentMethodId: brandOf(num), gateway: 'appmax' as const, holderName: val('card-holder-name') };
    },
  }), [state]);

  const input = cx(box, 'text-[15px] outline-none');
  return (
    <>
      <form data-appmax-customer="" className="hidden" aria-hidden onSubmit={e => e.preventDefault()} />
      <form ref={formRef} data-appmax-checkout="" onSubmit={e => e.preventDefault()} className="relative grid grid-cols-3 gap-3">
        {state === 'loading' ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-white/80 text-sm text-muted"><LoaderCircle className="mr-2 size-4 animate-spin" />Carregando pagamento seguro…</div>
        ) : null}
        <div className="col-span-3"><label className={label} htmlFor="ax-number">Número do cartão</label>
          <input id="ax-number" name="card-number" inputMode="numeric" autoComplete="cc-number" placeholder="0000 0000 0000 0000" maxLength={23} className={input} /></div>
        <div><label className={label} htmlFor="ax-month">Mês</label>
          <input id="ax-month" name="exp-month" inputMode="numeric" autoComplete="cc-exp-month" placeholder="MM" maxLength={2} className={input} /></div>
        <div><label className={label} htmlFor="ax-year">Ano</label>
          <input id="ax-year" name="exp-year" inputMode="numeric" autoComplete="cc-exp-year" placeholder="AA" maxLength={4} className={input} /></div>
        <div><label className={label} htmlFor="ax-cvv">CVV</label>
          <input id="ax-cvv" name="cvv" inputMode="numeric" autoComplete="cc-csc" placeholder="123" maxLength={4} className={input} /></div>
        <div className="col-span-3"><label className={label} htmlFor="ax-name">Nome impresso no cartão</label>
          <input id="ax-name" name="card-holder-name" autoComplete="cc-name" className={input} /></div>
        {error ? <p className="col-span-3 text-sm font-medium text-red-600">{error}</p> : null}
      </form>
    </>
  );
}

const SECURED_BY: Record<CardTokenization['kind'], string> = { mercadopago: 'pelo Mercado Pago', appmax: 'pela Appmax', simulated: 'no modo de teste' };

export default function CardPayment(props: { tokenization: CardTokenization; amountCents: number; cpf: string; email: string; ref: Ref<CardHandle> }) {
  const t = props.tokenization;
  return (
    <div>
      {t.kind === 'mercadopago'
        ? <MercadoPagoCard publicKey={t.publicKey} amountCents={props.amountCents} cpf={props.cpf} email={props.email} ref={props.ref} />
        : t.kind === 'appmax' ? <AppmaxCard script={t.script} externalId={t.externalId} ref={props.ref} />
          : <SimulatedCard ref={props.ref} />}
      <p className="mt-3 flex items-center gap-1.5 text-xs text-muted"><Lock className="size-3.5" aria-hidden />Os dados do cartão são criptografados {SECURED_BY[t.kind]} e não ficam na loja.</p>
    </div>
  );
}
