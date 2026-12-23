// Transactional email templates: table layout + inline styles (Gmail/Outlook safe), responsive, pt-BR.
// Every user/admin-provided string goes through esc().
import { brl } from '@/lib/money';
import { tidyTitle } from '@/lib/colors';
import type { Address, PaymentData, ShippingChoice } from '@/lib/db/schema';

export type Brand = {
  storeName: string; logoUrl: string; siteUrl: string; primary: string; primaryDark: string;
  contactEmail: string; whatsapp: string; whatsappDisplay: string; instagram: string; legalFooter: string;
};
export type EmailOrder = {
  id: number; number: number; publicToken: string; name: string; email: string; phone: string | null;
  paymentMethod: 'pix' | 'credit_card' | 'boleto'; paymentStatus: string; paymentProvider: string; paymentData: PaymentData;
  subtotalCents: number; discountCents: number; shippingCents: number; totalCents: number; couponCode: string | null;
  shipping: ShippingChoice | null; shippingAddress: Address; trackingCode: string | null; trackingUrl: string | null;
  customerNote: string | null; createdAt: Date;
};
export type EmailItem = { title: string; variantTitle: string | null; imageUrl: string | null; priceCents: number; quantity: number };
export type Rendered = { subject: string; html: string; text: string };

export function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
const safeUrl = (u: string | null | undefined) => (u && /^https?:\/\//i.test(u) ? esc(u) : '#');
const abs = (b: Brand, u: string | null | undefined) => (!u ? '' : /^https?:\/\//i.test(u) ? u : b.siteUrl + (u.startsWith('/') ? u : '/' + u));
const FONT = "Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif";
const INK = '#1d1d1b', MUTED = '#6b7280', LINE = '#ece5e7', SOFT = '#f7f3f4';
const firstName = (name: string) => esc(name.trim().split(/\s+/)[0] || name);
const methodLabel = (m: EmailOrder['paymentMethod']) => (m === 'pix' ? 'Pix' : m === 'boleto' ? 'Boleto' : 'Cartão de crédito');
const dateBR = (d: string | Date) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const timeBR = (d: string | Date) => new Date(d).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
const dayBR = (d: string | Date) => new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });
/** Plain first name, for subjects (no HTML). */
const plainFirst = (name: string) => (name.trim().split(/\s+/)[0] || '').slice(0, 30);

function layout(b: Brand, opts: { title: string; preheader: string; body: string }): string {
  const help: string[] = [];
  if (b.whatsapp) help.push(`<a href="https://wa.me/${esc(b.whatsapp.replace(/\D/g, ''))}" style="color:${b.primaryDark};text-decoration:none;font-weight:600;">WhatsApp ${esc(b.whatsappDisplay || '')}</a>`);
  if (b.contactEmail) help.push(`<a href="mailto:${esc(b.contactEmail)}" style="color:${b.primaryDark};text-decoration:none;font-weight:600;">${esc(b.contactEmail)}</a>`);
  if (b.instagram) help.push(`<a href="${safeUrl(b.instagram)}" style="color:${b.primaryDark};text-decoration:none;font-weight:600;">Instagram</a>`);
  return `<!doctype html>
<html lang="pt-BR" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>${esc(opts.title)}</title>
<style>
  body{margin:0;padding:0;-webkit-text-size-adjust:100%;}
  a{color:${b.primaryDark};}
  @media only screen and (max-width:620px){
    .container{width:100%!important;border-radius:0!important;}
    .px{padding-left:20px!important;padding-right:20px!important;}
    .stack{display:block!important;width:100%!important;padding-left:0!important;padding-right:0!important;}
    .h1{font-size:22px!important;}
    .btn a{display:block!important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background:#faf5f1;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#faf5f1;">${esc(opts.preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#faf5f1;">
<tr><td align="center" style="padding:24px 8px;">
  <table role="presentation" class="container" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:20px;overflow:hidden;">
    <tr><td align="center" style="background:${b.primary};padding:26px 24px;">
      <a href="${esc(b.siteUrl)}/" style="text-decoration:none;"><img src="${esc(b.logoUrl)}" alt="${esc(b.storeName)}" width="150" style="display:block;width:150px;max-width:150px;height:auto;border:0;color:#ffffff;font-family:${FONT};font-size:22px;font-weight:700;"></a>
    </td></tr>
    <tr><td class="px" style="padding:36px 40px 12px;font-family:${FONT};color:${INK};font-size:15px;line-height:1.6;">
${opts.body}
    </td></tr>
    <tr><td class="px" style="padding:20px 40px 32px;font-family:${FONT};">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${LINE};">
        <tr><td style="padding-top:20px;font-size:13px;line-height:1.7;color:${MUTED};text-align:center;">
          Dúvidas? Fale com a gente${help.length ? ':<br>' + help.join(' &nbsp;·&nbsp; ') : '.'}
        </td></tr>
      </table>
    </td></tr>
  </table>
  <table role="presentation" width="600" class="container" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;">
    <tr><td style="padding:16px 20px;font-family:${FONT};font-size:11px;line-height:1.6;color:#968a8d;text-align:center;">
      ${esc(b.legalFooter || b.storeName)}<br>Você recebeu este e-mail porque fez uma compra em <a href="${esc(b.siteUrl)}/" style="color:#968a8d;">${esc(b.siteUrl.replace(/^https?:\/\//, ''))}</a>.
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}

const h1 = (t: string) => `<h1 class="h1" style="margin:0 0 12px;font-size:26px;line-height:1.25;font-weight:700;color:${INK};">${t}</h1>`;
const p = (t: string, style = '') => `<p style="margin:0 0 16px;${style}">${t}</p>`;
const small = (t: string) => `<p style="margin:0 0 12px;font-size:13px;color:${MUTED};">${t}</p>`;
function button(b: Brand, href: string, label: string, color = b.primaryDark) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" class="btn" style="margin:8px 0 24px;"><tr><td align="center" style="border-radius:40px;background:${color};">
  <a href="${safeUrl(href)}" style="display:inline-block;padding:14px 34px;font-family:${FONT};font-size:14px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#ffffff;text-decoration:none;border-radius:40px;">${esc(label)}</a>
</td></tr></table>`;
}
function badge(b: Brand, text: string) {
  return `<p style="margin:0 0 12px;"><span style="display:inline-block;background:${SOFT};color:${b.primaryDark};font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;padding:6px 14px;border-radius:20px;">${text}</span></p>`;
}
function box(inner: string, bg = SOFT) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;background:${bg};border-radius:14px;"><tr><td style="padding:18px 20px;font-size:14px;line-height:1.6;">${inner}</td></tr></table>`;
}
const sectionTitle = (t: string) => `<p style="margin:24px 0 10px;font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${MUTED};">${t}</p>`;

