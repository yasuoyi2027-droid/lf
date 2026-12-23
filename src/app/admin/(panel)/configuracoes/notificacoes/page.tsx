import type { Metadata } from 'next';
import Link from 'next/link';
import { asc, sql } from 'drizzle-orm';
import { CircleAlert, Mail } from 'lucide-react';
import { requireOwner } from '@/lib/auth';
import { db, schema } from '@/lib/db';
import { getBrand } from '@/lib/email';
import { senderOf } from '@/lib/email/sender';
import { REVIVE_DAYS } from '@/lib/checkout/revive';
import {
  adminNewOrderEmail, contactEmail, orderCancelledEmail, orderDeliveredEmail, orderProcessingEmail, orderReceivedEmail, orderShippedEmail, paymentApprovedEmail, pixReminderEmail,
  type EmailItem, type EmailOrder, type Rendered,
} from '@/lib/email/templates';
import { getIntegrationViews } from '@/lib/admin/integrations';
import { getSettings } from '@/lib/settings';
import { loadIntegration } from '@/lib/integrations/config';
import { Page, PageHeader } from '@/components/admin/ui/basic';
import { InboxItem, InboxShell } from '@/components/admin/ui/inbox';
import { EmailPreview } from '@/components/admin/settings/email-preview';

export const metadata: Metadata = { title: 'E-mails para as clientes' };

