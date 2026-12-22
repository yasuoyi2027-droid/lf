'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cancelExchange, findExchangeOrder, requestExchange } from '@/app/(store)/trocar/actions';
import { KIND_LABEL, KIND_TEXT, STATUS_LABEL, type ExchangeKind } from '@/lib/exchanges/types';
import type { exchangePage } from '@/lib/exchanges';

type Data = NonNullable<Awaited<ReturnType<typeof exchangePage>>>;
const Spin = () => <span className="spinner" aria-label="Enviando" />;

export function ExchangeFinder({ email, logged }: { email: string; logged: boolean }) {
  const router = useRouter();
  const [f, setF] = useState({ number: '', email });
  const [error, setError] = useState('');
  const [busy, start] = useTransition();
  return (
    <div className="acc narrow">
      <form className="box form" onSubmit={e => { e.preventDefault(); setError(''); start(async () => { const r = await findExchangeOrder(f.number, f.email); if (r.ok) router.push(`/trocar/${r.token}/`); else setError(r.error); }); }}>
        <label htmlFor="x-n">Número do pedido</label><input id="x-n" inputMode="numeric" required maxLength={12} placeholder="Ex.: 1024" value={f.number} onChange={e => setF({ ...f, number: e.target.value })} />
        <label htmlFor="x-e">E-mail da compra</label><input id="x-e" type="email" autoComplete="email" required maxLength={200} value={f.email} onChange={e => setF({ ...f, email: e.target.value })} />
        {error && <div className="alert-err" role="alert">{error}</div>}
        <button className="btn-pill" disabled={busy}>{busy ? <Spin /> : 'Continuar'}</button>
        {!logged && <Link className="link-more" href="/conta/">Não sei o número: ver meus pedidos</Link>}
      </form>
    </div>
  );
}

type Pick = { qty: number; want: number | null };
export function ExchangeForm({ data: d }: { data: Data }) {
  const router = useRouter();
  const [kind, setKind] = useState<ExchangeKind | null>(null);
  const [picks, setPicks] = useState<Record<number, Pick>>({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, start] = useTransition();
  const open = d.items.filter(i => i.left > 0);
  const can = d.rights.kinds.length > 0 && open.length > 0;
  const chosen = Object.entries(picks).map(([id, p]) => ({ orderItemId: Number(id), quantity: p.qty, wantVariantId: kind === 'exchange' ? p.want : null }));
  const ready = chosen.length > 0 && (kind !== 'exchange' || chosen.every(c => c.wantVariantId)) && (kind !== 'defect' || message.trim().length >= 10);
  const toggle = (id: number) => setPicks(p => { const n = { ...p }; if (n[id]) delete n[id]; else n[id] = { qty: 1, want: null }; return n; });
  const send = () => {
    if (!kind || !ready) return;
    setError('');
    start(async () => {
      const r = await requestExchange(d.order.token, { kind, items: chosen, message });
      if (!r.ok) { setError(r.error); return; }
      setSent(true); setKind(null); setPicks({}); setMessage('');
      router.refresh();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  };
  return (
    <div className="acc narrow">
      <AnimatePresence>{sent && (
        <motion.div className="box acc-ok" role="status" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
          <b>Recebemos o seu pedido!</b><p>Vamos responder em breve. Não mande a peça ainda: primeiro a gente te passa o código dos Correios.</p>
        </motion.div>)}</AnimatePresence>

      {d.requests.map(r => (
        <div className="box" key={r.id}>
          <div className="acc-row"><b>{KIND_LABEL[r.kind]}</b><span className={'acc-st ' + r.status}>{STATUS_LABEL[r.status]}</span></div>
          <ul className="acc-lines">{r.items.map(i => <li key={i}>{i}</li>)}</ul>
          {r.postingCode && (r.status === 'approved' || r.status === 'received') && <div className="acc-code"><span>Código de postagem dos Correios</span><b>{r.postingCode}</b></div>}
          {r.reply && <p className="acc-reply"><b>Resposta da loja</b>{r.reply}</p>}
          {r.status === 'requested' && <button type="button" className="link-more" disabled={busy} onClick={() => start(async () => { const x = await cancelExchange(d.order.token, r.id); if (!x.ok) setError(x.error); setSent(false); router.refresh(); })}>Desistir deste pedido</button>}
        </div>
      ))}

      {!can ? (d.requests.length === 0 || d.rights.reason) && <div className="box"><p className="acc-p">{d.rights.reason ?? 'Todas as peças deste pedido já têm um pedido de troca.'}</p></div> : (
        <div className="box">
          <h2 className="acc-h">O que aconteceu?</h2>
          <div className="acc-kinds" role="radiogroup" aria-label="O que aconteceu">
            {d.rights.kinds.map(k => <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => { setKind(k); setSent(false); setError(''); }}>{KIND_TEXT[k]}</button>)}
          </div>
          <AnimatePresence initial={false}>{kind && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
              <h2 className="acc-h">Qual peça?</h2>
              {open.map(i => {
                const p = picks[i.id];
                return (
                  <div key={i.id} className={'acc-item' + (p ? ' on' : '')}>
                    <label>
                      <input type="checkbox" checked={!!p} onChange={() => toggle(i.id)} />
                      <span className="im">{i.imageUrl && <Image src={i.imageUrl} alt="" fill sizes="56px" />}</span>
                      <span className="t"><b>{i.title}</b>{i.variantTitle && <small>{i.variantTitle}</small>}</span>
                    </label>
                    {p && (i.left > 1 || kind === 'exchange') && (
                      <div className="more">
                        {i.left > 1 && <label>Quantas?<select value={p.qty} onChange={e => setPicks({ ...picks, [i.id]: { ...p, qty: Number(e.target.value) } })}>{Array.from({ length: i.left }, (_, n) => <option key={n} value={n + 1}>{n + 1}</option>)}</select></label>}
                        {kind === 'exchange' && (i.swaps.length
                          ? <label>Quero no lugar<select value={p.want ?? ''} onChange={e => setPicks({ ...picks, [i.id]: { ...p, want: Number(e.target.value) || null } })}><option value="">Escolha</option>{i.swaps.map(v => <option key={v.variantId} value={v.variantId}>{v.label}</option>)}</select></label>
                          : <p className="acc-p">Não temos outro tamanho ou cor desta peça agora. Se preferir, escolha devolver.</p>)}
                      </div>
                    )}
                  </div>
                );
              })}
              <label className="acc-h" htmlFor="x-m" style={{ display: 'block' }}>{kind === 'defect' ? 'Qual é o defeito?' : 'Quer contar o motivo? (opcional)'}</label>
              <textarea id="x-m" className="acc-ta" maxLength={1500} rows={3} value={message} onChange={e => setMessage(e.target.value)} />
              {d.rules && <p className="acc-p acc-rules">{d.rules}</p>}
              {error && <div className="alert-err" role="alert">{error}</div>}
              <button type="button" className="btn-pill" disabled={busy || !ready} onClick={send}>{busy ? <Spin /> : 'Enviar pedido'}</button>
            </motion.div>)}</AnimatePresence>
        </div>
      )}
      <Link className="link-more" href={`/pedido/${d.order.token}/`}>Ver o pedido #{d.order.number}</Link>
    </div>
  );
}