function steps(b: Brand, current: 0 | 1 | 2 | 3) {
  const labels = ['Recebido', 'Pago', 'Enviado', 'Entregue'];
  const cells = labels.map((l, i) => {
    const on = i <= current;
    return `<td align="center" width="25%" style="padding:0 2px;">
      <div style="width:28px;height:28px;line-height:28px;border-radius:14px;margin:0 auto 6px;background:${on ? b.primaryDark : '#e7dfe1'};color:#ffffff;font-size:13px;font-weight:700;text-align:center;">${on ? '&#10003;' : i + 1}</div>
      <div style="font-size:11px;font-weight:${on ? 700 : 500};color:${on ? b.primaryDark : MUTED};">${l}</div></td>`;
  }).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;"><tr>${cells}</tr></table>`;
}

function itemsTable(b: Brand, items: EmailItem[]) {
  const rows = items.map(it => `<tr>
    <td width="64" valign="top" style="padding:10px 12px 10px 0;border-bottom:1px solid ${LINE};">
      ${it.imageUrl ? `<img src="${esc(abs(b, it.imageUrl))}" width="56" height="70" alt="" style="display:block;width:56px;height:70px;object-fit:cover;border-radius:8px;border:0;background:${SOFT};">` : `<div style="width:56px;height:70px;border-radius:8px;background:${SOFT};"></div>`}
    </td>
    <td valign="top" style="padding:10px 0;border-bottom:1px solid ${LINE};font-size:14px;line-height:1.45;">
      <div style="font-weight:600;color:${INK};">${esc(tidyTitle(it.title))}</div>
      ${it.variantTitle ? `<div style="font-size:12px;color:${MUTED};">${esc(it.variantTitle)}</div>` : ''}
      <div style="font-size:12px;color:${MUTED};">Qtd: ${it.quantity}</div>
    </td>
    <td valign="top" align="right" style="padding:10px 0 10px 12px;border-bottom:1px solid ${LINE};font-size:14px;font-weight:600;white-space:nowrap;">${brl(it.priceCents * it.quantity)}</td>
  </tr>`).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px;">${rows}</table>`;
}

function totals(b: Brand, o: EmailOrder) {
  const row = (l: string, v: string, strong = false) => `<tr><td style="padding:4px 0;font-size:${strong ? 16 : 14}px;color:${strong ? INK : MUTED};font-weight:${strong ? 700 : 400};">${l}</td><td align="right" style="padding:4px 0;font-size:${strong ? 16 : 14}px;font-weight:${strong ? 700 : 500};color:${strong ? b.primaryDark : INK};white-space:nowrap;">${v}</td></tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 8px;">
    ${row('Subtotal', brl(o.subtotalCents))}
    ${o.discountCents ? row(`Descontos${o.couponCode ? ` (cupom ${esc(o.couponCode)})` : ''}`, '−' + brl(o.discountCents)) : ''}
    ${row(`Frete${o.shipping ? ` (${esc(o.shipping.name)})` : ''}`, o.shippingCents ? brl(o.shippingCents) : 'Grátis')}
    ${row('Total', brl(o.totalCents), true)}
    ${o.paymentMethod === 'credit_card' && (o.paymentData.installments ?? 1) > 1 ? `<tr><td colspan="2" align="right" style="font-size:12px;color:${MUTED};">em ${o.paymentData.installments}x de ${brl(Math.round(o.totalCents / (o.paymentData.installments ?? 1)))} sem juros</td></tr>` : ''}
  </table>`;
}

function addressBlock(o: EmailOrder) {
  const a = o.shippingAddress;
  return `${esc(a.name || o.name)}<br>${esc(a.street)}, ${esc(a.number)}${a.complement ? ' – ' + esc(a.complement) : ''}<br>${esc(a.district)} – ${esc(a.city)}/${esc(a.state)}<br>CEP ${esc(a.cep.replace(/^(\d{5})(\d{3})$/, '$1-$2'))}`;
}

