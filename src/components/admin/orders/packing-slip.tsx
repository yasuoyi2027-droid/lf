// Packing slip (romaneio) used by the single and the bulk print pages.
import { brl } from '@/lib/money';
import { PAYMENT_METHOD, fmtDateTime } from '@/lib/admin/format';
import type { getOrder } from '@/lib/admin/queries/orders';
import type { StoreSettings } from '@/lib/settings';

type Data = NonNullable<Awaited<ReturnType<typeof getOrder>>>;

export function PackingSlip({ data, settings }: { data: Data; settings: StoreSettings }) {
  const { order, items } = data;
  const a = order.shippingAddress;
  return (
    <section className="break-after-page">
      <header className="flex items-start justify-between border-b-2 border-gray-900 pb-4">
        <div>
          <h1 className="text-xl font-bold">{settings.store.name}</h1>
          <p className="text-gray-600">{settings.contact.email}{settings.contact.whatsappDisplay && ` · ${settings.contact.whatsappDisplay}`}</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-bold">Pedido #{order.number}</p>
          <p className="text-gray-600">{fmtDateTime(order.createdAt)}</p>
        </div>
      </header>
      <section className="grid grid-cols-2 gap-6 border-b border-gray-300 py-4">
        <div>
          <h2 className="mb-1 text-[11px] font-bold uppercase tracking-wide text-gray-500">Destinatário</h2>
          <p className="font-semibold">{a.name}</p>
          <p>{a.street}, {a.number}{a.complement ? ` – ${a.complement}` : ''}</p>
          <p>{a.district} – {a.city}/{a.state}</p>
          <p>CEP {a.cep}</p>
          {(a.phone || order.phone) && <p>Tel. {a.phone || order.phone}</p>}
        </div>
        <div>
          <h2 className="mb-1 text-[11px] font-bold uppercase tracking-wide text-gray-500">Envio e pagamento</h2>
          <p>{order.shipping ? `${order.shipping.carrier} ${order.shipping.name}` : '—'}</p>
          <p>{PAYMENT_METHOD[order.paymentMethod]}</p>
          {order.trackingCode && <p>Rastreio: <b className="font-mono">{order.trackingCode}</b></p>}
        </div>
      </section>
      <table className="mt-4 w-full border-collapse">
        <thead>
          <tr className="border-b border-gray-900 text-left text-[11px] uppercase tracking-wide">
            <th className="w-8 py-2">✓</th><th className="py-2">Produto</th><th className="py-2">SKU</th><th className="py-2 text-center">Qtd</th><th className="py-2 text-right">Valor</th>
          </tr>
        </thead>
        <tbody>
          {items.map(it => (
            <tr key={it.id} className="border-b border-gray-200 align-top">
              <td className="py-2"><span className="inline-block h-4 w-4 border border-gray-500" /></td>
              <td className="py-2"><p className="font-medium">{it.title}</p>{it.variantTitle && <p className="text-gray-600">{it.variantTitle}</p>}</td>
              <td className="py-2 font-mono text-[12px]">{it.sku ?? '—'}</td>
              <td className="py-2 text-center text-base font-bold">{it.quantity}</td>
              <td className="py-2 text-right tabular-nums">{brl(it.priceCents * it.quantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 ml-auto w-64 space-y-1 tabular-nums">
        <div className="flex justify-between"><span>Subtotal</span><span>{brl(order.subtotalCents)}</span></div>
        {order.discountCents > 0 && <div className="flex justify-between"><span>Desconto</span><span>−{brl(order.discountCents)}</span></div>}
        <div className="flex justify-between"><span>Frete</span><span>{order.shippingCents ? brl(order.shippingCents) : 'Grátis'}</span></div>
        <div className="flex justify-between border-t border-gray-900 pt-1 text-base font-bold"><span>Total</span><span>{brl(order.totalCents)}</span></div>
      </div>
      {order.customerNote && <p className="mt-6 border border-gray-300 p-3"><b>Observação da cliente:</b> {order.customerNote}</p>}
      <p className="mt-10 text-center text-gray-500">Obrigada pela compra!</p>
    </section>
  );
}
