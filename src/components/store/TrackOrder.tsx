'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { brl } from '@/lib/money';
import { Check } from './icons';

/**
 * "Rastrear pedido". Talks to GET /api/checkout/track/?number=&email= or ?code= (owned by the checkout agent).
 * The response is normalized defensively so small shape differences don't break the page.
 */

export type TrackTexts = {
  title: string; subtitle: string; byCode: boolean; buttonLabel: string; help: string; showItems: boolean; contactLabel: string;
} & Record<`s${1 | 2 | 3 | 4 | 5 | 6}` | `h${1 | 2 | 3 | 4 | 5 | 6}`, string>;

type Mode = 'order' | 'code';
type Item = { title: string; variant: string | null; quantity: number; image: string | null; priceCents: number | null };
type Ev = { key: string; text: string; at: string | null };
type Track = {
  number: string | null; status: string; createdAt: string | null; paidAt: string | null; shippedAt: string | null; deliveredAt: string | null;
  cancelledAt: string | null; trackingCode: string | null; trackingUrl: string | null; carrier: string | null; carrierStatus: string | null; items: Item[]; totalCents: number | null; events: Ev[];
};
type State = { kind: 'idle' } | { kind: 'loading' } | { kind: 'error'; msg: string } | { kind: 'ok'; data: Track };

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function normalize(raw: unknown): Track | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = ((raw as Record<string, unknown>).order ?? raw) as Record<string, unknown>;
  const status = str(r.status);
  if (!status) return null;
  const ship = (r.shipping && typeof r.shipping === 'object' ? r.shipping : {}) as Record<string, unknown>;
  const items = (Array.isArray(r.items) ? r.items : []).map((x): Item => {
    const i = (x ?? {}) as Record<string, unknown>;
    return {
      title: str(i.title) ?? str(i.name) ?? 'Produto', variant: str(i.variantTitle) ?? str(i.variant),
      quantity: num(i.quantity) ?? num(i.qty) ?? 1, image: str(i.imageUrl) ?? str(i.image),
      priceCents: num(i.priceCents) ?? num(i.unitPriceCents),
    };
  });
  const events = (Array.isArray(r.events) ? r.events : Array.isArray(r.timeline) ? r.timeline : []).map((x): Ev => {
    const e = (x ?? {}) as Record<string, unknown>;
    const data = (e.data && typeof e.data === 'object' ? e.data : {}) as Record<string, unknown>;
    return { key: (str(e.status) ?? str(data.to) ?? str(e.type) ?? '').toLowerCase(), text: str(e.message) ?? str(e.label) ?? str(e.description) ?? '', at: str(e.at) ?? str(e.date) ?? str(e.createdAt) };
  });
  // the API sends steps [{ key, date }]; their dates win over loose fields
  const stepAt = (k: string) => {
    const st = (Array.isArray(r.steps) ? r.steps : []).find(x => (x as Record<string, unknown>)?.key === k) as Record<string, unknown> | undefined;
    return st ? str(st.date) : null;
  };
  for (const k of ['processing']) { const at = stepAt(k); if (at) events.push({ key: k, text: '', at }); }
  const cs = (r.carrier && typeof r.carrier === 'object' ? r.carrier : {}) as Record<string, unknown>;
  return {
    number: str(r.number), status: status.toLowerCase(), createdAt: stepAt('created') ?? str(r.createdAt), paidAt: stepAt('paid') ?? str(r.paidAt),
    shippedAt: stepAt('shipped') ?? str(r.shippedAt) ?? str(cs.postedAt), deliveredAt: stepAt('delivered') ?? str(r.deliveredAt) ?? str(cs.deliveredAt),
    cancelledAt: str(r.cancelledAt), trackingCode: str(r.trackingCode), trackingUrl: str(r.trackingUrl),
    carrier: str(r.carrier) ?? str(ship.carrier) ?? str(ship.name), carrierStatus: str(cs.statusLabel), items, totalCents: num(r.totalCents), events,
  };
}

const RANK: Record<string, number> = { pending: 0, paid: 1, processing: 2, shipped: 3, delivered: 5 };
const OUT_RE = /saiu para (a )?entrega|out for delivery/i;

