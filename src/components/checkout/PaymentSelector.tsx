'use client';
import type { Ref } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Barcode, CreditCard, QrCode } from 'lucide-react';
import { brl } from '@/lib/money';
import type { PaymentMethod } from '@/lib/checkout/validation';
import type { CardTokenization } from '@/lib/payments/types';
import CardPayment, { type CardHandle } from './CardPayment';
import { cx, SelectField } from './ui';

/** methods = store settings ∩ what the routed gateways can take; card = how the card gateway tokenizes in the browser. */
export type PaymentConfig = { methods: PaymentMethod[]; pixDiscountPercent: number; card: CardTokenization | null; /** shown, but cannot be chosen */ cardUnavailable?: boolean };

const META: Record<PaymentMethod, { title: string; icon: React.ReactNode; note: string }> = {
  pix: { title: 'Pix', icon: <QrCode className="size-5" />, note: 'Aprovação na hora. O código vale 30 minutos.' },
  credit_card: { title: 'Cartão de crédito', icon: <CreditCard className="size-5" />, note: 'Parcele sem juros.' },
  boleto: { title: 'Boleto', icon: <Barcode className="size-5" />, note: 'Vence em 3 dias. Compensação em até 3 dias úteis.' },
};

export default function PaymentSelector(props: {
  config: PaymentConfig; method: PaymentMethod | null; onMethod: (m: PaymentMethod) => void;
  totalPixCents: number; totalCents: number; maxInstallments: number; installments: number; onInstallments: (n: number) => void;
  cpf: string; email: string; cardRef: Ref<CardHandle>;
}) {
  const { config, method } = props;
  const cardTotal = props.totalCents;
  return (
    <div className="space-y-3" role="radiogroup" aria-label="Forma de pagamento">
      {config.methods.map(m => {
        const on = method === m;
        const meta = META[m];
        return (
          <div key={m} className={cx('overflow-hidden rounded-2xl border-2 transition-colors', on ? 'border-primary-dark bg-primary/5' : 'border-black/10 bg-white hover:border-primary')}>
            <button type="button" role="radio" aria-checked={on} onClick={() => props.onMethod(m)} className="flex w-full items-center gap-3 px-4 py-4 text-left">
              <span className={cx('flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition', on ? 'border-primary-dark' : 'border-black/25')}>
                <motion.span initial={false} animate={{ scale: on ? 1 : 0 }} className="size-2.5 rounded-full bg-primary-dark" />
              </span>
              <span className={cx('text-primary-dark')}>{meta.icon}</span>
              <span className="flex-1">
                <span className="block text-[15px] font-semibold">{meta.title}</span>
                <span className="block text-xs text-muted">{meta.note}</span>
              </span>
              <span className="text-right">
                {m === 'pix' && config.pixDiscountPercent > 0 ? (
                  <>
                    <span className="block rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">-{config.pixDiscountPercent}%</span>
                    <span className="mt-0.5 block text-sm font-bold text-emerald-700">{brl(props.totalPixCents)}</span>
                  </>
                ) : m === 'credit_card' && props.maxInstallments > 1 ? (
                  <span className="block text-xs font-semibold text-ink/70">até {props.maxInstallments}x<br />sem juros</span>
                ) : null}
              </span>
            </button>
            <AnimatePresence initial={false}>
              {on && m === 'credit_card' ? (
                <motion.div key="card" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }}>
                  <div className="space-y-3 border-t border-black/5 px-4 pb-5 pt-4">
                    {config.card ? (
                      <CardPayment ref={props.cardRef} tokenization={config.card} amountCents={cardTotal} cpf={props.cpf} email={props.email} />
                    ) : null}
                    <SelectField label="Parcelas" value={props.installments} onChange={e => props.onInstallments(Number(e.target.value))}>
                      {Array.from({ length: Math.max(1, props.maxInstallments) }, (_, i) => i + 1).map(n => (
                        <option key={n} value={n}>{n === 1 ? `1x de ${brl(cardTotal)} à vista` : `${n}x de ${brl(Math.round(cardTotal / n))} sem juros`}</option>
                      ))}
                    </SelectField>
                  </div>
                </motion.div>
              ) : on && m === 'pix' ? (
                <motion.p key="pix" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="border-t border-black/5 px-4 py-3 text-xs text-muted">
                  Ao finalizar, mostramos o QR Code e o código Pix Copia e Cola. Seu pedido é confirmado assim que o pagamento cair.
                </motion.p>
              ) : on && m === 'boleto' ? (
                <motion.p key="boleto" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="border-t border-black/5 px-4 py-3 text-xs text-muted">
                  O boleto aparece na próxima tela e também chega por e-mail. O estoque fica reservado até o vencimento.
                </motion.p>
              ) : null}
            </AnimatePresence>
          </div>
        );
      })}
      {config.cardUnavailable ? (
        <div role="radio" aria-checked={false} aria-disabled className="flex cursor-not-allowed items-center gap-3 rounded-2xl border-2 border-dashed border-black/10 bg-black/[.03] px-4 py-4">
          <span className="size-5 shrink-0 rounded-full border-2 border-black/15" />
          <span className="text-muted">{META.credit_card.icon}</span>
          <span className="flex-1">
            <span className="block text-[15px] font-semibold text-muted">{META.credit_card.title}</span>
            <span className="block text-xs text-muted">Indisponível no momento. Pague com Pix.</span>
          </span>
        </div>
      ) : null}
    </div>
  );
}
