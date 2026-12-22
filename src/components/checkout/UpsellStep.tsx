'use client';
// Page between the payment and the thank-you page: one offer, "EU QUERO" or "NÃO QUERO" and nothing else.
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { CircleCheck, Clock, QrCode } from 'lucide-react';
import { brl } from '@/lib/money';
import type { UpsellOrder, UpsellView } from '@/lib/offers/types';
import { useTimeLeft } from '@/components/offers/SmallParts';
import { CopyButton, cx, PrimaryButton } from './ui';

const mmss = (l: NonNullable<ReturnType<typeof useTimeLeft>>) => `${String(l.d * 1440 + l.h * 60 + l.m).padStart(2, '0')}:${String(l.s).padStart(2, '0')}`;
const post = async (url: string, body: unknown) => {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return (await r.json().catch(() => ({ ok: false }))) as { ok: boolean; error?: string; gone?: boolean; order?: UpsellOrder };
};
const live = (x: UpsellOrder) => !x.paid && !!x.pixQrCode;

/** Should she see the offer page now? A Pix waiting for payment brings it back when she returns from the bank app. */
export const upsellOpen = (u: UpsellView | null): u is UpsellView => !!u && !u.closed && !u.orders.some(x => x.paid) && (u.items.length > 0 || u.orders.some(live));

type Props = { token: string; number: number; upsell: UpsellView; preview?: boolean; onClose: (paid: boolean) => void };

export function UpsellStep({ token, number, upsell, preview, onClose }: Props) {
  const [order, setOrder] = useState<UpsellOrder | null>(() => upsell.orders.find(live) ?? null);
  const [gone, setGone] = useState<string[]>([]);
  const [current, setCurrent] = useState(upsell.items[0]?.id ?? '');
  const left = useTimeLeft(upsell.endsAt ? new Date(upsell.endsAt).getTime() : NaN);
  const items = upsell.items.filter(i => !gone.includes(i.id));
  const item = items.find(i => i.id === current) ?? items[0];
  const over = !order && (!!left?.over || !item);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => { if (over && !preview) close.current(false); }, [over, preview]);
  useEffect(() => { if (!preview) window.scrollTo({ top: 0 }); }, [preview, order?.token]);
  const no = () => {
    if (preview) { setOrder(null); return; }
    post('/api/checkout/upsell/', { token, decline: true }).catch(() => {});
    onClose(false);
  };
  if (over && !preview) return null;
  return (
    <div className="@container">
      <motion.section key={order ? 'pix' : 'offer'} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto w-full max-w-md @3xl:max-w-4xl" aria-label={order ? 'Pague com Pix' : upsell.title}>
        {!order && <p className="mb-3 flex items-center justify-center gap-1.5 text-[13px] font-semibold text-emerald-700"><CircleCheck className="size-4" aria-hidden />Pedido {number ? `#${number} ` : ''}pago e confirmado</p>}
        {order ? (
          <PixPanel order={order} preview={preview} options={left?.over ? [] : upsell.items.find(i => i.id === order.itemId)?.product.variants ?? []} onPaid={() => onClose(true)} onLeave={no}
            onSwap={async variantId => {
              const r = await post('/api/checkout/upsell/', { token, itemId: order.itemId, variantId }).catch(() => ({ ok: false, error: 'Sem conexão. Tente de novo.', order: undefined }));
              if (r.ok && r.order) { setOrder(r.order); return null; }
              return r.error ?? 'Não deu para trocar. Tente de novo.';
            }} />
        ) : item ? (
          <Offer key={item.id} item={item} token={token} upsell={upsell} preview={preview} clock={left ? mmss(left) : '--:--'} onOrder={x => { if (x.paid) onClose(true); else setOrder(x); }} onGone={() => setGone(s => [...s, item.id])} onNo={no}
            others={items.length > 1 ? cls => (
              <div className={cls} role="radiogroup" aria-label="Escolha a peça">
                {items.map(i => (
                  <button key={i.id} type="button" role="radio" aria-checked={i.id === item.id} aria-label={i.product.title} onClick={() => setCurrent(i.id)}
                    className={cx('relative h-14 w-[42px] shrink-0 overflow-hidden rounded-lg border-2 transition', i.id === item.id ? 'border-primary-dark' : 'border-transparent opacity-60')}>
                    {i.product.imageUrl ? <Image src={i.product.imageUrl} alt="" fill sizes="42px" className="object-cover" /> : null}
                  </button>
                ))}
              </div>
            ) : null} />
        ) : null}
      </motion.section>
    </div>
  );
}