type Step = { title: string; hint: string; at: string | null; done: boolean };
function buildSteps(t: Track, x: TrackTexts): Step[] {
  const rank = RANK[t.status] ?? 0;
  const evAt = (test: (e: Ev) => boolean) => t.events.find(test)?.at ?? null;
  const outEv = t.events.find(e => OUT_RE.test(e.text) || e.key === 'out_for_delivery');
  return [
    { title: x.s1 || 'Pedido recebido', hint: x.h1, at: t.createdAt, done: true },
    { title: x.s2 || 'Pagamento aprovado', hint: x.h2, at: t.paidAt ?? evAt(e => e.key === 'paid'), done: rank >= 1 || !!t.paidAt },
    { title: x.s3 || 'Em separação', hint: x.h3, at: evAt(e => e.key === 'processing'), done: rank >= 2 },
    { title: x.s4 || 'Enviado', hint: t.carrierStatus ?? (x.h4 ? x.h4 : t.carrier ? `Postado com ${t.carrier}.` : 'Pedido postado.'), at: t.shippedAt ?? evAt(e => e.key === 'shipped'), done: rank >= 3 || !!t.shippedAt },
    { title: x.s5 || 'Saiu para entrega', hint: x.h5, at: outEv?.at ?? null, done: rank >= 5 || !!outEv },
    { title: x.s6 || 'Entregue', hint: x.h6, at: t.deliveredAt ?? evAt(e => e.key === 'delivered'), done: rank >= 5 || !!t.deliveredAt },
  ];
}

const fmt = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).replace('.', '');
};

const CORREIOS_RE = /^[A-Z]{2}\d{9}[A-Z]{2}$/;
const carrierLink = (t: Track) => t.trackingUrl ?? (t.trackingCode && CORREIOS_RE.test(t.trackingCode) ? `https://rastreamento.correios.com.br/app/index.php?objetos=${t.trackingCode}` : null);

/** Shown in the theme editor, so the steps can be read while they are being written. */
const sample = (): Track => {
  const at = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  return { number: '1024', status: 'shipped', createdAt: at(4), paidAt: at(4), shippedAt: at(1), deliveredAt: null, cancelledAt: null, trackingCode: 'AA123456789BR', trackingUrl: null, carrier: 'Correios', carrierStatus: null, items: [], totalCents: null, events: [{ key: 'processing', text: '', at: at(3) }] };
};