function summary(b: Brand, o: EmailOrder, items: EmailItem[]) {
  const pay = o.paymentMethod === 'credit_card' && o.paymentData.cardLast4
    ? `Cartão ${esc((o.paymentData.cardBrand || '').toUpperCase())} final ${esc(o.paymentData.cardLast4)}` : methodLabel(o.paymentMethod);
  return `${sectionTitle(`Pedido #${o.number}`)}${itemsTable(b, items)}${totals(b, o)}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:16px 0 8px;"><tr>
    <td class="stack" valign="top" width="50%" style="padding:0 8px 12px 0;font-size:13px;line-height:1.6;color:${INK};">
      <div style="font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${MUTED};margin-bottom:6px;">Entrega</div>${addressBlock(o)}
      ${o.shipping ? `<div style="margin-top:6px;color:${MUTED};">${esc(o.shipping.carrier)} ${esc(o.shipping.name)}${o.shipping.days ? ` · até ${o.shipping.days} dias úteis` : ''}</div>` : ''}
    </td>
    <td class="stack" valign="top" width="50%" style="padding:0 0 12px 8px;font-size:13px;line-height:1.6;color:${INK};">
      <div style="font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${MUTED};margin-bottom:6px;">Pagamento</div>${pay}
    </td>
  </tr></table>`;
}

function pixBlock(b: Brand, o: EmailOrder, orderLink: string, qrImageUrl: string | null) {
  const code = o.paymentData.pixQrCode;
  if (!code) return button(b, orderLink, 'Ver como pagar');
  const until = o.paymentData.pixExpiresAt ? timeBR(o.paymentData.pixExpiresAt) : null;
  return box(`
    <div style="text-align:center;">
      <div style="font-size:13px;color:${MUTED};">Valor do Pix</div>
      <div style="font-size:30px;line-height:1.2;font-weight:700;color:${b.primaryDark};">${brl(o.totalCents)}</div>
      ${until ? `<div style="font-size:13px;color:${INK};margin-top:4px;">Vale até <strong>${esc(until)}</strong></div>` : ''}
    </div>
    ${qrImageUrl ? `<div style="text-align:center;margin:16px 0 0;"><img src="${esc(qrImageUrl)}" width="180" height="180" alt="QR Code do Pix" style="display:inline-block;width:180px;height:180px;border:0;background:#fff;border-radius:8px;"></div>` : ''}
    <div style="font-size:12px;font-weight:700;color:${MUTED};margin:16px 0 6px;">Pix Copia e Cola</div>
    <div style="font-family:Menlo,Consolas,monospace;font-size:11px;line-height:1.5;word-break:break-all;background:#ffffff;border:1px dashed ${b.primary};border-radius:8px;padding:10px 12px;color:${INK};">${esc(code)}</div>
  `) + button(b, orderLink, 'Copiar o código e pagar')
    + small('<strong>Como pagar:</strong> abra o app do seu banco, escolha Pix, depois "Pix Copia e Cola", e cole o código. A confirmação chega em segundos.');
}

function boletoBlock(b: Brand, o: EmailOrder) {
  const d = o.paymentData;
  return box(`
    <div style="font-weight:700;font-size:15px;margin-bottom:6px;">Seu boleto está pronto</div>
    <div style="font-size:13px;color:${MUTED};margin-bottom:12px;">Pague até ${d.boletoExpiresAt ? `<strong>${esc(new Date(d.boletoExpiresAt).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }))}</strong>` : 'o vencimento'}. A confirmação pode levar até 3 dias úteis.</div>
    ${d.boletoBarcode ? `<div style="font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${MUTED};margin-bottom:6px;">Linha digitável</div>
    <div style="font-family:Menlo,Consolas,monospace;font-size:12px;line-height:1.5;word-break:break-all;background:#ffffff;border:1px dashed ${b.primary};border-radius:8px;padding:10px 12px;">${esc(d.boletoBarcode)}</div>` : ''}
  `) + (d.boletoUrl ? button(b, d.boletoUrl, 'Abrir boleto') : '');
}

const plain = (lines: (string | false | null | undefined)[]) => lines.filter(Boolean).join('\n');

/* ---------------- customer emails ---------------- */

export function orderReceivedEmail(b: Brand, o: EmailOrder, items: EmailItem[], links: { order: string; pixQr: string | null }): Rendered {
  const pending = o.paymentStatus !== 'approved';
  const pix = pending && o.paymentMethod === 'pix';
  const body = [
    badge(b, `Pedido #${o.number}`),
    h1(pix ? `${firstName(o.name)}, falta só o Pix` : `Recebemos seu pedido, ${firstName(o.name)}`),
    p(pending
      ? (pix ? 'Seu pedido está feito e as peças estão separadas para você. Pague o Pix abaixo para confirmar.'
        : o.paymentMethod === 'boleto' ? 'Assim que o boleto for compensado, começamos a preparar seu pedido e avisamos por aqui.'
          : 'Seu pagamento está em análise. Avisamos assim que for aprovado.')
      : 'Seu pagamento foi aprovado e já estamos preparando seu pedido.'),
    pix ? pixBlock(b, o, links.order, links.pixQr) : steps(b, pending ? 0 : 1),
    pending && o.paymentMethod === 'boleto' ? boletoBlock(b, o) : '',
    pix ? '' : button(b, links.order, 'Acompanhar pedido'),
    summary(b, o, items),
  ].join('\n');
  return {
    subject: pix ? `Seu Pix de ${brl(o.totalCents)} está pronto (pedido #${o.number})` : pending ? `Pedido #${o.number} recebido, aguardando pagamento` : `Pedido #${o.number} recebido`,
    html: layout(b, {
      title: `Pedido #${o.number}`, body,
      preheader: pix ? `${o.paymentData.pixExpiresAt ? `Vale até ${timeBR(o.paymentData.pixExpiresAt)}. ` : ''}Copie o código e pague no app do seu banco.` : pending ? 'Finalize o pagamento para confirmarmos seu pedido.' : 'Obrigada pela compra!',
    }),
    text: plain([`Recebemos seu pedido #${o.number}.`, pix && o.paymentData.pixQrCode ? `Pix Copia e Cola: ${o.paymentData.pixQrCode}` : null, o.paymentData.boletoUrl && pending ? `Boleto: ${o.paymentData.boletoUrl}` : null, `Total: ${brl(o.totalCents)}`, `Acompanhe: ${links.order}`]),
  };
}

