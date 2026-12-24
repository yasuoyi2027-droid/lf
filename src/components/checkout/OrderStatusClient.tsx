'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Barcode, CircleAlert, CircleCheck, Clock, CreditCard, MapPin, MessageCircle, Package, PartyPopper, QrCode, Truck } from 'lucide-react';
import { brl } from '@/lib/money';
import type { Address, OrderDiscount, ShippingChoice } from '@/lib/db/schema';
import type { PaymentMethod } from '@/lib/checkout/validation';
import type { CardHandle } from './CardPayment';
import PaymentSelector, { type PaymentConfig } from './PaymentSelector';
import type { ThankYouOffer } from '@/lib/offers';
import type { UpsellView } from '@/lib/offers/types';
import { ThankYouCard } from './ThankYouCard';
import { UpsellLine, upsellOpen, UpsellStep } from './UpsellStep';
import { Card, CopyButton, cx, PrimaryButton } from './ui';
import { PixelLoader } from '@/components/store/PixelLoader';
import { readConsent, type PixelUser } from '@/components/store/pixel';
import { sendPurchase } from './PurchaseBeacon';
import type { Platform, TrackData } from '@/lib/tracking/types';

/** Personalizar loja → Página de obrigado */
export type ThanksTexts = { paidTitle: string; paidText: string; approvedText: string; pendingTitle: string; pendingText: string; showHelp: boolean; helpLabel: string; continueLabel: string };

export type OrderView = {
  token: string; number: number; status: string; paymentStatus: string; paymentMethod: PaymentMethod; paymentProvider: string; paid: boolean; createdAt: string;
  name: string; email: string; cpfMasked: string | null; address: Address; shipping: ShippingChoice | null;
  subtotalCents: number; discountCents: number; shippingCents: number; totalCents: number; couponCode: string | null; discounts: OrderDiscount[]; offer: ThankYouOffer | null; upsell: UpsellView | null;
  texts: ThanksTexts;
  payment: {
    pixQrCode: string | null; pixQrCodeBase64: string | null; pixExpiresAt: string | null;
    boletoUrl: string | null; boletoBarcode: string | null; boletoExpiresAt: string | null;
    installments: number | null; cardBrand: string | null; cardLast4: string | null; message: string;
  };
  trackingCode: string | null; trackingUrl: string | null;
  items: { id: number; title: string; variantTitle: string | null; imageUrl: string | null; priceCents: number; quantity: number; bump: boolean }[];
  simulated: boolean;
  retry: PaymentConfig & { pixTotalCents: number; totalCents: number; maxInstallments: number };
  whatsapp: string; canExchange: boolean;
  /** the Pix ran out, but the order can still be paid with a new one */
  canRevive: boolean;
};

const STEP_LABELS = ['Recebido', 'Pago', 'Enviado', 'Entregue'];
const stepIndex = (status: string, paid: boolean) =>
  status === 'delivered' ? 3 : status === 'shipped' ? 2 : paid || status === 'paid' || status === 'processing' ? 1 : 0;

/** Current time, ticking every second while `active`. null on the server and in the first client render, so the
 *  countdown never differs between the HTML and hydration (a mismatch makes React throw away the server HTML). */
function useNow(active: boolean) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [active]);
  return now;
}

const TZ = 'America/Sao_Paulo'; // same text on the server (UTC on Vercel) and in the browser