type Tpl = { key: string; title: string; when: string; to: 'cliente' | 'voce'; render: () => Rendered };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireOwner();
  const sp = await searchParams;
  const [b, views, resendCfg, products] = await Promise.all([
    getBrand(),
    getIntegrationViews(),
    loadIntegration('resend'),
    db.select({
      title: schema.products.title, priceCents: sql<number>`coalesce((select min(v.price_cents) from product_variants v where v.product_id = products.id), 9990)::int`,
      imageUrl: sql<string | null>`(select url from product_images i where i.product_id = products.id order by position limit 1)`,
    }).from(schema.products).orderBy(asc(schema.products.id)).limit(2),
  ]);

  // Sample data only: nothing here is a real order or person.
  const items: EmailItem[] = products.length
    ? products.map((p, i) => ({ title: p.title, variantTitle: i === 0 ? 'M' : 'P', imageUrl: p.imageUrl, priceCents: p.priceCents, quantity: 1 }))
    : [{ title: 'Vestido exemplo', variantTitle: 'M', imageUrl: null, priceCents: 18990, quantity: 1 }];
  const subtotal = items.reduce((s, i) => s + i.priceCents * i.quantity, 0);
  const order = (over: Partial<EmailOrder> = {}): EmailOrder => ({
    id: 0, number: 1234, publicToken: 'exemplo', name: 'Maria Exemplo', email: 'maria@exemplo.com', phone: '(11) 99999-0000',
    paymentMethod: 'pix', paymentStatus: 'pending', paymentProvider: 'exemplo',
    paymentData: { pixQrCode: '00020126580014BR.GOV.BCB.PIX0136exemplo-de-codigo-pix-copia-e-cola5204000053039865802BR', pixExpiresAt: new Date(Date.now() + 30 * 60e3).toISOString() },
    subtotalCents: subtotal, discountCents: Math.round(subtotal * 0.1), shippingCents: 1990, totalCents: subtotal - Math.round(subtotal * 0.1) + 1990, couponCode: 'BEMVINDA10',
    shipping: { provider: 'manual', serviceId: 'pac', carrier: 'Correios', name: 'PAC', priceCents: 1990, days: 7 },
    shippingAddress: { name: 'Maria Exemplo', cep: '01310-100', street: 'Avenida Paulista', number: '1000', complement: 'Apto 12', district: 'Bela Vista', city: 'São Paulo', state: 'SP' },
    trackingCode: null, trackingUrl: null, customerNote: null, createdAt: new Date(), ...over,
  });
  const link = (p: string) => `${b.siteUrl}${p}`;
  // the real sender (same rule as lib/email): the contact e-mail is only the reply-to, never the "De:"
  const sender = senderOf(resendCfg.values.from, b.storeName, b.siteUrl);
  const { recovery } = (await getSettings()).offers;
  const remind = (step: 'pix_soon' | 'pix_expired' | 'pix_day' | 'pix_last') => pixReminderEmail(b, step, order(), items, { order: link('/pedido/exemplo/'), stop: link('/'), until: new Date(Date.now() + REVIVE_DAYS * 86_400_000) },
    recovery.enabled && (step === 'pix_last' || (step === 'pix_day' && recovery.when === 'day'))
      ? { code: 'PIXEXEMPLO', percent: recovery.percent, endsAt: new Date(Date.now() + REVIVE_DAYS * 86_400_000), url: link('/checkout/'), totalCents: Math.round(349_80 * (1 - recovery.percent / 100)) + 19_90 } : null);
  const paid = { paymentStatus: 'approved', paymentMethod: 'credit_card' as const, paymentData: { installments: 3, cardBrand: 'visa', cardLast4: '4242' } };
  const shipped = { ...paid, trackingCode: 'AA123456789BR', trackingUrl: 'https://rastreamento.correios.com.br/app/index.php' };

  const TEMPLATES: Tpl[] = [
    { key: 'recebido', title: 'Pix gerado', when: 'Na hora em que a cliente finaliza a compra, com o código para pagar.', to: 'cliente', render: () => orderReceivedEmail(b, order(), items, { order: link('/pedido/exemplo/'), pixQr: null }) },
    { key: 'pix-vencendo', title: 'Pix quase vencendo', when: '12 minutos antes de o Pix vencer, se ela ainda não pagou.', to: 'cliente', render: () => remind('pix_soon') },
    { key: 'pix-venceu', title: 'Pix venceu', when: 'Logo depois de vencer. O botão gera outro Pix com um toque.', to: 'cliente', render: () => remind('pix_expired') },
    { key: 'pix-dia-seguinte', title: 'Lembrete do dia seguinte', when: 'Cerca de 20 horas depois, sempre entre 9h e 20h.', to: 'cliente', render: () => remind('pix_day') },
    { key: 'pix-ultimo', title: 'Último lembrete', when: '3 dias depois. É o último e-mail sobre o pedido.', to: 'cliente', render: () => remind('pix_last') },
    { key: 'aprovado', title: 'Pagamento aprovado', when: 'Quando o pagamento é confirmado.', to: 'cliente', render: () => paymentApprovedEmail(b, order(paid), items, { order: link('/pedido/exemplo/') }) },
    { key: 'separando', title: 'Pedido em separação', when: 'Quando você muda o pedido para “Em separação”.', to: 'cliente', render: () => orderProcessingEmail(b, order(paid), items, { order: link('/pedido/exemplo/') }) },
    { key: 'enviado', title: 'Pedido enviado', when: 'Quando você marca o pedido como enviado (com o código de rastreio).', to: 'cliente', render: () => orderShippedEmail(b, order(shipped), items, { order: link('/pedido/exemplo/') }) },
    { key: 'entregue', title: 'Pedido entregue + avalie', when: 'Quando o pedido é marcado como entregue. Pede uma avaliação.', to: 'cliente', render: () => orderDeliveredEmail(b, order(shipped), items, { order: link('/pedido/exemplo/'), review: link('/avaliar/exemplo/') }) },
    { key: 'lembrete', title: 'Lembrete de avaliação', when: 'Alguns dias depois da entrega, se ela ainda não avaliou.', to: 'cliente', render: () => orderDeliveredEmail(b, order(shipped), items, { order: link('/pedido/exemplo/'), review: link('/avaliar/exemplo/') }, true) },
    { key: 'cancelado', title: 'Pedido cancelado', when: 'Quando você cancela um pedido (com ou sem estorno).', to: 'cliente', render: () => orderCancelledEmail(b, order(), items, { order: link('/pedido/exemplo/'), store: link('/') }, { refunded: true }) },
    { key: 'novo-pedido', title: 'Novo pedido', when: 'Chega para você a cada venda nova.', to: 'voce', render: () => adminNewOrderEmail(b, order(paid), items, { admin: link('/admin/pedidos/') }) },
    { key: 'contato', title: 'Nova mensagem do site', when: 'Chega para você quando alguém usa o “Fale conosco”.', to: 'voce', render: () => contactEmail(b, { name: 'Maria Exemplo', email: 'maria@exemplo.com', phone: '(11) 99999-0000', message: 'Olá! Vocês têm esse vestido no tamanho G?' }) },
  ];

  const sel = TEMPLATES.find(t => t.key === sp.email) ?? TEMPLATES[0];
  const idx = TEMPLATES.indexOf(sel);
  const href = (k: string) => `/admin/configuracoes/notificacoes/?email=${k}`;
  const r = sel.render();
  const resend = views.find(v => v.id === 'resend')?.status ?? 'not_configured';

  return (
    <Page width="wide">
      <PageHeader back={{ href: '/admin/configuracoes/', label: 'Configurações' }} title="E-mails para as clientes"
        description="A loja manda estes e-mails sozinha. Clique em um para ver como ele chega (com dados de exemplo)." />
      {resend !== 'connected' && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="flex-1">Os e-mails ainda <b>não estão sendo enviados</b>: falta conectar o serviço de envio (Resend).</p>
          <Link href="/admin/integracoes/?abrir=resend" className="shrink-0 font-semibold underline underline-offset-2">Conectar</Link>
        </div>
      )}
      <InboxShell explicit={!!sp.email} backHref="/admin/configuracoes/notificacoes/"
        prevHref={idx > 0 ? href(TEMPLATES[idx - 1].key) : null} nextHref={idx < TEMPLATES.length - 1 ? href(TEMPLATES[idx + 1].key) : null}
        list={(['cliente', 'voce'] as const).map(g => (
          <div key={g}>
            <p className="border-b border-gray-100 bg-gray-50/70 px-4 py-2 text-xs font-semibold text-gray-600">{g === 'cliente' ? 'Para a cliente' : 'Para você'}</p>
            {TEMPLATES.filter(t => t.to === g).map(t => (
              <InboxItem key={t.key} href={href(t.key)} active={t.key === sel.key}
                leading={<span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gray-100 text-gray-600"><Mail className="h-4 w-4" /></span>}>
                <span className="block text-[13px] font-medium text-gray-900">{t.title}</span>
                <span className="mt-0.5 block text-xs leading-snug text-gray-500">{t.when}</span>
              </InboxItem>
            ))}
          </div>
        ))}
        pane={<EmailPreview html={r.html.split(`${b.siteUrl}/`).join('/') /* same-origin images in the preview */} subject={r.subject} from={sender} />} />
      <p className="mt-3 text-xs text-gray-500">O logo e as cores dos e-mails vêm de Loja online. Os textos são fixos por enquanto.</p>
    </Page>
  );
}