/**
 * Pix made and not paid. Only true urgency: the hour is the real end of the code and `until` the real end of the one-click link.
 * Every one of them can cross with a payment, so all say what to do when it is already paid.
 */
export function pixReminderEmail(b: Brand, step: 'pix_soon' | 'pix_expired' | 'pix_day' | 'pix_last', o: EmailOrder, items: EmailItem[], links: { order: string; stop: string; until: Date }, coupon?: { code: string; percent: number; endsAt: Date; url: string; totalCents: number | null } | null): Rendered {
  const name = firstName(o.name), who = plainFirst(o.name);
  const first = tidyTitle(items[0]?.title ?? 'pedido'), more = items.length - 1;
  const what = more > 0 ? `${first} e mais ${more} ${more === 1 ? 'peça' : 'peças'}` : first;
  const ends = o.paymentData.pixExpiresAt ? timeBR(o.paymentData.pixExpiresAt) : null;
  const total = brl(o.totalCents);
  const off = coupon && (step === 'pix_day' || step === 'pix_last') ? coupon : null;
  const pay = off?.totalCents != null ? brl(off.totalCents) : null;
  const plainCopy = {
    pix_soon: {
      subject: ends ? `${who}, seu Pix vence às ${ends}` : `${who}, seu Pix está quase vencendo`, badge: 'Falta pouco', title: ends ? `Seu Pix vence às ${ends}` : 'Seu Pix está quase vencendo',
      text: `${name}, suas peças continuam separadas para você até o Pix vencer. É só copiar o código e pagar no app do banco.`, cta: `Pagar ${total}`, pre: `${what}: ainda dá tempo de garantir.`,
    },
    pix_expired: {
      subject: `${who}, seu Pix venceu. Quer gerar outro?`, badge: `Pedido #${o.number}`, title: 'Seu Pix venceu, mas dá para gerar outro',
      text: `Acontece, ${name}. Com um toque você gera um novo código, com o mesmo valor e sem preencher nada de novo.`, cta: 'Gerar novo Pix', pre: `Mesmo valor (${total}), sem preencher nada de novo.`,
    },
    pix_day: {
      subject: `${who}, ainda quer: ${first}?`.slice(0, 150), badge: `Pedido #${o.number}`, title: 'Suas escolhas ainda estão aqui',
      text: `${name}, seu pedido ficou sem pagamento. Se ainda quiser as peças, é só gerar um novo Pix: seus dados e o valor continuam os mesmos.`, cta: `Gerar Pix de ${total}`, pre: 'Seu pedido está salvo. É só gerar um novo Pix.',
    },
    pix_last: {
      subject: `Último lembrete do seu pedido #${o.number}`, badge: 'Último lembrete', title: `Seu pedido fica salvo até ${dayBR(links.until)}`,
      text: `${name}, este é o nosso último e-mail sobre este pedido. Depois do dia ${dayBR(links.until)} o link abaixo deixa de funcionar e seria preciso montar o carrinho de novo.`, cta: `Gerar Pix de ${total}`, pre: `O link do seu pedido vale até ${dayBR(links.until)}.`,
    },
  }[step];
  const c = !off ? plainCopy : step === 'pix_day' ? {
    subject: `${who}, você ganhou ${off.percent}% OFF no seu pedido`, badge: 'Só para você', title: `${off.percent}% de desconto para fechar seu pedido`,
    text: `${name}, suas escolhas ainda estão aqui e agora com desconto. Toque no botão: a compra abre com os seus dados preenchidos e o cupom aplicado.`,
    cta: pay ? `Pagar ${pay}` : `Usar meus ${off.percent}%`, pre: pay ? `De ${total} por ${pay}. Vale até ${dayBR(off.endsAt)}.` : `Seu cupom já está aplicado. Vale até ${dayBR(off.endsAt)}.`,
  } : {
    subject: `Último lembrete: ${off.percent}% OFF até ${dayBR(off.endsAt)}`, badge: 'Último lembrete', title: `Seu desconto de ${off.percent}% vale até ${dayBR(off.endsAt)}`,
    text: `${name}, este é o nosso último e-mail sobre este pedido. Toque no botão: a compra abre com os seus dados preenchidos e o cupom aplicado.`,
    cta: pay ? `Pagar ${pay}` : `Usar meus ${off.percent}%`, pre: pay ? `De ${total} por ${pay}, com seus dados já preenchidos.` : 'Seus dados e o cupom já estão preenchidos.',
  };
  const go = off ? off.url : links.order;
  const live = step === 'pix_soon';
  const wa = b.whatsapp ? `https://wa.me/${b.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(`Olá! Tenho uma dúvida sobre o pedido #${o.number}.`)}` : '';
  const body = [
    badge(b, c.badge), h1(esc(c.title)), p(c.text),
    live && o.paymentData.pixQrCode ? box(`<div style="font-size:12px;font-weight:700;color:${MUTED};margin:0 0 6px;">Pix Copia e Cola</div>
      <div style="font-family:Menlo,Consolas,monospace;font-size:11px;line-height:1.5;word-break:break-all;background:#ffffff;border:1px dashed ${b.primary};border-radius:8px;padding:10px 12px;color:${INK};">${esc(o.paymentData.pixQrCode)}</div>`) : '',
    off ? box(`<div style="text-align:center;">${pay ? `<div style="font-size:14px;color:${MUTED};"><span style="text-decoration:line-through;">${total}</span></div><div style="font-size:30px;font-weight:700;line-height:1.3;color:${b.primaryDark};">${pay}</div>` : `<div style="font-size:30px;font-weight:700;line-height:1.3;color:${b.primaryDark};">${off.percent}% OFF</div>`}
      <div style="font-size:13px;color:${INK};margin:4px 0 0;">Cupom <strong style="letter-spacing:1px;">${esc(off.code)}</strong>, já aplicado no botão</div><div style="font-size:12px;color:${MUTED};margin:4px 0 0;">Vale uma vez, até ${dayBR(off.endsAt)} às ${timeBR(off.endsAt)}. Não soma com outros descontos.</div></div>`) : '',
    button(b, go, c.cta),
    itemsTable(b, items), off ? '' : totals(b, o),
    live ? '' : small('As peças não ficam reservadas depois que o Pix vence: vale o estoque do momento.'),
    wa ? p(`<strong>Ficou com dúvida</strong> de tamanho, entrega ou pagamento? <a href="${esc(wa)}" style="color:${b.primaryDark};font-weight:600;">Fale com a gente no WhatsApp</a>.`, 'font-size:14px;') : '',
    small('<strong>Já pagou?</strong> Pode ignorar este e-mail. A confirmação chega sozinha.'),
    small(`Não quer mais lembretes deste pedido? <a href="${safeUrl(links.stop)}" style="color:${MUTED};">Parar lembretes</a>.`),
  ].join('\n');
  return {
    subject: c.subject, html: layout(b, { title: c.title, preheader: c.pre, body }),
    text: plain([c.title, `${what} · ${total}`, live && o.paymentData.pixQrCode && `Pix Copia e Cola: ${o.paymentData.pixQrCode}`, off && `Cupom ${off.code}: ${off.percent}% de desconto até ${dayBR(off.endsAt)}, já aplicado no link.`, `${c.cta}: ${go}`, 'Já pagou? Pode ignorar este e-mail.', `Parar lembretes: ${links.stop}`]),
  };
}

