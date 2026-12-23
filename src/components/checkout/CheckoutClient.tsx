'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, CircleAlert, LoaderCircle, Lock, MapPin, ShoppingBag, Truck, TicketPercent } from 'lucide-react';
import { cart, useCart, type CartItem } from '@/lib/cart/store';
import { brl, installments as calcInstallments } from '@/lib/money';
import {
  AddressSchema, CustomerSchema, maskCep, maskCpfInput, maskPhone, onlyDigits, UFS, type PaymentMethod,
} from '@/lib/checkout/validation';
import type { ClientPricing } from '@/lib/checkout/create-order';
import type { CardHandle } from './CardPayment';
import PaymentSelector, { type PaymentConfig } from './PaymentSelector';
import { celebrateEarned } from '@/components/offers/Confetti';
import { GoalBar, PromoCard, Savings } from '@/components/offers/OfferBits';
import { sameLines } from '@/components/offers/useCartPricing';
import type { BumpView } from '@/lib/offers/types';
import { BumpCard } from './BumpCard';
import { CouponBox, SummaryItems, SummaryTotalsView, type SummaryTotals } from './OrderSummary';
import { Card, cx, Field, PrimaryButton, SelectField } from './ui';
import { PixelLoader } from '@/components/store/PixelLoader';
import { trackEvent } from '@/components/store/pixel';
import { BACK_KEY, type BackInfo } from './RestoreCart';

/** Personalizar loja → Finalizar compra */
export type CheckoutTexts = {
  contactTitle: string; shippingTitle: string; paymentTitle: string; nextLabel: string; toPaymentLabel: string; payLabel: string; summaryTitle: string;
  showCoupon: boolean; showBar: boolean; showSavings: boolean; newsletterLabel: string; policyText: string;
};
export type CheckoutConfig = PaymentConfig & { /** logged in at Minha conta: fills the contact step when this browser has nothing saved */ me: { email: string; name: string; phone: string } | null; bumps: BumpView[]; texts: CheckoutTexts; /** editor preview: sample pieces, nothing is sent or charged */ demo?: CartItem[]; freeShippingMinCents: number | null; whatsapp: string; maxInstallments: number; minInstallmentCents: number };

const SAVE_KEY = 'lf_checkout_v1'; // name/e-mail/phone/address only, NEVER the CPF
type Contact = { email: string; name: string; phone: string; cpf: string; acceptsMarketing: boolean };
type Addr = { cep: string; street: string; number: string; complement: string; district: string; city: string; state: string };
type Errors = Partial<Record<string, string>>;

function issues(err: { issues: { path: PropertyKey[]; message: string }[] }): Errors {
  const out: Errors = {};
  for (const i of err.issues) { const k = String(i.path[0] ?? ''); if (!out[k]) out[k] = i.message; }
  return out;
}

const pixelItems = (items: CartItem[]) => items.map(i => ({ id: String(i.productId), name: i.title, priceCents: i.priceCents, quantity: i.quantity }));

