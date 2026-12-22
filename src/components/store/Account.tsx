'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { askCode, enterCode, leaveAccount, saveMe } from '@/app/(store)/conta/actions';
import { favorites, useFavorites } from '@/lib/favorites';
import { brl } from '@/lib/money';
import { HeartIc } from './Favorites';
import { useStore } from './StoreProvider';
import { openChat } from './ChatWidget';

const Spin = () => <span className="spinner" aria-label="Carregando" />;

export function AccountLogin() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [code, setCode] = useState('');
  const [test, setTest] = useState('');
  const [error, setError] = useState('');
  const [busy, start] = useTransition();
  const ask = () => { setError(''); start(async () => { const r = await askCode(email); if (r.ok) { setStep('code'); setCode(''); setTest(r.testCode ?? ''); } else setError(r.error); }); };
  const enter = (c: string) => { setError(''); start(async () => { const r = await enterCode(email, c); if (r.ok) { await favorites.login(); router.refresh(); } else { setError(r.error); setCode(''); } }); };
  return (
    <div className="acc narrow">
      <AnimatePresence mode="wait" initial={false}>
        {step === 'email' ? (
          <motion.form key="e" className="box form" onSubmit={e => { e.preventDefault(); ask(); }} exit={{ opacity: 0, x: -20 }}>
            <label htmlFor="a-e">Seu e-mail</label><input id="a-e" type="email" required maxLength={200} autoComplete="email" placeholder="O mesmo que você usou na compra" value={email} onChange={e => setEmail(e.target.value)} />
            {error && <div className="alert-err" role="alert">{error}</div>}
            <button className="btn-pill" disabled={busy}>{busy ? <Spin /> : 'Receber código'}</button>
          </motion.form>
        ) : (
          <motion.form key="c" className="box form" onSubmit={e => { e.preventDefault(); enter(code); }} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
            <label htmlFor="a-c">Código de 6 números</label>
            <input id="a-c" className="acc-otp" inputMode="numeric" autoComplete="one-time-code" autoFocus required maxLength={6} value={code} onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 6); setCode(v); if (v.length === 6 && !busy) enter(v); }} />
            <p className="acc-p">Enviamos para <b>{email}</b>. Se não chegar em 1 minuto, olhe o spam.</p>
            {test && <p className="acc-p acc-rules">Modo de teste, sem e-mail ligado. O código é <b>{test}</b>.</p>}
            {error && <div className="alert-err" role="alert">{error}</div>}
            <button className="btn-pill" disabled={busy || code.length !== 6}>{busy ? <Spin /> : 'Entrar'}</button>
            <button type="button" className="link-more" disabled={busy} onClick={ask}>Mandar outro código</button>
            <button type="button" className="link-more" onClick={() => { setStep('email'); setError(''); }}>Trocar o e-mail</button>
          </motion.form>
        )}
      </AnimatePresence>
      <p className="acc-p" style={{ textAlign: 'center' }}>Só quer ver onde está a compra? <Link href="/rastreio/" style={{ fontWeight: 700, textDecoration: 'underline' }}>Rastrear pedido</Link></p>
    </div>
  );
}

export type AccountOrder = { number: number; token: string; status: string; totalCents: number; createdAt: string; trackingUrl: string | null; images: string[]; count: number; title: string };
const STATUS: Record<string, string> = { pending: 'Esperando pagamento', paid: 'Pagamento aprovado', processing: 'Em separação', shipped: 'A caminho', delivered: 'Entregue', cancelled: 'Cancelado', refunded: 'Estornado' };

export function AccountHome({ orders, me }: { orders: AccountOrder[]; me: { email: string; name: string; phone: string; marketing: boolean } }) {
  const router = useRouter();
  const { chat } = useStore();
  const favs = useFavorites().length;
  const [f, setF] = useState(me);
  const [saved, setSaved] = useState(me);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const dirty = JSON.stringify(f) !== JSON.stringify(saved);
  return (
    <div className="acc">
      <nav className="acc-links" aria-label="Atalhos">
        <Link href="/favoritos/"><HeartIc s={20} />Favoritos{favs > 0 && <b>{favs}</b>}</Link>
        <Link href="/trocar/">Trocar ou devolver</Link>
        {chat ? <button type="button" onClick={openChat}>Falar com a gente</button> : <Link href="/contato/">Falar com a gente</Link>}
      </nav>
      <h2 className="acc-t">Meus pedidos</h2>
      {orders.length === 0 && <div className="box"><p className="acc-p">Nenhum pedido com o e-mail <b>{me.email}</b>. Se você comprou com outro, saia e entre com ele.</p><Link className="btn-pill" href="/produtos/" style={{ marginTop: 14 }}>Ver as peças</Link></div>}
      {orders.map((o, i) => (
        <motion.article className="box acc-order" key={o.number} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 5) * 0.05 }}>
          <div className="acc-row"><b>Pedido #{o.number}</b><span className={'acc-st ' + o.status}>{STATUS[o.status] ?? o.status}</span></div>
          <div className="acc-imgs">{o.images.map((u, k) => <span key={k}><Image src={u} alt="" fill sizes="56px" /></span>)}
            <p><b>{o.title}</b>{o.count > 1 && <small>e mais {o.count - 1} {o.count === 2 ? 'peça' : 'peças'}</small>}<small>{new Date(o.createdAt).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })} · {brl(o.totalCents)}</small></p></div>
          <div className="acc-acts">
            <Link className="btn-pill" href={`/pedido/${o.token}/`}>{o.status === 'pending' ? 'Pagar agora' : 'Ver pedido'}</Link>
            {(o.status === 'shipped' || o.status === 'delivered') && <Link className="btn-pill ghost-pill" href={`/trocar/${o.token}/`}>Trocar</Link>}
          </div>
        </motion.article>
      ))}
      <h2 className="acc-t">Meus dados</h2>
      <form className="box form" onSubmit={e => { e.preventDefault(); setMsg(null); start(async () => { const r = await saveMe({ name: f.name, phone: f.phone, marketing: f.marketing }); if (r.ok) { setSaved(f); setMsg({ ok: true, text: 'Dados salvos.' }); router.refresh(); } else setMsg({ ok: false, text: r.error }); }); }}>
        <label htmlFor="m-n">Nome</label><input id="m-n" autoComplete="name" maxLength={120} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
        <label htmlFor="m-p">WhatsApp</label><input id="m-p" type="tel" autoComplete="tel-national" maxLength={30} value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} />
        <label htmlFor="m-e">E-mail</label><input id="m-e" value={me.email} readOnly disabled />
        <label className="acc-check"><input type="checkbox" checked={f.marketing} onChange={e => setF({ ...f, marketing: e.target.checked })} />Quero receber novidades e ofertas</label>
        {msg && <div className={msg.ok ? 'alert-ok' : 'alert-err'} role="status">{msg.text}</div>}
        <button className="btn-pill" disabled={busy || !dirty}>{busy ? <Spin /> : 'Salvar'}</button>
      </form>
      <button type="button" className="link-more" disabled={busy} onClick={() => start(async () => { await leaveAccount(); favorites.logout(); router.refresh(); })}>Sair da conta</button>
    </div>
  );
}