export function orderProcessingEmail(b: Brand, o: EmailOrder, items: EmailItem[], links: { order: string }): Rendered {
  const body = [
    badge(b, `Pedido #${o.number}`),
    h1('Estamos separando seu pedido'),
    p(`Oi, ${firstName(o.name)}! Suas peças estão sendo separadas e embaladas. Avisamos por aqui assim que o pedido for enviado.`),
    steps(b, 1),
    button(b, links.order, 'Acompanhar pedido'),
    summary(b, o, items),
  ].join('\n');
  return {
    subject: `Estamos separando seu pedido #${o.number}`,
    html: layout(b, { title: 'Pedido em separação', preheader: 'Avisamos por aqui assim que ele for enviado.', body }),
    text: plain([`Estamos separando seu pedido #${o.number}.`, `Acompanhe: ${links.order}`]),
  };
}

export function paymentApprovedEmail(b: Brand, o: EmailOrder, items: EmailItem[], links: { order: string }): Rendered {
  const body = [
    badge(b, 'Pagamento aprovado'),
    h1(`Pagamento aprovado, ${firstName(o.name)}`),
    p(`Obrigada pela compra! Seu pedido <strong>#${o.number}</strong> já está sendo preparado. Quando ele for enviado, você recebe o código de rastreio por aqui.`),
    steps(b, 1),
    button(b, links.order, 'Acompanhar pedido'),
    summary(b, o, items),
  ].join('\n');
  return {
    subject: `Pagamento aprovado: pedido #${o.number}`,
    html: layout(b, { title: 'Pagamento aprovado', preheader: 'Já estamos preparando seu pedido.', body }),
    text: plain([`Pagamento aprovado! Pedido #${o.number}.`, `Total: ${brl(o.totalCents)}`, `Acompanhe: ${links.order}`]),
  };
}

export function orderShippedEmail(b: Brand, o: EmailOrder, items: EmailItem[], links: { order: string; track?: string }): Rendered {
  const body = [
    badge(b, 'A caminho'),
    h1('Seu pedido está a caminho'),
    p(`Oi, ${firstName(o.name)}! O pedido <strong>#${o.number}</strong> foi enviado${o.shipping ? ` por <strong>${esc(o.shipping.carrier)} ${esc(o.shipping.name)}</strong>` : ''}.`),
    steps(b, 2),
    o.trackingCode ? box(`<div style="font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${MUTED};margin-bottom:4px;">Código de rastreio</div><div style="font-family:Menlo,Consolas,monospace;font-size:18px;font-weight:700;letter-spacing:1px;">${esc(o.trackingCode)}</div>`) : '',
    button(b, links.track || o.trackingUrl || links.order, 'Rastrear pedido'),
    o.trackingUrl && links.track ? small(`Se preferir, acompanhe direto no site da transportadora: <a href="${safeUrl(o.trackingUrl)}" style="color:${b.primaryDark};font-weight:600;">rastrear ${esc(o.trackingCode ?? '')}</a>.`) : '',
    small('O rastreio pode levar até 24 horas para mostrar a primeira movimentação.'),
    summary(b, o, items),
  ].join('\n');
  return {
    subject: `Pedido #${o.number} enviado${o.trackingCode ? `: rastreio ${o.trackingCode}` : ''}`,
    html: layout(b, { title: 'Pedido enviado', preheader: o.trackingCode ? `Código de rastreio: ${o.trackingCode}` : 'Seu pedido está a caminho!', body }),
    text: plain([`Seu pedido #${o.number} foi enviado.`, o.trackingCode && `Rastreio: ${o.trackingCode}`, `Acompanhe: ${links.track || o.trackingUrl || links.order}`, o.trackingUrl && links.track && `Transportadora: ${o.trackingUrl}`]),
  };
}