export function TrackOrder({ initial, texts, preview = false }: { initial: { number: string; email: string; code: string }; texts: TrackTexts; preview?: boolean }) {
  const [mode, setMode] = useState<Mode>(texts.byCode && initial.code && !initial.number ? 'code' : 'order');
  const [number, setNumber] = useState(initial.number);
  const [email, setEmail] = useState(initial.email);
  const [code, setCode] = useState(initial.code);
  const [state, setState] = useState<State>({ kind: 'idle' });
  useEffect(() => { if (preview) setState(s => (s.kind === 'idle' ? { kind: 'ok', data: sample() } : s)); }, [preview]);
  const resultRef = useRef<HTMLDivElement>(null);
  const ctrl = useRef<AbortController | null>(null);

  async function lookup(q: URLSearchParams) {
    ctrl.current?.abort();
    const ac = (ctrl.current = new AbortController());
    setState({ kind: 'loading' });
    try {
      const res = await fetch(`/api/checkout/track/?${q}`, { signal: ac.signal, headers: { accept: 'application/json' }, cache: 'no-store' });
      const json: unknown = (res.headers.get('content-type') ?? '').includes('json') ? await res.json().catch(() => null) : null;
      const apiErr = json && typeof json === 'object' ? str((json as Record<string, unknown>).error) : null;
      if (res.status === 404 && json) return setState({ kind: 'error', msg: mode === 'code' ? 'Não encontramos nenhum pedido com esse código de rastreio.' : apiErr ?? 'Não encontramos um pedido com esse número e e-mail. Confira os dados e tente de novo.' });
      if (res.status === 429) return setState({ kind: 'error', msg: apiErr ?? 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.' });
      if (res.status === 400 && apiErr) return setState({ kind: 'error', msg: apiErr });
      const data = res.ok ? normalize(json) : null;
      if (!data) return setState({ kind: 'error', msg: 'O rastreio está indisponível no momento. Tente novamente em instantes ou fale com a gente.' });
      setState({ kind: 'ok', data });
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setState({ kind: 'error', msg: 'Sem conexão. Verifique sua internet e tente de novo.' });
    }
  }

  const [errs, setErrs] = useState<Record<string, string>>({});
  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const n: Record<string, string> = {};
    if (mode === 'order') {
      const nb = number.replace(/\D/g, '');
      if (!nb) n.number = 'Informe o número do pedido.';
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) n.email = 'Informe o e-mail usado na compra.';
      setErrs(n);
      if (!Object.keys(n).length) lookup(new URLSearchParams({ number: nb, email: email.trim().toLowerCase() }));
    } else {
      const c = code.replace(/\s/g, '').toUpperCase();
      if (c.length < 6) n.code = 'Informe o código de rastreio.';
      setErrs(n);
      if (!Object.keys(n).length) lookup(new URLSearchParams({ code: c }));
    }
  }

  // deep link from e-mails: /rastreio/?numero=1234&email=... (or ?codigo=...)
  const auto = useRef(false);
  useEffect(() => {
    if (auto.current) return;
    auto.current = true;
    if ((initial.number && initial.email) || (initial.code && texts.byCode)) submit();
  }, []);

  return (
    <div className="trk">
      <form className="box form trk-form" onSubmit={submit} noValidate>
        {texts.byCode && <div className="seg" role="tablist" aria-label="Como deseja rastrear">
          {(['order', 'code'] as const).map(m => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} className={mode === m ? 'on' : ''} onClick={() => { setMode(m); setErrs({}); }}>
              {mode === m && <motion.span layoutId="seg-pill" className="seg-pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
              <span>{m === 'order' ? 'Número do pedido' : 'Código de rastreio'}</span>
            </button>
          ))}
        </div>}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={mode} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
            {mode === 'order' ? (
              <>
                <label htmlFor="trk-n">Número do pedido</label>
                <input id="trk-n" inputMode="numeric" autoComplete="off" placeholder="Ex.: 1024" value={number} onChange={e => setNumber(e.target.value)} aria-invalid={!!errs.number} />
                {errs.number && <p className="err">{errs.number}</p>}
                <label htmlFor="trk-e">E-mail da compra</label>
                <input id="trk-e" type="email" autoComplete="email" placeholder="voce@email.com" value={email} onChange={e => setEmail(e.target.value)} aria-invalid={!!errs.email} />
                {errs.email && <p className="err">{errs.email}</p>}
              </>
            ) : (
              <>
                <label htmlFor="trk-c">Código de rastreio</label>
                <input id="trk-c" autoComplete="off" autoCapitalize="characters" placeholder="Ex.: AA123456789BR" value={code} onChange={e => setCode(e.target.value)} aria-invalid={!!errs.code} style={{ textTransform: 'uppercase' }} />
                {errs.code && <p className="err">{errs.code}</p>}
              </>
            )}
          </motion.div>
        </AnimatePresence>
        <button className="btn-pill" type="submit" disabled={state.kind === 'loading'}>
          {state.kind === 'loading' ? <span className="spinner" aria-label="Buscando" /> : texts.buttonLabel || 'Rastrear pedido'}
        </button>
        {texts.help && <p className="trk-help">{texts.help}</p>}
      </form>

      <div ref={resultRef} className="trk-out" aria-live="polite">
        <AnimatePresence mode="wait">
          {state.kind === 'error' && (
            <motion.div key="err" className="trk-msg" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <p>{state.msg}</p>
              <Link className="link-more" href="/contato/">{texts.contactLabel || 'Falar com o atendimento'}</Link>
            </motion.div>
          )}
          {state.kind === 'ok' && <Result key={'ok' + (state.data.number ?? state.data.trackingCode)} t={state.data} x={texts} />}
        </AnimatePresence>
      </div>
    </div>
  );
}

