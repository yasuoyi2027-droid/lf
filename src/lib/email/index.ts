import 'server-only';
// Transactional email (Resend). OWNER: checkout agent.
// Credentials from /admin > Integrações > Resend (env fallback RESEND_API_KEY / EMAIL_FROM / EMAIL_ADMIN).
// Without an API key, emails are logged to the console instead of sent (dev). Never throws.
import { Resend } from 'resend';
import { getSettings } from '@/lib/settings';
import { loadIntegration } from '@/lib/integrations/config';
import { absoluteUrl, siteUrl } from '@/lib/checkout/site';
import { contactEmail, type Brand } from './templates';
import { cleanError, queueAlert } from '@/lib/alerts';
import { senderOf } from './sender';
import { onVercel } from '@/lib/env';

let client: { key: string; c: Resend } | null = null;
const resend = (key: string) => {
  if (client?.key !== key) client = { key, c: new Resend(key) };
  return client.c;
};

export type SendResult = { id: string | null; ok: boolean; logged?: boolean; error?: string };

const mask = (email: string) => email.replace(/^(.{2}).*(@.*)$/, '$1***$2');

/** Like sendEmail, but tells whether it worked (used to record order_events). */
type Mail = { to: string; subject: string; html: string; replyTo?: string; text?: string;
  /** ISO time: Resend keeps it and sends it then (see cancelScheduledEmail) */
  scheduledAt?: string;
  /** adds the "cancel" button of Gmail/Apple Mail */
  unsubscribeUrl?: string };
export async function sendEmailResult(opts: Mail): Promise<SendResult> {
  try {
    if (!opts.to || !/@/.test(opts.to)) return { id: null, ok: false, error: 'destinatário inválido' };
    const cfg = await loadIntegration('resend');
    if (!cfg.configured) {
      // no Resend key: log instead of sending. Outside production the plain-text version (with the links) is printed so
      // the flow can be followed locally; in production only the masked recipient and the subject (no personal data).
      const prod = onVercel() || (process.env.NODE_ENV === 'production' && process.env.ALLOW_SIMULATED_PAYMENTS !== 'true');
      console.warn(`[email:não enviado] Resend não configurado (Admin > Integrações > Resend). para=${prod ? mask(opts.to) : opts.to} assunto="${opts.subject}"${!prod && opts.text ? `\n${opts.text}` : ''}`);
      return { id: null, ok: true, logged: true };
    }
    const from = senderOf(cfg.values.from, (await getSettings()).store.name, siteUrl());
    const { data, error } = await resend(cfg.values.apiKey).emails.send({
      from, to: opts.to, subject: opts.subject, html: opts.html, text: opts.text, replyTo: opts.replyTo, scheduledAt: opts.scheduledAt,
      ...(opts.unsubscribeUrl ? { headers: { 'List-Unsubscribe': `<${opts.unsubscribeUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } } : {}),
    });
    if (error) {
      console.error(`[email] falha para ${mask(opts.to)} "${opts.subject}": ${error.message}`);
      queueAlert({ title: '🟠 Os e-mails não estão saindo', lines: [`O Resend recusou: ${cleanError(error.message)}`], key: 'email', every: 3 * 3600, path: '/admin/integracoes/?abrir=resend' });
      return { id: null, ok: false, error: error.message };
    }
    return { id: data?.id ?? null, ok: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`[email] erro para ${mask(opts.to)} "${opts.subject}": ${msg}`);
    return { id: null, ok: false, error: msg };
  }
}

/** Takes back an e-mail that has not left yet. Resend needs a moment to register a new one: tries again. */
export async function cancelScheduledEmail(id: string): Promise<boolean> {
  const cfg = await loadIntegration('resend');
  if (!cfg.configured) return false;
  for (let i = 0; i < 4; i++) {
    if (i) await new Promise(r => setTimeout(r, 2000));
    try {
      const { error } = await resend(cfg.values.apiKey).emails.cancel(id);
      if (!error) return true;
      if (i === 3) console.warn('[email] cancelar lembrete', id, error.message);
    } catch (e) { if (i === 3) console.warn('[email] cancelar lembrete', id, e instanceof Error ? e.message : e); }
  }
  return false;
}

export async function sendEmail(opts: { to: string; subject: string; html: string; replyTo?: string; text?: string }): Promise<{ id: string | null }> {
  const r = await sendEmailResult(opts);
  return { id: r.id };
}

export async function getBrand(): Promise<Brand> {
  const s = await getSettings();
  return {
    storeName: s.store.name, logoUrl: absoluteUrl(s.store.logoUrl || '/brand/zalie-logo.png'), siteUrl: siteUrl(),
    primary: s.theme.primary || '#7a2e3f', primaryDark: s.theme.primaryDark || '#5a1f2d',
    contactEmail: s.contact.email, whatsapp: s.contact.whatsapp, whatsappDisplay: s.contact.whatsappDisplay, instagram: s.contact.instagram,
    legalFooter: s.store.legalFooter,
  };
}

export async function adminEmail(): Promise<string> {
  return (await loadIntegration('resend')).values.adminEmail || (await getSettings()).contact.email;
}

/** Contact form -> store owner (Resend "adminEmail" / EMAIL_ADMIN, else settings.contact.email). Used by the storefront contact page. */
export async function sendContactNotification(msg: { name: string; email: string; phone?: string | null; message: string }): Promise<void> {
  try {
    const to = await adminEmail();
    if (!to) { console.warn('[email] contato sem destinatário: defina o e-mail de avisos em Integrações > Resend ou o e-mail de contato nas configurações'); return; }
    const t = contactEmail(await getBrand(), msg);
    await sendEmailResult({ to, subject: t.subject, html: t.html, text: t.text, replyTo: /^[^\s@]+@[^\s@]+$/.test(msg.email) ? msg.email : undefined });
  } catch (e) {
    console.error('[email] contato:', e instanceof Error ? e.message : e);
  }
}