export function orderDeliveredEmail(b: Brand, o: EmailOrder, items: EmailItem[], links: { order: string; review: string }, reminder = false): Rendered {
  const body = [
    badge(b, reminder ? 'Sua opinião importa' : 'Entregue'),
    h1(reminder ? `O que achou da sua compra, ${firstName(o.name)}?` : 'Seu pedido chegou'),
    p(reminder
      ? `Faz alguns dias que o pedido <strong>#${o.number}</strong> chegou. Conta pra gente o que você achou? Sua avaliação ajuda outras clientes a escolher.`
      : `Oi, ${firstName(o.name)}! O pedido <strong>#${o.number}</strong> foi entregue. Esperamos que você ame cada peça!`),
    reminder ? '' : steps(b, 3),
    box(`<div style="font-weight:700;font-size:15px;margin-bottom:4px;">Avalie sua compra</div><div style="font-size:13px;color:${MUTED};">Leva menos de 1 minuto. Pode mandar foto usando a peça!</div>`),
    button(b, links.review, 'Avaliar minha compra', b.primaryDark),
    itemsTable(b, items),
    small(`Algum problema com a entrega ou quer trocar? Responda este e-mail ou chame no WhatsApp.`),
  ].join('\n');
  return {
    subject: reminder ? `Conta pra gente: o que achou do pedido #${o.number}?` : `Pedido #${o.number} entregue. Conta o que achou?`,
    html: layout(b, { title: reminder ? 'Avalie sua compra' : 'Pedido entregue', preheader: 'Conta pra gente o que você achou!', body }),
    text: plain([reminder ? `O que achou do pedido #${o.number}?` : `Seu pedido #${o.number} foi entregue!`, `Avalie: ${links.review}`]),
  };
}

export function orderCancelledEmail(b: Brand, o: EmailOrder, items: EmailItem[], links: { order: string; store: string }, opts: { reason?: string; refunded?: boolean; expired?: boolean }): Rendered {
  const why = opts.expired ? 'O prazo para pagamento terminou e não identificamos o pagamento, então o pedido foi cancelado automaticamente.'
    : `Seu pedido foi cancelado.${opts.reason ? ` Motivo: ${esc(opts.reason)}` : ''}`;
  const body = [
    badge(b, opts.refunded ? 'Estornado' : 'Cancelado'),
    h1(`Pedido #${o.number} cancelado`),
    p(`Oi, ${firstName(o.name)}. ${why}`),
    opts.refunded ? box(`<strong>Estorno de ${brl(o.totalCents)} solicitado.</strong><br><span style="font-size:13px;color:${MUTED};">${o.paymentMethod === 'credit_card' ? 'O valor volta para o seu cartão em até 2 faturas, conforme a operadora.' : 'O valor volta para a conta de origem em até 2 dias úteis.'}</span>`) : '',
    opts.expired ? p('Ainda quer as peças? É só fazer o pedido de novo, enquanto houver estoque.') : '',
    button(b, links.store, 'Voltar à loja'),
    itemsTable(b, items),
  ].join('\n');
  return {
    subject: opts.refunded ? `Pedido #${o.number} cancelado e estornado` : `Pedido #${o.number} cancelado`,
    html: layout(b, { title: 'Pedido cancelado', preheader: opts.refunded ? 'Seu estorno foi solicitado.' : 'Seu pedido foi cancelado.', body }),
    text: plain([`Pedido #${o.number} cancelado.`, opts.reason && !opts.expired && `Motivo: ${opts.reason}`, opts.refunded && `Estorno de ${brl(o.totalCents)} solicitado.`, `Detalhes: ${links.order}`]),
  };
}

/* ---------------- cart reminder / back in stock ---------------- */

export function cartReminderEmail(b: Brand, c: { name: string; items: EmailItem[]; subtotalCents: number }, links: { cart: string }): Rendered {
  const body = [
    badge(b, 'Seu carrinho'),
    h1(`${firstName(c.name)}, suas peças ainda estão aqui`),
    p('Você começou uma compra e não terminou. Guardamos os produtos para você continuar de onde parou, sem procurar tudo de novo.'),
    itemsTable(b, c.items),
    p(`Total das peças: <strong>${brl(c.subtotalCents)}</strong>`),
    button(b, links.cart, 'Continuar minha compra'),
    small('As peças não ficam reservadas: valem o preço e o estoque do momento da compra.'),
    small('Você recebeu este e-mail porque pediu para receber novidades da loja. É um lembrete só, não vamos mandar outro sobre este carrinho. Para não receber mais e-mails, responda "sair".'),
  ].join('\n');
  return {
    subject: 'Você esqueceu algo no carrinho',
    html: layout(b, { title: 'Seu carrinho', preheader: 'Continue de onde parou, em 1 clique.', body }),
    text: plain([`Suas peças ainda estão aqui (${brl(c.subtotalCents)}).`, `Continuar: ${links.cart}`]),
  };
}

export function backInStockEmail(b: Brand, item: EmailItem, links: { product: string }): Rendered {
  const name = item.variantTitle ? `${item.title} (${item.variantTitle})` : item.title;
  const body = [
    badge(b, 'Chegou!'),
    h1('A peça que você queria voltou'),
    p(`<strong>${esc(name)}</strong> está disponível de novo.`),
    itemsTable(b, [item]),
    button(b, links.product, 'Ver a peça'),
    small('Você pediu este aviso na página do produto. Não vamos usar seu e-mail para outra coisa.'),
  ].join('\n');
  return {
    subject: `Voltou: ${item.title}`.slice(0, 150),
    html: layout(b, { title: 'Voltou ao estoque', preheader: `${name} está disponível de novo.`, body }),
    text: plain([`${name} está disponível de novo.`, `Ver: ${links.product}`]),
  };
}