type Variants = UpsellView['items'][number]['product']['variants'];
const SIZES = ['pp', 'p', 'm', 'g', 'gg', 'xg', 'xgg', 'g1', 'g2', 'g3', 'g4'];
const rank = (x: string) => { const i = SIZES.indexOf(x.toLowerCase()); return i >= 0 ? i : /^\d+$/.test(x) ? 100 + Number(x) : 1000; };
const split = (label: string) => label.split(' / ');
/** One row per option ("36 / Jeans Claro" = size and color). */
function axesOf(variants: Variants): string[][] {
  const rows = variants.map(v => split(v.label));
  return Array.from({ length: Math.max(...rows.map(r => r.length)) }, (_, a) => [...new Set(rows.map(r => r[a] ?? ''))].sort((x, y) => rank(x) - rank(y)));
}
const matches = (v: Variants[number], sel: (string | null)[]) => { const p = split(v.label); return sel.every((x, a) => x == null || (p[a] ?? '') === x); };

function Options({ variants, sel, onSel, disabled }: { variants: Variants; sel: (string | null)[]; onSel: (s: (string | null)[]) => void; disabled?: boolean }) {
  return (
    <div className="space-y-2.5">
      {axesOf(variants).map((values, a) => values.length < 2 ? null : (
        <div key={a} className="flex flex-wrap justify-center gap-2 @3xl:justify-start" role="radiogroup" aria-label={rank(values[0]) < 1000 ? 'Tamanho' : 'Cor'}>
          {values.map(x => {
            const on = sel[a] === x;
            const next = sel.map((y, b) => (b === a ? x : y));
            const stock = variants.some(v => matches(v, next));
            return (
              <button key={x} type="button" role="radio" aria-checked={on} disabled={disabled}
                // a pair that sold out: keep what she just tapped and let her choose the other option again
                onClick={() => onSel(stock ? next : axesOf(variants).map((vals, b) => (b === a ? x : vals.length === 1 ? vals[0] : null)))}
                className={cx('min-h-11 min-w-12 rounded-xl border-2 px-3 text-[13px] font-semibold transition-colors', on ? 'border-primary-dark bg-primary-dark text-white' : 'border-black/15 bg-white text-ink', !stock && 'opacity-40')}>{x}</button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function Offer({ item, token, upsell, clock, others, preview, onOrder, onGone, onNo }: {
  item: UpsellView['items'][number]; token: string; upsell: UpsellView; clock: string; others: ((cls: string) => React.ReactNode) | null; preview?: boolean; onOrder: (x: UpsellOrder) => void; onGone: () => void; onNo: () => void;
}) {
  const { product: p } = item;
  const [sel, setSel] = useState<(string | null)[]>(() => {
    const same = axesOf(p.variants).map(vals => (vals.length === 1 ? vals[0] : vals.find(x => item.prefer.includes(x.toLowerCase())) ?? null));
    return p.variants.some(v => matches(v, same)) ? same : axesOf(p.variants).map(vals => (vals.length === 1 ? vals[0] : null));
  });
  const options = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const v = sel.every(x => x != null) ? p.variants.find(x => matches(x, sel)) : undefined;
  const base = v ?? p.variants.find(x => matches(x, sel)) ?? p.variants[0];
  const missing = sel.map((x, a) => (x == null ? (rank(axesOf(p.variants)[a][0]) < 1000 ? 'o tamanho' : 'a cor') : null)).filter(Boolean).join(' e ');
  const price = Math.min(item.priceCents, base.priceCents);
  const regular = Math.max(base.priceCents, base.compareAtCents ?? 0);
  const image = base.imageUrl ?? p.imageUrl;
  async function want() {
    if (!v) { setError(`Escolha ${missing || 'uma opção'} primeiro.`); options.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    setError(null);
    if (preview) {
      onOrder({ itemId: item.id, token: '', number: 0, title: p.title, variantId: v.id, variantTitle: v.label, imageUrl: image, totalCents: price, paid: false, pixQrCode: 'EXEMPLO-DE-PIX-COPIA-E-COLA', pixQrCodeBase64: null, pixExpiresAt: null, simulated: false });
      return;
    }
    setBusy(true);
    try {
      const r = await post('/api/checkout/upsell/', { token, itemId: item.id, variantId: v.id });
      if (r.ok && r.order) { onOrder(r.order); return; }
      if (r.gone) { onGone(); return; }
      setError(r.error ?? 'Não deu para gerar o Pix agora. Toque de novo.');
    } catch { setError('Sem conexão. Tente de novo.'); } finally { setBusy(false); }
  }
  return (
    <div className="@3xl:grid @3xl:grid-cols-2 @3xl:items-center @3xl:gap-10">
      <div className="text-center @3xl:order-2 @3xl:text-left">
        <h1 className="text-2xl font-bold leading-tight @3xl:text-3xl">{upsell.title}</h1>
        {upsell.text ? <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted @3xl:mx-0">{upsell.text}</p> : null}
        <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-primary-dark" role="timer"><Clock className="size-4" aria-hidden />Acaba em <span className="tabular-nums">{clock}</span></p>
        <div className="mt-3 flex h-[34svh] max-h-80 min-h-48 justify-center gap-2 @3xl:hidden">
          <div className="relative aspect-[4/5] h-full overflow-hidden rounded-2xl bg-bg">{image ? <Image src={image} alt={p.title} fill sizes="(max-width: 640px) 80vw, 400px" className="object-cover object-top" priority={!preview} /> : null}</div>
          {others?.('flex flex-col gap-2 overflow-y-auto')}
        </div>
        {others?.('mt-4 hidden flex-wrap gap-2.5 @3xl:flex')}
        <h2 className="mt-3 text-[15px] @3xl:mt-4 font-semibold leading-tight">{p.title}</h2>
        <p className="mt-1 flex items-baseline justify-center gap-2 @3xl:justify-start">{regular > price ? <s className="text-sm text-muted">{brl(regular)}</s> : null}<b className="text-3xl font-extrabold text-primary-dark">{brl(price)}</b></p>
        {p.variants.length > 1 ? <div ref={options} className="mt-3 flex justify-center @3xl:mt-4 @3xl:justify-start"><Options variants={p.variants} sel={sel} onSel={x => { setSel(x); setError(null); }} disabled={busy} /></div> : null}
        {/* always on the screen, even on a small phone */}
        <div className={cx('mt-2 py-3 @3xl:mt-3', !preview && 'sticky bottom-0 z-10 bg-bg @3xl:static')}>
        {error ? <p role="alert" className="mb-2 rounded-xl bg-red-50 p-2.5 text-center text-sm font-medium text-red-700">{error}</p> : null}
        <PrimaryButton type="button" onClick={want} loading={busy} className="text-base">{busy ? 'Gerando seu Pix' : `${upsell.buttonLabel} · ${brl(price)}`}</PrimaryButton>
        <button type="button" onClick={onNo} disabled={busy} className="mt-2.5 h-12 w-full rounded-full border border-black/20 bg-white text-sm font-semibold text-ink disabled:opacity-50">{upsell.declineLabel}</button>
        </div>
      </div>
      <div className="relative hidden aspect-[4/5] overflow-hidden rounded-2xl bg-bg @3xl:block">{image ? <Image src={image} alt="" fill sizes="430px" className="object-cover object-top" /> : null}</div>
    </div>
  );
}

function PixPanel({ order: x, options, preview, onPaid, onLeave, onSwap }: {
  order: UpsellOrder; options: Variants; preview?: boolean; onPaid: () => void; onLeave: () => void; onSwap: (variantId: number) => Promise<string | null>;
}) {
  const [swapping, setSwapping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<(string | null)[]>(() => split(x.variantTitle ?? ''));
  const left = useTimeLeft(x.pixExpiresAt ? new Date(x.pixExpiresAt).getTime() : NaN);
  const expired = !!left?.over;
  const chosen = options.find(v => matches(v, sel) && sel.every(y => y != null));
  async function swap() {
    if (!chosen) return;
    if (chosen.id === x.variantId || preview) { setSwapping(false); return; }
    setBusy(true); setError(null);
    const e = await onSwap(chosen.id);
    setBusy(false); setError(e);
    if (!e) setSwapping(false);
  }
  const paid = useRef(onPaid);
  useEffect(() => { paid.current = onPaid; }, [onPaid]);
  useEffect(() => {
    if (preview || !x.token) return;
    const started = Date.now();
    const check = async () => {
      if (document.hidden || Date.now() - started > 60 * 60_000) return;
      try {
        const r = await fetch(`/api/checkout/order-status/?token=${encodeURIComponent(x.token)}`, { cache: 'no-store' });
        if (r.ok && ((await r.json()) as { paid: boolean }).paid) paid.current();
      } catch { /* offline: try again */ }
    };
    const t = setInterval(check, 4000);
    document.addEventListener('visibilitychange', check); // back from the bank app
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check); };
  }, [x.token, preview]);
  async function act(url: string, body: unknown, done: () => void) {
    setBusy(true); setError(null);
    try { const r = await post(url, body); if (r.ok) done(); else setError(r.error ?? 'Não deu certo. Tente de novo.'); } catch { setError('Sem conexão. Tente de novo.'); } finally { setBusy(false); }
  }
  return (
    <div className="mx-auto max-w-md text-center">
      <h1 className="flex items-center justify-center gap-2 text-2xl font-bold"><QrCode className="size-6 text-primary-dark" aria-hidden />Seu Pix está pronto</h1>
      <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white p-3 text-left">
        <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-bg">{x.imageUrl ? <Image src={x.imageUrl} alt="" fill sizes="48px" className="object-cover" /> : null}</div>
        <div className="min-w-0 flex-1"><p className="text-sm font-semibold leading-tight">{x.title}</p>
          <p className="mt-0.5 text-xs text-muted">{x.variantTitle}{options.length > 1 && !expired && !swapping ? <> · <button type="button" onClick={() => setSwapping(true)} className="py-1 font-semibold text-ink underline">Trocar</button></> : null}</p></div>
        <p className="text-lg font-bold text-primary-dark">{brl(x.totalCents)}</p>
      </div>
      {swapping ? (
        <div className="mt-4"><div className="flex justify-center"><Options variants={options} sel={sel} onSel={setSel} disabled={busy} /></div>
          <PrimaryButton type="button" disabled={!chosen} loading={busy} onClick={swap} className="mt-4">{chosen ? 'Trocar e gerar novo Pix' : 'Escolha tamanho e cor'}</PrimaryButton></div>
      ) : expired ? (
        <div className="mt-4"><p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">O código Pix expirou.</p>
          <PrimaryButton type="button" loading={busy} onClick={() => act('/api/checkout/pay/', { token: x.token, payment: { method: 'pix' } }, () => location.reload())}>Gerar novo Pix</PrimaryButton></div>
      ) : x.pixQrCode ? (
        <>
          <CopyButton value={x.pixQrCode} label="Copiar código Pix" className="mt-4 h-14 w-full" />
          <p className="mt-2 text-[13px] text-muted">No app do seu banco, escolha <b>Pix Copia e Cola</b>.</p>
          {x.pixQrCodeBase64 ? <img src={`data:image/png;base64,${x.pixQrCodeBase64}`} alt="QR Code Pix" width={190} height={190} className="mx-auto mt-4 size-[190px] rounded-xl border border-black/10 bg-white p-2" /> : null}
          {left ? <p className="mt-3 text-[13px]">Pague em até <b className="tabular-nums">{mmss(left)}</b></p> : null}
        </>
      ) : null}
      {x.simulated && !expired && !swapping ? (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><p className="mb-2"><b>Modo de teste:</b> este pagamento é simulado.</p>
          <PrimaryButton type="button" loading={busy} onClick={() => act('/api/checkout/simulate/', { token: x.token }, onPaid)} className="bg-amber-600 shadow-none">Simular pagamento</PrimaryButton></div>
      ) : null}
      {error ? <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{error}</p> : null}
      <button type="button" onClick={onLeave} className="mt-4 min-h-11 text-sm font-semibold text-muted underline">{preview ? 'Voltar para a oferta' : 'Ir para o meu pedido'}</button>
    </div>
  );
}

/** One line on the thank-you page: what she bought with 1 click, or the Pix still waiting. */
export function UpsellLine({ order: x, onPay }: { order: UpsellOrder; onPay: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-card bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,.04)]">
      <div className="relative h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-bg">{x.imageUrl ? <Image src={x.imageUrl} alt="" fill sizes="44px" className="object-cover" /> : null}</div>
      <div className="min-w-0 flex-1 text-sm"><p className="font-semibold leading-tight">{x.title}</p>
        <p className={cx('mt-0.5 text-[13px]', x.paid ? 'text-emerald-700' : 'text-muted')}>{x.paid ? `Pago. Vai junto com este pedido (#${x.number}).` : `Pix de ${brl(x.totalCents)} esperando pagamento`}</p></div>
      {x.paid ? <CircleCheck className="size-5 shrink-0 text-emerald-600" aria-hidden /> : <button type="button" onClick={onPay} className="h-10 shrink-0 rounded-full bg-primary-dark px-4 text-[13px] font-bold text-white">Pagar</button>}
    </div>
  );
}