function Result({ t, x }: { t: Track; x: TrackTexts }) {
  const steps = buildSteps(t, x);
  const cancelled = t.status === 'cancelled' || t.status === 'refunded';
  const current = cancelled ? -1 : steps.findLastIndex(s => s.done);
  const link = carrierLink(t);
  return (
    <motion.section className="trk-res" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
      <header className="trk-head">
        <div>
          <span className="eyebrow">Pedido</span>
          <h2>{t.number ? `#${t.number}` : t.trackingCode}</h2>
        </div>
        <span className={'trk-badge' + (cancelled ? ' bad' : current === steps.length - 1 ? ' good' : '')}>
          {cancelled ? (t.status === 'refunded' ? 'Reembolsado' : 'Cancelado') : steps[current].title}
        </span>
      </header>

      {cancelled && <p className="trk-note">Este pedido foi {t.status === 'refunded' ? 'reembolsado' : 'cancelado'}{fmt(t.cancelledAt) ? ` em ${fmt(t.cancelledAt)}` : ''}. Dúvidas? Fale com a gente.</p>}
      {!cancelled && t.status === 'pending' && <p className="trk-note">Aguardando a confirmação do pagamento. O Pix costuma aprovar em poucos minutos.</p>}

      {t.trackingCode && (
        <div className="trk-code">
          <div>
            <span className="eyebrow">Código de rastreio{t.carrier ? ` · ${t.carrier}` : ''}</span>
            <code>{t.trackingCode}</code>
          </div>
          <CopyBtn text={t.trackingCode} />
          {link && <a className="trk-carrier" href={link} target="_blank" rel="noopener noreferrer">Acompanhar na transportadora <span aria-hidden>↗</span></a>}
        </div>
      )}

      <ol className={'tl' + (cancelled ? ' off' : '')}>
        {steps.map((s, i) => {
          const state = i < current ? 'done' : i === current ? 'now' : 'todo';
          return (
            <motion.li key={i} className={state} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 + i * 0.08, duration: 0.3 }}>
              <span className="tl-dot" aria-hidden>
                {state !== 'todo' && <motion.span className="tl-fill" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.15 + i * 0.08, type: 'spring', stiffness: 420, damping: 20 }}><Check s={12} /></motion.span>}
              </span>
              {i < steps.length - 1 && (
                <span className="tl-line" aria-hidden>
                  <motion.span initial={{ scaleY: 0 }} animate={{ scaleY: i < current ? 1 : 0 }} transition={{ delay: 0.2 + i * 0.08, duration: 0.35, ease: 'easeOut' }} />
                </span>
              )}
              <div className="tl-body">
                <b>{s.title}</b>
                {state !== 'todo' && <span>{s.hint}</span>}
                {state !== 'todo' && fmt(s.at) && <time dateTime={s.at!}>{fmt(s.at)}</time>}
              </div>
              <span className="sr-only">{state === 'todo' ? '(pendente)' : '(concluído)'}</span>
            </motion.li>
          );
        })}
      </ol>

      {x.showItems && t.items.length > 0 && (
        <div className="trk-items">
          <h3>Itens do pedido</h3>
          <ul>
            {t.items.map((it, i) => (
              <li key={i}>
                <ItemImg src={it.image} />
                <span className="ti-txt"><b>{it.title}</b>{it.variant && <small>{it.variant}</small>}<small>Qtd.: {it.quantity}</small></span>
                {it.priceCents != null && <span className="ti-price">{brl(it.priceCents * it.quantity)}</span>}
              </li>
            ))}
          </ul>
          {t.totalCents != null && <p className="ti-total"><span>Total</span><b>{brl(t.totalCents)}</b></p>}
        </div>
      )}
    </motion.section>
  );
}

function ItemImg({ src }: { src: string | null }) {
  const [bad, setBad] = useState(false);
  return <span className="ti-img">{src && !bad ? <Image src={src} alt="" width={64} height={85} sizes="64px" onError={() => setBad(true)} /> : null}</span>;
}

function CopyBtn({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(text); } catch {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    setOk(true); setTimeout(() => setOk(false), 1800);
  }
  return (
    <button type="button" className={'trk-copy' + (ok ? ' ok' : '')} onClick={copy} aria-label="Copiar código de rastreio">
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={ok ? 'y' : 'n'} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>
          {ok ? 'Copiado!' : 'Copiar'}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