/* ---------------- admin emails ---------------- */

export function adminNewOrderEmail(b: Brand, o: EmailOrder, items: EmailItem[], links: { admin: string }): Rendered {
  const body = [
    badge(b, `Pedido #${o.number} pago`),
    h1(`Venda nova: ${brl(o.totalCents)}`),
    p(`<strong>${esc(o.name)}</strong> · <a href="mailto:${esc(o.email)}">${esc(o.email)}</a>${o.phone ? ` · ${esc(o.phone)}` : ''}<br>
      Pagamento: ${methodLabel(o.paymentMethod)}${o.paymentMethod === 'credit_card' && o.paymentData.installments ? ` em ${o.paymentData.installments}x` : ''} · Feito em ${esc(dateBR(o.createdAt))}`),
    o.customerNote ? box(`<strong>Observação da cliente:</strong><br>${esc(o.customerNote)}`, '#fff7e6') : '',
    button(b, links.admin, 'Abrir no admin'),
    summary(b, o, items),
  ].join('\n');
  return {
    subject: `Venda nova: ${brl(o.totalCents)} no ${methodLabel(o.paymentMethod)} (pedido #${o.number})`,
    html: layout(b, { title: `Novo pedido #${o.number}`, preheader: `${o.name} · ${brl(o.totalCents)}`, body }),
    text: plain([`Novo pedido #${o.number}`, `${o.name} <${o.email}>`, `Total: ${brl(o.totalCents)}`, links.admin]),
  };
}

export function contactEmail(b: Brand, m: { name: string; email: string; phone?: string | null; message: string }): Rendered {
  const body = [
    badge(b, 'Formulário de contato'),
    h1(`Nova mensagem de ${esc(m.name)}`),
    box(`<div style="white-space:pre-wrap;">${esc(m.message)}</div>`),
    p(`<strong>E-mail:</strong> <a href="mailto:${esc(m.email)}">${esc(m.email)}</a>${m.phone ? `<br><strong>Telefone:</strong> ${esc(m.phone)}` : ''}`),
    m.phone ? button(b, `https://wa.me/55${String(m.phone).replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')}`, 'Responder no WhatsApp') : '',
    small('Responda este e-mail para falar direto com a cliente.'),
  ].join('\n');
  return {
    subject: `Contato pelo site: ${m.name}`.slice(0, 150),
    html: layout(b, { title: 'Nova mensagem de contato', preheader: m.message.slice(0, 90), body }),
    text: plain([`Contato de ${m.name} <${m.email}>`, m.phone && `Telefone: ${m.phone}`, '', m.message]),
  };
}

/** Live chat: the store answered while she was away. */
export function chatReplyEmail(b: Brand, m: { name: string; agent: string; message: string }, link: string, label: string): Rendered {
  const body = [
    h1(`${esc(m.agent)} respondeu você`),
    p(`Oi, ${firstName(m.name)}! Chegou uma resposta do atendimento da ${esc(b.storeName)}:`),
    box(`<div style="white-space:pre-wrap;">${esc(m.message)}</div>`),
    button(b, link, label),
    small('Para continuar a conversa, abra a loja no mesmo aparelho em que você escreveu.'),
  ].join('\n');
  return {
    subject: `${m.agent} respondeu sua mensagem | ${b.storeName}`.slice(0, 150),
    html: layout(b, { title: 'Resposta do atendimento', preheader: m.message.slice(0, 90), body }),
    text: plain([`${m.agent} respondeu você:`, '', m.message, '', `${label}: ${link}`]),
  };
}

/** Live chat: message received with nobody online. */
export function chatAdminEmail(b: Brand, m: { name: string; contact: string | null; message: string }, link: string): Rendered {
  const body = [
    h1(`${esc(m.name)} está esperando no chat`),
    box(`<div style="white-space:pre-wrap;">${esc(m.message)}</div>`),
    m.contact ? p(`<strong>Contato:</strong> ${esc(m.contact)}`) : '',
    button(b, link, 'Responder no painel'),
    small('Você recebeu este e-mail porque ninguém estava atendendo.'),
  ].join('\n');
  return {
    subject: `Mensagem no chat: ${m.name}`.slice(0, 150),
    html: layout(b, { title: 'Mensagem no chat', preheader: m.message.slice(0, 90), body }),
    text: plain([`${m.name} escreveu no chat:`, '', m.message, m.contact && `Contato: ${m.contact}`, link]),
  };
}

/** Exchange/return request -> store. */
export function exchangeAdminEmail(b: Brand, x: { kindLabel: string; name: string; number: number; items: string[]; message: string | null }, link: string): Rendered {
  const title = `${x.kindLabel}: pedido #${x.number}`;
  const body = [
    h1(title),
    p(`<strong>${esc(x.name)}</strong> pediu ${x.kindLabel === 'Troca' ? 'uma troca' : x.kindLabel === 'Devolução' ? 'para devolver' : 'ajuda com uma peça com defeito'}.`),
    p(x.items.map(i => `• ${esc(i)}`).join('<br>')),
    x.message ? box(`<div style="white-space:pre-wrap;">${esc(x.message)}</div>`) : '',
    button(b, link, 'Responder no painel'),
  ].join('\n');
  return { subject: title, html: layout(b, { title, preheader: x.items.join(', ').slice(0, 90), body }), text: plain([title, x.name, ...x.items, x.message, link]) };
}