function StatusSteps({ current }: { current: number }) {
  return (
    <ol className="relative flex items-start justify-between" aria-label="Andamento do pedido">
      <div className="absolute left-[12.5%] right-[12.5%] top-4 h-1 rounded bg-black/10" aria-hidden>
        <motion.div className="h-full rounded bg-primary-dark" initial={{ width: 0 }} animate={{ width: `${(current / 3) * 100}%` }} transition={{ duration: 0.8, ease: 'easeOut' }} />
      </div>
      {STEP_LABELS.map((l, i) => {
        const on = i <= current;
        return (
          <li key={l} className="relative z-10 flex w-1/4 flex-col items-center gap-2" aria-current={i === current ? 'step' : undefined}>
            <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.1 + i * 0.12 }}
              className={cx('flex size-9 items-center justify-center rounded-full border-4 border-white text-xs font-bold shadow-sm transition-colors', on ? 'bg-primary-dark text-white' : 'bg-[#eae3e5] text-black/40')}>
              {on ? <CircleCheck className="size-4" /> : i + 1}
            </motion.span>
            <span className={cx('text-[11px] font-bold uppercase tracking-wider sm:text-xs', on ? 'text-primary-dark' : 'text-black/35')}>{l}</span>
          </li>
        );
      })}
    </ol>
  );
}