export default function CheckoutClient({ config, top, bottom }: { config: CheckoutConfig; top?: React.ReactNode; bottom?: React.ReactNode }) {
  const { items: cartItems, coupon } = useCart();
  const tx = config.texts;
  const preview = !!config.demo;
  const items = preview && !cartItems.length ? config.demo! : cartItems;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  /** order bumps taken: offer id -> variant */
  const [bumps, setBumps] = useState<Record<string, number>>({});
  const [mounted, setMounted] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [contact, setContact] = useState<Contact>({ email: '', name: '', phone: '', cpf: '', acceptsMarketing: false });
  const [addr, setAddr] = useState<Addr>({ cep: '', street: '', number: '', complement: '', district: '', city: '', state: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [shippingId, setShippingId] = useState<string | null>(null);
  const [method, setMethod] = useState<PaymentMethod | null>(config.methods[0] ?? null);
  const [inst, setInst] = useState(1);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [pricing, setPricing] = useState<ClientPricing | null>(null);
  const [pricingLoading, setPricingLoading] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [cepState, setCepState] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const cardRef = useRef<CardHandle>(null);
  const numberRef = useRef<HTMLInputElement>(null);
  const reqId = useRef(0);
  const began = useRef(false);
  const paymentInfoSent = useRef(false);
  const cepLooked = useRef('');
  const cepReq = useRef(0);
  const finalizing = useRef(false); // a second click while the first request runs does nothing
  const attemptKey = useRef('');
  /** she came from the coupon link (/voltar/<token>/): `cpfMasked` = the server already has her CPF */
  const [back, setBack] = useState<BackInfo | null>(null);
  const savedCpf = back?.cpfMasked ?? null;

  /* ---------- restore / persist customer data (never the CPF) ---------- */
  useEffect(() => {
    setMounted(true);
    try {
      const b = JSON.parse(sessionStorage.getItem(BACK_KEY) || 'null') as BackInfo | null;
      if (b?.from && cart.get().coupon === b.code) {
        setBack(b);
        setContact(c => ({ ...c, ...b.contact, cpf: '' }));
        const a = { ...addr, ...b.address } as Addr;
        setAddr(a); cepLooked.current = onlyDigits(a.cep);
        const okContact = CustomerSchema.omit({ cpf: true }).safeParse({ ...b.contact, acceptsMarketing: false }).success && !!b.cpfMasked;
        setStep(!okContact ? 1 : AddressSchema.safeParse(a).success ? 3 : 2);
        return;
      }
    } catch { /* ignore */ }
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') as { contact?: Partial<Contact>; address?: Partial<Addr> } | null;
      if (s?.contact?.email) setContact(c => ({ ...c, ...s.contact, cpf: '' }));
      else if (config.me) setContact(c => ({ ...c, ...config.me }));
      if (s?.address) { setAddr(a => ({ ...a, ...s.address })); if (s.address.cep) cepLooked.current = onlyDigits(s.address.cep); }
    } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    if (!mounted) return;
    const { cpf: _cpf, ...safe } = contact; void _cpf;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ contact: safe, address: addr })); } catch { /* ignore */ }
  }, [mounted, contact, addr]);

  /* ---------- begin_checkout (once, when the cart is known) ---------- */
  useEffect(() => {
    if (!mounted || preview || began.current || !items.length) return;
    began.current = true;
    const value = items.reduce((n, i) => n + i.priceCents * i.quantity, 0);
    fetch('/api/checkout/begin/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ valueCents: value }), keepalive: true }).catch(() => {});
    trackEvent('InitiateCheckout', { valueCents: value, currency: 'BRL', items: pixelItems(items) }); // ad pixels + Conversions API
  }, [mounted, items, preview]);

  /** AddPaymentInfo once per checkout: when the customer picks a payment method (or finalizes with the default one). */
  const paymentInfo = (m: PaymentMethod | null) => {
    if (!m || preview || paymentInfoSent.current || !items.length) return;
    paymentInfoSent.current = true;
    trackEvent('AddPaymentInfo', { valueCents: items.reduce((n, i) => n + i.priceCents * i.quantity, 0), currency: 'BRL', items: pixelItems(items), paymentType: m });
  };

  /* ---------- server pricing (prices, stock, coupon, shipping) ---------- */
  const cepDigits = onlyDigits(addr.cep);
  const quoteCep = cepDigits.length === 8 ? cepDigits : '';
  const itemsKey = items.map(i => `${i.variantId}:${i.quantity}:${i.priceCents}`).join(',');

  // an offer whose product is already in the cart is not offered again
  const inCart = new Set(items.map(i => i.productId));
  const openBumps = config.bumps.filter(b => !inCart.has(b.product.id));
  const bumpsKey = JSON.stringify(openBumps.flatMap(b => (bumps[b.id] ? [{ id: b.id, variantId: bumps[b.id] }] : [])));

  const refresh = useCallback(async () => {
    const id = ++reqId.current;
    setPricingLoading(true);
    try {
      const res = await fetch('/api/checkout/validate-cart/', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bumps: JSON.parse(bumpsKey), items: itemsRef.current.map(i => ({ variantId: i.variantId, quantity: i.quantity, priceCents: i.priceCents })), couponCode: coupon, cep: quoteCep || null }),
      });
      if (!res.ok) throw new Error();
      const p = await res.json() as ClientPricing;
      if (id !== reqId.current) return;
      setPricing(p);
      if (p.warnings.length) setWarnings(p.warnings);
      if (coupon && !p.coupon) { setCouponError(p.couponError ?? 'Cupom inválido'); cart.setCoupon(null); }
      if (!preview && !sameLines(cart.get().items, p.lines)) cart.replace(p.lines);
      celebrateEarned(p.offers.earned, p.offers.confetti && !preview);
    } catch {
      if (id === reqId.current) setWarnings(['Não conseguimos atualizar os valores. Verifique sua conexão.']);
    } finally {
      if (id === reqId.current) setPricingLoading(false);
    }
  }, [coupon, quoteCep, bumpsKey, preview]);

  useEffect(() => {
    if (!mounted || !itemsKey) return;
    const t = setTimeout(refresh, 150);
    return () => clearTimeout(t);
  }, [mounted, itemsKey, refresh]);

  // keep a valid shipping choice (cheapest by default)
  const options = useMemo(() => pricing?.shippingOptions ?? [], [pricing]);
  useEffect(() => {
    if (!options.length) { if (shippingId) setShippingId(null); return; }
    if (!options.some(o => o.id === shippingId)) setShippingId(options[0].id);
  }, [options, shippingId]);

  /* ---------- CEP autofill ---------- */
  useEffect(() => {
    if (!quoteCep || quoteCep === cepLooked.current) return;
    cepLooked.current = quoteCep;
    const id = ++cepReq.current;
    setCepState({ loading: true, error: null });
    fetch(`/api/checkout/cep/?cep=${quoteCep}`).then(async r => {
      const j = await r.json();
      if (id !== cepReq.current) return;
      if (!r.ok || j.error) { setCepState({ loading: false, error: j.error ?? 'CEP não encontrado' }); return; }
      setAddr(a => ({ ...a, street: j.street || a.street, district: j.district || a.district, city: j.city || a.city, state: j.state || a.state }));
      setCepState({ loading: false, error: null });
      setTimeout(() => numberRef.current?.focus(), 50);
    }).catch(() => {
      if (id === cepReq.current) setCepState({ loading: false, error: 'Não foi possível buscar o CEP. Preencha o endereço.' });
    });
  }, [quoteCep]);

  /* ---------- totals (display; the server recomputes and compares) ---------- */
  const selected = options.find(o => o.id === shippingId) ?? null;
  const pct = pricing?.pixDiscountPercent ?? config.pixDiscountPercent;
  const goods = pricing ? pricing.subtotalCents - pricing.goodsDiscountCents : 0;
  const baseTotal = goods + (selected?.priceCents ?? 0);
  const pixOff = Math.floor((goods * pct) / 100);
  const totalCents = method === 'pix' ? baseTotal - pixOff : baseTotal;
  const maxInst = calcInstallments(baseTotal, config.maxInstallments, config.minInstallmentCents)?.n ?? 1;
  useEffect(() => { if (inst > maxInst) setInst(maxInst); }, [inst, maxInst]);
  const totals: SummaryTotals = {
    subtotalCents: pricing?.subtotalCents ?? items.reduce((n, i) => n + i.priceCents * i.quantity, 0),
    discounts: pricing?.offers.discounts ?? [], note: pricing?.offers.note ?? null, pixDiscountCents: method === 'pix' ? pixOff : 0,
    shippingCents: selected ? selected.priceCents : null, shippingFree: !!selected?.free, totalCents: pricing ? totalCents : items.reduce((n, i) => n + i.priceCents * i.quantity, 0),
    maxInstallments: maxInst, method,
  };
  const lines = pricing?.lines ?? items;
  const bumpLines = pricing?.bumpLines ?? [];
  const saved = (pricing?.goodsDiscountCents ?? 0) + (method === 'pix' ? pixOff : 0)
    + [...lines, ...bumpLines].reduce((n, l) => n + Math.max(0, (l.compareAtCents ?? 0) - l.priceCents) * l.quantity, 0);
  const freeLeft = config.freeShippingMinCents && pricing ? config.freeShippingMinCents - pricing.subtotalCents : null;

  /* ---------- steps ---------- */
  const setC = <K extends keyof Contact>(k: K, v: Contact[K]) => { setContact(c => ({ ...c, [k]: v })); setErrors(e => ({ ...e, [k]: undefined })); };
  const setA = <K extends keyof Addr>(k: K, v: string) => { setAddr(a => ({ ...a, [k]: v })); setErrors(e => ({ ...e, [k]: undefined })); };

  function validateContact() {
    // the CPF of the unpaid order stays on the server: only a new one typed here is checked
    const r = (savedCpf && !contact.cpf && method !== 'credit_card' ? CustomerSchema.omit({ cpf: true }) : CustomerSchema).safeParse(contact);
    if (!r.success) { setErrors(issues(r.error)); return false; }
    return true;
  }
  /** keeps the cart (without the CPF) so the store can help who stops halfway: src/lib/carts.ts */
  function saveContact() {
    if (preview) return;
    const { cpf: _cpf, ...safe } = contact; void _cpf;
    fetch('/api/checkout/contact/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
      body: JSON.stringify({ contact: safe, items: cart.get().items.map(i => ({ variantId: i.variantId, quantity: i.quantity })) }) }).catch(() => {});
  }
  function validateAddress() {
    const r = AddressSchema.safeParse(addr);
    const e: Errors = r.success ? {} : issues(r.error);
    if (!shippingId) e.shipping = quoteCep ? 'Escolha uma opção de frete' : 'Informe o CEP para calcular o frete';
    setErrors(e);
    return Object.keys(e).length === 0;
  }
  const go = (s: 1 | 2 | 3) => { setStep(s); setSubmitError(null); requestAnimationFrame(() => document.getElementById(`step-${s}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })); };

  async function finalize() {
    if (finalizing.current || preview) return;
    setSubmitError(null);
    if (!validateContact()) return go(1);
    if (!validateAddress()) return go(2);
    if (!method) { setSubmitError('Escolha a forma de pagamento'); return; }
    paymentInfo(method);
    finalizing.current = true;
    setSubmitting(true);
    // same key for every retry of this checkout: the server returns the order it already created instead of a second one
    if (!attemptKey.current) attemptKey.current = (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, '');
    try {
      let payment: Record<string, unknown> = { method };
      if (method === 'credit_card') {
        if (!cardRef.current) throw new Error('O formulário do cartão ainda está carregando.');
        const t = await cardRef.current.tokenize();
        payment = { method, token: t.token, installments: inst, paymentMethodId: t.paymentMethodId, issuerId: t.issuerId, deviceId: t.deviceId, gateway: t.gateway, holderName: t.holderName };
      }
      const res = await fetch('/api/checkout/create/', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.map(i => ({ variantId: i.variantId, quantity: i.quantity })), bumps: JSON.parse(bumpsKey), couponCode: coupon,
          customer: contact, fromOrder: back?.from, address: addr, shippingId, payment, expectedTotalCents: totalCents, attemptKey: attemptKey.current,
        }),
      });
      const j = await res.json().catch(() => ({ ok: false, error: 'Erro de conexão. Tente de novo.' }));
      if (j.ok) {
        setSubmitted(true);
        cart.clear();
        try { sessionStorage.removeItem(BACK_KEY); } catch { /* ignore */ }
        // full page load: ad scripts loaded on the checkout must not keep running on the order page (its URL has a secret token)
        window.location.assign(`/pedido/${j.token}/`);
        return;
      }
      setSubmitError(j.error ?? 'Não foi possível finalizar. Tente de novo.');
      if (j.pricing) {
        setPricing(j.pricing);
        if (j.pricing.warnings?.length) setWarnings(j.pricing.warnings);
        if (!sameLines(cart.get().items, j.pricing.lines)) cart.replace(j.pricing.lines);
      }
      if (j.code === 'cpf') { setBack(b => (b ? { ...b, cpfMasked: null } : b)); setErrors({ cpf: j.error }); go(1); }
      if (j.code === 'coupon') { cart.setCoupon(null); setCouponError(j.error); }
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Não foi possível finalizar. Tente de novo.');
    } finally {
      finalizing.current = false;
      setSubmitting(false);
    }
  }

  /* ---------- render ---------- */
  if (!mounted || submitted) {
    return <div className="flex min-h-[60vh] items-center justify-center"><LoaderCircle className="size-8 animate-spin text-primary-dark" aria-label="Carregando" /></div>;
  }
  if (!items.length) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mx-auto mb-6 flex size-20 items-center justify-center rounded-full bg-white text-primary-dark shadow-sm">
          <ShoppingBag className="size-9" />
        </motion.div>
        {warnings.length ? (
          <div role="alert" className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-left text-sm text-amber-900">
            <p className="font-semibold">Atualizamos seu carrinho</p>
            <ul className="mt-1 list-disc pl-4">{warnings.map(w => <li key={w}>{w}</li>)}</ul>
          </div>
        ) : null}
        <h1 className="mb-2 text-xl font-bold">Seu carrinho está vazio</h1>
        <p className="mb-8 text-sm text-muted">Que tal dar uma olhada nas novidades? Tem peça linda esperando por você.</p>
        <Link href="/" className="inline-flex h-12 items-center justify-center rounded-full bg-primary-dark px-8 text-sm font-bold uppercase tracking-[1.5px] text-white">Voltar à loja</Link>
      </div>
    );
  }

  const summaryPanel = (
    <div className="space-y-4">
      <SummaryItems items={lines} bumps={bumpLines} />
      {tx.showBar && pricing?.offers.bar ? <GoalBar bar={pricing.offers.bar} /> : null}
      {pricing?.offers.promos.filter(p => p.times > 0).map(p => <PromoCard key={p.id} p={p} />)}
      {tx.showCoupon ? <CouponBox applied={coupon} label={pricing?.coupon?.label ?? null} error={couponError} loading={pricingLoading && !!coupon && !pricing?.coupon}
        onApply={code => { setCouponError(null); cart.setCoupon(code); }} onRemove={() => { cart.setCoupon(null); setCouponError(null); }} /> : null}
      <SummaryTotalsView t={totals} loading={pricingLoading} />
      {tx.showSavings ? <Savings cents={saved} /> : null}
    </div>
  );

  const stepHeader = (n: 1 | 2 | 3, title: string, done: boolean, summary?: React.ReactNode) => (
    <div className="flex items-start gap-3">
      <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold transition-colors', step === n ? 'bg-primary-dark text-white' : done ? 'bg-primary text-white' : 'bg-black/5 text-black/40')}>
        {done && step !== n ? '✓' : n}
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <h2 className={cx('text-base font-bold', step !== n && !done && 'text-black/40')}>{title}</h2>
        {step !== n && done && summary ? <div className="mt-1 text-sm text-muted">{summary}</div> : null}
      </div>
      {step !== n && done ? <button type="button" onClick={() => go(n)} className="pt-1 text-xs font-bold uppercase tracking-wider text-primary-dark underline-offset-4 hover:underline">Alterar</button> : null}
    </div>
  );
  const stepBody = (n: number, children: React.ReactNode) => (
    <AnimatePresence initial={false}>
      {step === n || preview ? (
        <motion.div key={n} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }} className="overflow-hidden">
          <div className="pt-5">{children}</div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
  const steps = [tx.contactTitle, tx.shippingTitle, tx.paymentTitle];
  const contactDone = step > 1;
  const addressDone = step > 2;

  return (
    <div className="mx-auto max-w-6xl px-0 pb-16 md:px-6 md:pt-8">
      {preview ? null : <PixelLoader pageView />}
      {top ? <div className="grid gap-3 px-3 pt-4 lg:px-0 lg:pb-6 lg:pt-0">{top}</div> : null}
      {/* mobile: collapsible summary */}
      <div className="sticky top-16 z-20 border-b border-black/5 bg-white lg:hidden">
        <button type="button" onClick={() => setSummaryOpen(o => !o)} aria-expanded={summaryOpen} className="flex w-full items-center justify-between px-4 py-3.5 text-sm">
          <span className="flex items-center gap-2 font-semibold text-primary-dark"><ShoppingBag className="size-4" />{summaryOpen ? 'Ocultar resumo' : 'Ver resumo do pedido'}
            <motion.span animate={{ rotate: summaryOpen ? 180 : 0 }}><ChevronDown className="size-4" /></motion.span></span>
          <span className="text-base font-bold">{brl(totals.totalCents)}</span>
        </button>
        <AnimatePresence initial={false}>
          {summaryOpen ? (
            <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden">
              <div className="max-h-[70vh] overflow-y-auto border-t border-black/5 px-4 pb-5 pt-2">{summaryPanel}</div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* progress */}
      <ol className="mx-auto flex max-w-md items-center justify-between px-6 pb-2 pt-6 lg:mx-0 lg:max-w-none lg:px-0 lg:pt-0" aria-label="Etapas">
        {steps.map((s, i) => (
          <li key={i} className="flex flex-1 items-center last:flex-none">
            <span className={cx('text-xs font-bold uppercase tracking-wider transition-colors', i + 1 <= step ? 'text-primary-dark' : 'text-black/30')}>{s}</span>
            {i < steps.length - 1 ? (
              <span className="mx-3 h-0.5 flex-1 overflow-hidden rounded bg-black/10">
                <motion.span className="block h-full bg-primary-dark" initial={false} animate={{ width: step > i + 1 ? '100%' : '0%' }} transition={{ duration: 0.4 }} />
              </span>
            ) : null}
          </li>
        ))}
      </ol>

      <div className="grid gap-6 px-3 pt-3 lg:grid-cols-[minmax(0,1fr)_400px] lg:px-0">
        <div className="space-y-4">
          <AnimatePresence>
            {warnings.length ? (
              <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <div className="flex gap-2"><CircleAlert className="mt-0.5 size-4 shrink-0" />
                  <div className="flex-1"><p className="font-semibold">Atualizamos seu carrinho</p><ul className="mt-1 list-disc pl-4">{warnings.map(w => <li key={w}>{w}</li>)}</ul></div>
                  <button type="button" onClick={() => setWarnings([])} className="self-start text-xs font-bold uppercase">Ok</button>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          {back && pricing?.coupon?.code === back.code && step === 3 ? (
            <div className="flex items-center gap-3 rounded-2xl bg-primary-dark p-4 text-white">
              <TicketPercent className="size-7 shrink-0" />
              <p className="text-sm leading-snug"><strong className="block text-base">{back.percent}% de desconto aplicado</strong>Seus dados já estão aqui. Confira e gere o Pix.</p>
            </div>
          ) : null}

          {/* 1. Contato */}
          <Card className="scroll-mt-32" >
            <div id="step-1" className="scroll-mt-36" />
            {stepHeader(1, tx.contactTitle, contactDone, <>{contact.name}<br />{contact.email} · {maskPhone(contact.phone)}</>)}
            {stepBody(1, (
              <form noValidate onSubmit={e => { e.preventDefault(); if (validateContact()) { saveContact(); go(2); } }} className="grid gap-4 sm:grid-cols-2">
                <Field className="sm:col-span-2" label="E-mail" type="email" autoComplete="email" inputMode="email" value={contact.email} onChange={e => setC('email', e.target.value)} error={errors.email} placeholder="voce@email.com" />
                <Field className="sm:col-span-2" label="Nome completo" autoComplete="name" value={contact.name} onChange={e => setC('name', e.target.value)} error={errors.name} />
                <Field label="Celular (WhatsApp)" type="tel" autoComplete="tel-national" inputMode="tel" value={maskPhone(contact.phone)} onChange={e => setC('phone', onlyDigits(e.target.value).slice(0, 11))} error={errors.phone} placeholder="(00) 00000-0000" />
                <Field label="CPF" inputMode="numeric" autoComplete="off" value={maskCpfInput(contact.cpf)} onChange={e => setC('cpf', onlyDigits(e.target.value).slice(0, 11))} error={errors.cpf} placeholder={savedCpf ?? '000.000.000-00'} hint={savedCpf ? 'Já temos o seu CPF. Só preencha se quiser trocar.' : 'Necessário para a nota fiscal e o pagamento'} />
                <label className="flex cursor-pointer items-center gap-2.5 text-sm sm:col-span-2">
                  <input type="checkbox" checked={contact.acceptsMarketing} onChange={e => setC('acceptsMarketing', e.target.checked)} className="size-4 accent-[var(--color-primary-dark)]" />
                  {tx.newsletterLabel}
                </label>
                <PrimaryButton type="submit" className="sm:col-span-2">{tx.nextLabel}</PrimaryButton>
                <p className="text-xs leading-relaxed text-muted sm:col-span-2">Se você não terminar a compra, a loja pode te chamar para ajudar.</p>
              </form>
            ))}
          </Card>

          {/* 2. Entrega */}
          <Card>
            <div id="step-2" className="scroll-mt-36" />
            {stepHeader(2, tx.shippingTitle, addressDone, <>{addr.street}, {addr.number}{addr.complement ? ` – ${addr.complement}` : ''} · {addr.city}/{addr.state}<br />{selected ? `${selected.carrier} ${selected.name} · ${selected.priceCents ? brl(selected.priceCents) : 'Grátis'}` : ''}</>)}
            {stepBody(2, (
              <form noValidate onSubmit={e => { e.preventDefault(); if (validateAddress()) go(3); }} className="grid grid-cols-6 gap-4">
                <Field className="col-span-6 sm:col-span-3" label="CEP" inputMode="numeric" autoComplete="postal-code" value={maskCep(addr.cep)} onChange={e => setA('cep', onlyDigits(e.target.value).slice(0, 8))}
                  error={errors.cep ?? cepState.error} placeholder="00000-000" right={cepState.loading ? <LoaderCircle className="size-4 animate-spin text-primary-dark" /> : <MapPin className="size-4 text-black/30" />} />
                <a href="https://buscacepinter.correios.com.br/app/endereco/index.php" target="_blank" rel="noreferrer" className="col-span-6 self-end pb-3 text-xs font-semibold text-primary-dark underline sm:col-span-3">Não sei meu CEP</a>
                <AnimatePresence initial={false}>
                  {quoteCep ? (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="col-span-6 grid grid-cols-6 gap-4">
                      <Field className="col-span-6" label="Rua / Avenida" autoComplete="address-line1" value={addr.street} onChange={e => setA('street', e.target.value)} error={errors.street} />
                      <Field className="col-span-2" ref={numberRef} label="Número" inputMode="numeric" value={addr.number} onChange={e => setA('number', e.target.value)} error={errors.number} />
                      <Field className="col-span-4" label="Complemento" autoComplete="address-line2" value={addr.complement} onChange={e => setA('complement', e.target.value)} placeholder="Apto, bloco… (opcional)" />
                      <Field className="col-span-6 sm:col-span-2" label="Bairro" value={addr.district} onChange={e => setA('district', e.target.value)} error={errors.district} />
                      <Field className="col-span-4 sm:col-span-3" label="Cidade" autoComplete="address-level2" value={addr.city} onChange={e => setA('city', e.target.value)} error={errors.city} />
                      <SelectField className="col-span-2 sm:col-span-1" label="UF" value={addr.state} onChange={e => setA('state', e.target.value)} error={errors.state}>
                        <option value="">–</option>{UFS.map(u => <option key={u} value={u}>{u}</option>)}
                      </SelectField>
                    </motion.div>
                  ) : null}
                </AnimatePresence>

                <div className="col-span-6">
                  <p className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-ink/80"><Truck className="size-4 text-primary-dark" />Frete</p>
                  {freeLeft != null && freeLeft > 0 ? <p className="mb-3 rounded-xl bg-primary/15 px-3 py-2 text-xs text-primary-dark">Faltam <strong>{brl(freeLeft)}</strong> para ganhar frete grátis!</p> : null}
                  {!quoteCep ? <p className="text-sm text-muted">Informe o CEP para ver as opções.</p>
                    : pricingLoading && !options.length ? <p className="flex items-center gap-2 text-sm text-muted"><LoaderCircle className="size-4 animate-spin" />Calculando frete…</p>
                      : !options.length ? <p className="text-sm text-red-600">Não encontramos opções de entrega para este CEP. Fale com a gente pelo WhatsApp.</p>
                        : (
                          <div className="space-y-2" role="radiogroup" aria-label="Opções de frete">
                            {options.map(o => {
                              const on = o.id === shippingId;
                              return (
                                <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => { setShippingId(o.id); setErrors(e => ({ ...e, shipping: undefined })); }}
                                  className={cx('flex w-full items-center gap-3 rounded-xl border-2 px-4 py-3 text-left transition-colors', on ? 'border-primary-dark bg-primary/5' : 'border-black/10 hover:border-primary')}>
                                  <span className={cx('flex size-5 shrink-0 items-center justify-center rounded-full border-2', on ? 'border-primary-dark' : 'border-black/25')}>
                                    <motion.span initial={false} animate={{ scale: on ? 1 : 0 }} className="size-2.5 rounded-full bg-primary-dark" />
                                  </span>
                                  <span className="flex-1"><span className="block text-sm font-semibold">{o.carrier} {o.name}</span>
                                    {o.days ? <span className="block text-xs text-muted">Chega em até {o.days} dias úteis</span> : null}</span>
                                  <span className="text-right text-sm font-bold">
                                    {o.priceCents === 0 ? <span className="text-emerald-700">Grátis</span> : brl(o.priceCents)}
                                    {o.free && o.originalPriceCents ? <span className="block text-xs font-normal text-muted line-through">{brl(o.originalPriceCents)}</span> : null}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                  {errors.shipping ? <p className="mt-2 text-xs font-medium text-red-600">{errors.shipping}</p> : null}
                </div>
                <PrimaryButton type="submit" className="col-span-6">{tx.toPaymentLabel}</PrimaryButton>
              </form>
            ))}
          </Card>

          {/* 3. Pagamento */}
          <Card>
            <div id="step-3" className="scroll-mt-36" />
            {stepHeader(3, tx.paymentTitle, false)}
            {stepBody(3, (
              <div className="space-y-5">
                {openBumps.length ? (
                  <div className="space-y-3">
                    {openBumps.map(b => (
                      <BumpCard key={b.id} b={b} variantId={bumps[b.id] ?? null}
                        onChange={v => { setBumps(x => { const n = { ...x }; if (v) n[b.id] = v; else delete n[b.id]; return n; }); }} />
                    ))}
                  </div>
                ) : null}
                {config.methods.length ? (
                  <PaymentSelector config={config} method={method} onMethod={m => { setMethod(m); setSubmitError(null); paymentInfo(m); }}
                    totalPixCents={baseTotal - pixOff} totalCents={baseTotal} maxInstallments={maxInst} installments={inst} onInstallments={setInst}
                    cpf={contact.cpf} email={contact.email} cardRef={cardRef} />
                ) : <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">Pagamentos indisponíveis no momento. Fale com a gente pelo WhatsApp.</p>}
                <AnimatePresence>
                  {submitError ? (
                    <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="alert" className="flex gap-2 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">
                      <CircleAlert className="mt-0.5 size-4 shrink-0" />{submitError}
                    </motion.p>
                  ) : null}
                </AnimatePresence>
                <div className="rounded-xl bg-bg/70 p-4 lg:hidden"><SummaryTotalsView t={totals} loading={pricingLoading} /></div>
                <PrimaryButton type="button" onClick={finalize} loading={submitting} disabled={!config.methods.length || pricingLoading || !pricing}>
                  <Lock className="size-4" />{tx.payLabel} {brl(totals.totalCents)}
                </PrimaryButton>
                {tx.policyText ? <p className="text-center text-xs text-muted">{tx.policyText}</p> : null}
              </div>
            ))}
          </Card>
        </div>

        {/* desktop: sticky summary */}
        <aside className="hidden lg:block">
          <div className="sticky top-28 rounded-card bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,.04)]">
            <h2 className="mb-2 text-base font-bold">{tx.summaryTitle}</h2>
            {summaryPanel}
          </div>
          {bottom ? <div className="mt-4 grid gap-3">{bottom}</div> : null}
        </aside>
        {bottom ? <div className="grid gap-3 lg:hidden">{bottom}</div> : null}
      </div>
    </div>
  );
}