/** Panel: someone entered from a browser and address never seen before. */
export function newLoginEmail(b: Brand, d: { name: string; device: string; ip: string; at: Date }): Rendered {
  const when = d.at.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'long', timeStyle: 'short' });
  const body = [
    h1('Novo acesso ao painel'),
    p(`Oi, ${esc(d.name)}! Alguém entrou no painel da ${esc(b.storeName)} com o seu acesso, de um aparelho que a gente ainda não conhecia.`),
    box(`<p style="margin:0;line-height:1.7;"><b>Quando:</b> ${esc(when)}<br><b>Aparelho:</b> ${esc(d.device)}<br><b>Endereço (IP):</b> ${esc(d.ip)}</p>`),
    p('<b>Foi você?</b> Então está tudo certo, não precisa fazer nada.'),
    p('<b>Não foi você?</b> Entre no painel, abra <b>Minha conta</b>, troque a senha (isso desconecta todo mundo) e ligue a proteção em duas etapas.'),
  ].join('\n');
  return {
    subject: `Novo acesso ao painel da ${b.storeName}`,
    html: layout(b, { title: 'Novo acesso ao painel', preheader: `${d.device}, ${when}`, body }),
    text: plain(['Novo acesso ao painel', `${when} · ${d.device} · ${d.ip}`, 'Se não foi você, troque a senha em Minha conta e ligue a proteção em duas etapas.']),
  };
}

/** Panel: many wrong passwords for this account. */
export function attackEmail(b: Brand, d: { name: string }): Rendered {
  const body = [
    h1('Estão tentando adivinhar a sua senha'),
    p(`Oi, ${esc(d.name)}! Alguém errou a senha do seu acesso ao painel da ${esc(b.storeName)} muitas vezes seguidas. A loja já bloqueou essas tentativas.`),
    p('<b>Se foi você</b> que esqueceu a senha, espere 15 minutos e tente de novo.'),
    p('<b>Se não foi você</b>, ninguém entrou. Para ficar mais segura, use uma senha comprida que você não usa em nenhum outro site e ligue a proteção em duas etapas em <b>Minha conta</b>.'),
  ].join('\n');
  return {
    subject: `Tentativas de entrar no painel da ${b.storeName}`,
    html: layout(b, { title: 'Tentativas de entrar no painel', preheader: 'A loja já bloqueou.', body }),
    text: plain(['Estão tentando adivinhar a sua senha. A loja já bloqueou as tentativas.', 'Se não foi você, troque a senha e ligue a proteção em duas etapas em Minha conta.']),
  };
}

/** "Minha conta": code to log in. */
export function loginCodeEmail(b: Brand, code: string, minutes: number): Rendered {
  const body = [
    h1('Seu código para entrar'),
    p(`Use este código na ${esc(b.storeName)}. Ele vale por ${minutes} minutos.`),
    box(`<p style="margin:0;text-align:center;font-size:34px;font-weight:700;letter-spacing:10px;color:${INK};">${esc(code)}</p>`),
    small('Não pediu este código? Pode ignorar este e-mail. Nunca passe o código para ninguém, nem para a loja.'),
  ].join('\n');
  return {
    subject: `${code} é o seu código da ${b.storeName}`,
    html: layout(b, { title: 'Seu código para entrar', preheader: `Vale por ${minutes} minutos`, body }),
    text: plain([`Seu código para entrar na ${b.storeName}: ${code}`, `Vale por ${minutes} minutos.`]),
  };
}

const EXCHANGE_TITLE = { requested: 'Recebemos o seu pedido de troca', approved: 'Pode mandar a peça', received: 'Sua peça chegou aqui', done: 'Tudo resolvido', refused: 'Sobre o seu pedido de troca', cancelled: 'Pedido de troca cancelado' } as const;
/** Exchange/return: one e-mail per step. */
export function exchangeEmail(b: Brand, x: { status: keyof typeof EXCHANGE_TITLE; kindLabel: string; name: string; number: number; items: string[]; reply: string | null; postingCode: string | null }, link: string): Rendered {
  const text = {
    requested: 'Vamos olhar e responder em breve. Não mande a peça ainda: primeiro a gente te passa o código dos Correios.',
    approved: 'Seu pedido foi aprovado. Embale a peça com a etiqueta e siga as instruções abaixo.',
    received: 'Recebemos a peça e estamos conferindo. Já já damos o próximo passo.',
    done: 'Finalizamos o seu pedido de troca ou devolução. Obrigada pela paciência!',
    refused: 'Analisamos o seu pedido e, desta vez, não foi possível aprovar.',
    cancelled: 'Seu pedido foi cancelado.',
  }[x.status];
  const title = x.kindLabel === 'Devolução' && x.status === 'requested' ? 'Recebemos o seu pedido de devolução' : EXCHANGE_TITLE[x.status];
  const body = [
    badge(b, `${x.kindLabel} · Pedido #${x.number}`),
    h1(title),
    p(`Oi, ${firstName(x.name)}! ${text}`),
    x.postingCode ? box(`<p style="margin:0 0 6px;">Código de postagem dos Correios</p><p style="margin:0;font-size:24px;font-weight:700;letter-spacing:2px;">${esc(x.postingCode)}</p>`) : '',
    x.reply ? box(`<div style="white-space:pre-wrap;">${esc(x.reply)}</div>`) : '',
    p(x.items.map(i => `• ${esc(i)}`).join('<br>')),
    button(b, link, 'Ver andamento'),
  ].join('\n');
  return {
    subject: `${title} | Pedido #${x.number}`,
    html: layout(b, { title, preheader: text.slice(0, 90), body }),
    text: plain([title, text, x.postingCode && `Código de postagem: ${x.postingCode}`, x.reply, ...x.items, link]),
  };
}