export default function OrderStatusClient({ order, bottom, preview = false }: { order: OrderView; bottom?: React.ReactNode; preview?: boolean }) {
  const router = useRouter();
  // offer page between the payment and this one: 'auto' = when there is one, 'done' = she already decided
  const [offer, setOffer] = useState<'auto' | 'done' | 'reopen'>('auto');
  const [waited, setWaited] = useState(false);
  const firstName = order.name.split(' ')[0];
  const [live, setLive] = useState({ status: order.status, paymentStatus: order.paymentStatus, paid: order.paid, message: order.payment.message });
  const [celebrate, setCelebrate] = useState(false);
  const [retryOpen, setRetryOpen] = useState(false);
  const [retryMethod, setRetryMethod] = useState<PaymentMethod | null>(order.paymentMethod);
  const [retryInst, setRetryInst] = useState(1);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const cardRef = useRef<CardHandle>(null);
  const startedAt = useRef(0);
  const liveRef = useRef(live);
  useEffect(() => { liveRef.current = live; }, [live]);

  useEffect(() => { setLive({ status: order.status, paymentStatus: order.paymentStatus, paid: order.paid, message: order.payment.message }); }, [order]);

  // Purchase for the ad pixels (browser side), same event_id as the server copy (order_<number>_purchase). Asked twice:
  // with the Pix on the screen and when it is paid. The server says which platforms count it at each moment; what was
  // already sent for this order is remembered here, so nobody counts it twice.
  const askedFor = useRef('');
  const phase = live.paid ? 'paid' : live.status === 'pending' && order.paymentMethod === 'pix' && order.payment.pixQrCode ? 'pix' : '';
  useEffect(() => {
    if (preview || !phase || askedFor.current === phase) return;
    askedFor.current = phase;
    const key = `lf_purchase_${order.number}`;
    let sent: string[] = [];
    try { const v = localStorage.getItem(key); sent = v === '1' ? ['meta', 'tiktok', 'google'] : v ? v.split(',') : []; } catch { /* ignore */ }
    if (sent.length >= 3) return;
    if (readConsent() !== 'accepted') return;
    fetch(`/api/track/purchase/?token=${encodeURIComponent(order.token)}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then((j: { ok: boolean; eventId: string; platforms: Platform[]; data: TrackData; user: PixelUser } | null) => {
        if (!j?.ok) return;
        const only = j.platforms.filter(p => !sent.includes(p));
        if (!only.length) return;
        return sendPurchase(phase, { data: j.data, eventId: j.eventId, user: j.user, only }).then(() => {
          try { localStorage.setItem(key, [...sent, ...only].join(',')); } catch { /* ignore */ }
        });
      })
      .catch(() => {});
  }, [phase, order.number, order.token, preview]);

  const fill = (t: string) => t.replaceAll('{nome}', firstName).replaceAll('{email}', order.email);

  const pending = live.status === 'pending' && !live.paid;
  const pixExp = order.payment.pixExpiresAt ? new Date(order.payment.pixExpiresAt).getTime() : null;
  const now = useNow(pending && order.paymentMethod === 'pix' && !!pixExp);
  const pixLeft = pixExp && now != null ? Math.max(0, pixExp - now) : null;
  const pixExpired = pixLeft === 0;

  // poll while waiting for the payment
  useEffect(() => {
    if (!pending) return;
    if (!startedAt.current) startedAt.current = Date.now();
    const t = setInterval(async () => {
      if (document.hidden || Date.now() - startedAt.current > 60 * 60_000) return;
      try {
        const r = await fetch(`/api/checkout/order-status/?token=${encodeURIComponent(order.token)}`, { cache: 'no-store' });
        if (!r.ok) return;
        const j = await r.json() as { status: string; paymentStatus: string; paid: boolean; message: string };
        const l = liveRef.current;
        if (j.paid && !l.paid) { setCelebrate(true); router.refresh(); }
        else if (j.status !== l.status || j.paymentStatus !== l.paymentStatus) router.refresh();
        setLive({ status: j.status, paymentStatus: j.paymentStatus, paid: j.paid, message: j.message });
      } catch { /* offline: try again */ }
    }, 5000);
    return () => clearInterval(t);
  }, [pending, order.token, router]);

  const justPaid = live.paid && !order.paid;
  useEffect(() => {
    if (!justPaid) return;
    const t = setTimeout(() => setWaited(true), 6000); // the refresh did not come: show this page anyway
    return () => clearTimeout(t);
  }, [justPaid]);

  async function simulatePaid() {
    setBusy(true); setActionError(null);
    let r: Response;
    try { r = await fetch('/api/checkout/simulate/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: order.token }) }); }
    catch { setBusy(false); setActionError('Sem conexão. Tente de novo.'); return; }
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setActionError(j.error ?? 'Não foi possível simular o pagamento.'); return; }
    setLive(l => ({ ...l, status: 'paid', paid: true, paymentStatus: 'approved' }));
    setCelebrate(true);
    router.refresh();
  }

  async function retry(method: PaymentMethod | null = retryMethod) {
    if (!method) return;
    setBusy(true); setActionError(null);
    try {
      let payment: Record<string, unknown> = { method };
      if (method === 'credit_card') {
        if (!cardRef.current) throw new Error('O formulário do cartão ainda está carregando.');
        const t = await cardRef.current.tokenize();
        payment = { method, token: t.token, installments: retryInst, paymentMethodId: t.paymentMethodId, issuerId: t.issuerId, deviceId: t.deviceId, gateway: t.gateway, holderName: t.holderName };
      }
      const r = await fetch('/api/checkout/pay/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: order.token, payment }) });
      const j = await r.json().catch(() => ({ ok: false, error: 'Erro de conexão' }));
      if (!j.ok) throw new Error(j.error ?? 'Não foi possível processar o pagamento.');
      if (j.payment?.status === 'approved') setCelebrate(true);
      if (j.payment?.status === 'rejected') setActionError(j.payment.message);
      else setRetryOpen(false);
      router.refresh();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Erro');
    } finally { setBusy(false); }
  }

  // named discounts; whatever is left of the total discount is the Pix one (older orders have no names)
  const named = order.discounts.filter(d => d.cents > 0);
  const rest = order.discountCents - named.reduce((n, d) => n + d.cents, 0);
  const discountRows = [...named, ...(rest > 0 ? [{ label: named.length || !order.couponCode ? (order.paymentMethod === 'pix' ? 'Desconto Pix' : 'Desconto') : `Descontos (${order.couponCode})`, cents: rest }] : [])];
  const cancelled = live.status === 'cancelled' || live.status === 'refunded';
  const current = stepIndex(live.status, live.paid);
  const wa = order.whatsapp ? `https://wa.me/${order.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(`Olá! Preciso de ajuda com o pedido #${order.number}.`)}` : null;
  const rejected = pending && (live.paymentStatus === 'rejected' || live.paymentStatus === 'cancelled');
  const noPayment = pending && order.paymentMethod !== 'credit_card' && !order.payment.pixQrCode && !order.payment.boletoUrl;
  // a Pix still valid is the only thing on the screen: nothing next to it to take the customer away from paying
  const livePix = order.paymentMethod === 'pix' && !!order.payment.pixQrCode && !rejected && !pixExpired;
  const canRetry = pending && !livePix && live.paymentStatus !== 'in_process' && order.retry.methods.length > 0;
  const revive = order.canRevive && cancelled && live.paymentStatus === 'expired';
  // a new Pix needs no choice: one tap makes it
  const onlyPix = order.paymentMethod === 'pix' && order.retry.methods.length === 1 && order.retry.methods[0] === 'pix';
  const mmss = pixLeft != null ? `${String(Math.floor(pixLeft / 60000)).padStart(2, '0')}:${String(Math.floor((pixLeft % 60000) / 1000)).padStart(2, '0')}` : '';

  // just paid: the server is preparing the next page, so the thank-you page does not flash before the offer
  if (live.paid && !order.paid && !cancelled && !waited) return (
    <div className="grid min-h-[60vh] place-items-center px-6 text-center"><PixelLoader pageView />
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}><CircleCheck className="mx-auto size-14 text-emerald-600" /><p className="mt-3 text-xl font-bold">Pagamento aprovado!</p></motion.div></div>
  );
  if (!preview && live.paid && !cancelled && order.upsell && offer !== 'done' && (offer === 'reopen' || upsellOpen(order.upsell))) return (
    <div className="px-4 py-5 md:py-10"><PixelLoader pageView />
      <UpsellStep token={order.token} number={order.number} upsell={order.upsell} onClose={() => { setOffer('done'); router.refresh(); window.scrollTo({ top: 0 }); }} /></div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-3 py-6 md:py-10">
      {preview ? null : <PixelLoader pageView />}
      {/* headline */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="px-2 text-center">
        <p className="text-xs font-bold uppercase tracking-[2px] text-primary-dark">Pedido #{order.number}</p>
        <h1 className="mt-1 text-2xl font-bold md:text-3xl">
          {revive ? 'Seu Pix venceu' : cancelled ? 'Pedido cancelado' : live.status === 'delivered' ? 'Pedido entregue 💚' : live.status === 'shipped' ? 'Seu pedido está a caminho!' : live.paid ? fill(order.texts.paidTitle) : fill(order.texts.pendingTitle)}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {revive ? 'Ainda quer suas peças? Gere um novo Pix com um toque.' : cancelled ? 'Se tiver alguma dúvida, fale com a gente.' : live.paid ? fill(order.texts.paidText) : fill(order.texts.pendingText)}
        </p>
      </motion.div>

      <AnimatePresence>
        {celebrate ? (
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            className="flex items-center gap-4 rounded-card bg-emerald-600 p-5 text-white shadow-lg">
            <motion.span initial={{ rotate: -30, scale: 0 }} animate={{ rotate: 0, scale: 1 }} transition={{ delay: 0.15, type: 'spring' }}><PartyPopper className="size-10" /></motion.span>
            <div><p className="text-lg font-bold">Pagamento aprovado!</p><p className="text-sm text-white/90">{fill(order.texts.approvedText)}</p></div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <Card>
        {revive ? (
          <div className="text-center">
            <p className="text-sm text-muted">{order.items.reduce((n, i) => n + i.quantity, 0) === 1 ? 'Sua peça continua' : 'Suas peças continuam'} aqui, pelo mesmo valor</p>
            <p className="mt-1 text-3xl font-bold text-primary-dark">{brl(order.retry.pixTotalCents)}</p>
            <PrimaryButton type="button" onClick={() => retry('pix')} loading={busy} className="mt-4"><QrCode className="size-5" />Gerar novo Pix</PrimaryButton>
            <p className="mt-3 text-xs text-muted">Não precisa preencher nada de novo. Vale enquanto houver estoque.</p>
            {actionError ? <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{actionError}</p> : null}
          </div>
        ) : cancelled ? (
          <div className="flex items-start gap-3 text-red-700"><CircleAlert className="mt-0.5 size-5 shrink-0" />
            <div><p className="font-semibold">{live.status === 'refunded' ? 'Este pedido foi estornado.' : 'Este pedido foi cancelado.'}</p>
              <p className="text-sm text-red-700/80">{live.status === 'refunded' ? 'O valor volta para você conforme o meio de pagamento.'
                : live.paymentStatus === 'expired' ? 'O prazo para pagar terminou e o pedido foi cancelado automaticamente. Se ainda quiser as peças, é só fazer um novo pedido.'
                  : 'Se ainda quiser as peças, é só fazer um novo pedido.'}</p></div></div>
        ) : <StatusSteps current={current} />}
      </Card>

      {live.paid && !cancelled ? order.upsell?.orders.filter(x => x.paid || x.pixQrCode).map(x => <UpsellLine key={x.token} order={x} onPay={() => setOffer('reopen')} />) : null}

      {/* payment */}
      {pending ? (
        <Card>
          {order.paymentMethod === 'pix' && order.payment.pixQrCode && !rejected ? (
            <div className="text-center">
              <h2 className="flex items-center justify-center gap-2 text-lg font-bold"><QrCode className="size-5 text-primary-dark" />Pague com Pix</h2>
              {pixExpired ? (
                <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">O código Pix expirou. Gere um novo para concluir a compra.</p>
              ) : (
                <>
                  <p className="mt-1 flex items-center justify-center gap-1.5 text-sm text-muted"><Clock className="size-4" />Expira em <strong className="tabular-nums text-ink">{mmss || '--:--'}</strong></p>
                  <p className="mt-2 text-2xl font-bold text-primary-dark">{brl(order.totalCents)}</p>
                  {order.payment.pixQrCodeBase64 ? (
                    <motion.img initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} src={`data:image/png;base64,${order.payment.pixQrCodeBase64}`} alt="QR Code Pix"
                      width={220} height={220} className="mx-auto my-4 size-[220px] rounded-xl border border-black/10 bg-white p-2" />
                  ) : null}
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Pix Copia e Cola</p>
                  <div className="mx-auto max-w-md break-all rounded-xl border border-dashed border-primary bg-bg/60 p-3 text-left font-mono text-[11px] leading-relaxed">{order.payment.pixQrCode}</div>
                  <CopyButton value={order.payment.pixQrCode} label="Copiar código Pix" className="mx-auto mt-3 h-12 w-full max-w-md" />
                  <ol className="mx-auto mt-5 max-w-md space-y-1 text-left text-sm text-muted">
                    <li>1. Abra o app do seu banco e escolha <strong>Pix</strong>.</li>
                    <li>2. Escaneie o QR Code ou use <strong>Pix Copia e Cola</strong>.</li>
                    <li>3. Pronto! Esta página atualiza sozinha quando o pagamento cair.</li>
                  </ol>
                  <p className="mt-4 flex items-center justify-center gap-2 text-xs text-muted"><span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-primary-dark opacity-60" /><span className="relative inline-flex size-2 rounded-full bg-primary-dark" /></span>Aguardando pagamento…</p>
                </>
              )}
            </div>
          ) : order.paymentMethod === 'boleto' && order.payment.boletoUrl && !rejected ? (
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold"><Barcode className="size-5 text-primary-dark" />Boleto</h2>
              <p className="mt-1 text-sm text-muted">Vence em {order.payment.boletoExpiresAt ? new Date(order.payment.boletoExpiresAt).toLocaleDateString('pt-BR', { timeZone: TZ }) : '3 dias'}. A confirmação pode levar até 3 dias úteis após o pagamento.</p>
              {order.payment.boletoBarcode ? <div className="mt-4 break-all rounded-xl border border-dashed border-primary bg-bg/60 p-3 font-mono text-xs">{order.payment.boletoBarcode}</div> : null}
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {order.payment.boletoBarcode ? <CopyButton value={order.payment.boletoBarcode.replace(/\D/g, '')} label="Copiar código" className="h-12" /> : null}
                <a href={order.payment.boletoUrl} target="_blank" rel="noreferrer" className="flex h-12 items-center justify-center rounded-full border-2 border-primary-dark text-sm font-bold uppercase tracking-wider text-primary-dark">Abrir boleto</a>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3">
              {live.paymentStatus === 'in_process' ? <Clock className="mt-0.5 size-5 shrink-0 text-amber-600" /> : <CircleAlert className="mt-0.5 size-5 shrink-0 text-red-600" />}
              <div>
                <p className="font-semibold">{live.paymentStatus === 'in_process' ? 'Pagamento em análise' : noPayment ? 'Não conseguimos gerar o pagamento' : 'Pagamento não aprovado'}</p>
                <p className="text-sm text-muted">{noPayment ? 'Tente novamente abaixo. Seu pedido e o estoque continuam reservados.' : live.message}</p>
              </div>
            </div>
          )}

          {order.simulated && (order.paymentMethod !== 'credit_card') && !rejected ? (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-center text-sm text-amber-900">
              <p className="mb-2"><strong>Modo de teste:</strong> este pagamento é simulado.</p>
              <PrimaryButton type="button" onClick={simulatePaid} loading={busy} className="bg-amber-600 shadow-none">Simular pagamento aprovado</PrimaryButton>
            </div>
          ) : null}

          {canRetry ? (
            <div className="mt-5 border-t border-black/5 pt-4">
              {!retryOpen ? (
                <button type="button" disabled={busy} onClick={() => { if (onlyPix) { retry('pix'); return; } setRetryOpen(true); setActionError(null); }} className={cx(rejected || noPayment || pixExpired ? 'flex h-12 w-full items-center justify-center rounded-full bg-primary-dark text-sm font-bold uppercase tracking-wider text-white' : 'mx-auto block text-sm font-semibold text-primary-dark underline underline-offset-4')}>
                  {busy ? 'Gerando seu Pix…' : rejected || noPayment ? 'Tentar novamente' : pixExpired ? 'Gerar novo Pix' : 'Pagar de outra forma'}
                </button>
              ) : (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="space-y-4">
                  <h3 className="font-bold">Escolha como pagar</h3>
                  <PaymentSelector config={order.retry} method={retryMethod} onMethod={setRetryMethod} totalPixCents={order.retry.pixTotalCents} totalCents={order.retry.totalCents}
                    maxInstallments={order.retry.maxInstallments} installments={retryInst} onInstallments={setRetryInst} cpf="" email={order.email} cardRef={cardRef} />
                  <PrimaryButton type="button" onClick={() => retry()} loading={busy}>
                    Pagar {brl(retryMethod === 'pix' ? order.retry.pixTotalCents : order.retry.totalCents)}
                  </PrimaryButton>
                </motion.div>
              )}
            </div>
          ) : null}
          {actionError ? <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{actionError}</p> : null}
        </Card>
      ) : null}

      {live.paid && !cancelled && order.offer ? <ThankYouCard offer={order.offer} preview={preview} /> : null}

      {/* tracking */}
      {(live.status === 'shipped' || live.status === 'delivered') && order.trackingCode ? (
        <Card className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
          <Truck className="size-6 text-primary-dark" />
          <div className="flex-1"><p className="text-xs font-bold uppercase tracking-wider text-muted">Código de rastreio</p><p className="font-mono text-lg font-bold">{order.trackingCode}</p></div>
          {order.trackingUrl ? <a href={order.trackingUrl} target="_blank" rel="noreferrer" className="flex h-11 items-center rounded-full bg-primary-dark px-6 text-xs font-bold uppercase tracking-wider text-white">Rastrear</a> : null}
        </Card>
      ) : null}

      {/* items + totals */}
      <Card>
        <h2 className="mb-2 flex items-center gap-2 font-bold"><Package className="size-5 text-primary-dark" />Itens do pedido</h2>
        <ul className="divide-y divide-black/5">
          {order.items.map(it => (
            <li key={it.id} className="flex gap-3 py-3">
              <div className="relative h-[70px] w-14 shrink-0 overflow-hidden rounded-lg bg-bg">{it.imageUrl ? <Image src={it.imageUrl} alt="" fill sizes="56px" className="object-cover" /> : null}</div>
              <div className="flex-1 text-sm"><p className="font-semibold">{it.title}</p>{it.variantTitle ? <p className="text-xs text-muted">{it.variantTitle}</p> : null}<p className="text-xs text-muted">Qtd: {it.quantity}{it.bump ? ' · oferta especial' : ''}</p></div>
              <p className="text-sm font-semibold">{brl(it.priceCents * it.quantity)}</p>
            </li>
          ))}
        </ul>
        <div className="mt-3 space-y-1.5 border-t border-black/10 pt-3 text-sm">
          <div className="flex justify-between"><span className="text-muted">Subtotal</span><span>{brl(order.subtotalCents)}</span></div>
          {discountRows.map(d => <div key={d.label} className="flex justify-between gap-3"><span className="min-w-0 text-muted">{d.label}</span><span className="shrink-0 text-emerald-700">−{brl(d.cents)}</span></div>)}
          <div className="flex justify-between"><span className="text-muted">Frete{order.shipping ? ` (${order.shipping.name})` : ''}</span><span>{order.shippingCents ? brl(order.shippingCents) : 'Grátis'}</span></div>
          <div className="flex justify-between pt-1 text-base font-bold"><span>Total</span><span className="text-primary-dark">{brl(order.totalCents)}</span></div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <h2 className="mb-2 flex items-center gap-2 font-bold"><MapPin className="size-5 text-primary-dark" />Entrega</h2>
          <p className="text-sm leading-relaxed text-ink/80">
            {order.address.name || order.name}<br />{order.address.street}, {order.address.number}{order.address.complement ? ` – ${order.address.complement}` : ''}<br />
            {order.address.district} – {order.address.city}/{order.address.state}<br />CEP {order.address.cep.replace(/^(\d{5})(\d{3})$/, '$1-$2')}
          </p>
          {order.shipping ? <p className="mt-2 text-xs text-muted">{order.shipping.carrier} {order.shipping.name}{order.shipping.days ? ` · até ${order.shipping.days} dias úteis após o pagamento` : ''}</p> : null}
        </Card>
        <Card>
          <h2 className="mb-2 flex items-center gap-2 font-bold"><CreditCard className="size-5 text-primary-dark" />Pagamento</h2>
          <p className="text-sm text-ink/80">
            {order.paymentMethod === 'pix' ? 'Pix' : order.paymentMethod === 'boleto' ? 'Boleto' : `Cartão${order.payment.cardLast4 ? ` ${order.payment.cardBrand?.toUpperCase() ?? ''} final ${order.payment.cardLast4}` : ''}${order.payment.installments && order.payment.installments > 1 ? ` em ${order.payment.installments}x` : ''}`}
          </p>
          <p className="mt-1 text-xs text-muted">{order.name}{order.cpfMasked ? ` · CPF ${order.cpfMasked}` : ''}</p>
          <p className="text-xs text-muted">Feito em {new Date(order.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: TZ })}</p>
        </Card>
      </div>

      {bottom ? <div className="grid gap-3">{bottom}</div> : null}

      <div className="flex flex-col items-center gap-3 pt-2 sm:flex-row sm:justify-center">
        {wa && order.texts.showHelp && !(pending && order.paymentMethod === 'pix') ? (
          <a href={wa} target="_blank" rel="noreferrer" className="flex h-12 items-center gap-2 rounded-full bg-[#25d366] px-6 text-sm font-bold text-white shadow-sm">
            <MessageCircle className="size-5" />{order.texts.helpLabel}
          </a>
        ) : null}
        {order.canExchange && (live.status === 'shipped' || live.status === 'delivered') ? <Link href={`/trocar/${order.token}/`} className="flex h-12 items-center rounded-full border-2 border-primary-dark px-6 text-sm font-bold text-primary-dark">Trocar ou devolver</Link> : null}
        {pending ? null : <Link href="/" className="text-sm font-semibold text-primary-dark underline underline-offset-4">{order.texts.continueLabel}</Link>}
      </div>
    </div>
  );
}
