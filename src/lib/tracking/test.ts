import 'server-only';
import { loadTrackingConfig } from './config';
import { readBrowserContext } from './context';
import { sendGoogle, validateGoogle } from './google';
import { appendDeliveries } from './log';
import { checkMeta, sendMeta } from './meta';
import { sendTiktok } from './tiktok';
import type { Platform, SendResult, ServerEvent } from './types';

export type TestOutcome = { ok: boolean | null; message: string };

async function testEvent(event: ServerEvent['event']): Promise<ServerEvent> {
  const ctx = await readBrowserContext().catch(() => ({}));
  return {
    event, eventId: `test_${Date.now().toString(36)}`, eventTime: Math.floor(Date.now() / 1000),
    data: event === 'PageView' ? {} : { valueCents: 100, currency: 'BRL', items: [{ id: 'teste', name: 'Produto de teste', priceCents: 100, quantity: 1 }] },
    ctx: { ...ctx, consent: 'accepted', eventSourceUrl: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000/' },
  };
}

async function logTest(platform: Platform, e: ServerEvent, r: SendResult) {
  if (r.skipped) return;
  await appendDeliveries([{ platform, delivery: { at: new Date().toISOString(), event: e.event, eventId: e.eventId, ok: r.ok, message: r.message, status: r.status, attempts: r.attempts, test: true } }]);
}

/**
 * "Testar conexão" (mode 'check': nothing reaches the reports) and "Enviar evento de teste" (mode 'event': goes to the
 * Test Events screen of Meta/TikTok with the test code, or to GA4 DebugView).
 */
export async function testTracking(platform: Platform, mode: 'check' | 'event'): Promise<TestOutcome> {
  const cfg = await loadTrackingConfig();
  if (platform === 'meta') {
    const c = cfg.meta;
    if (!c) return { ok: false, message: 'Cole o ID do Pixel primeiro.' };
    if (!c.accessToken) return mode === 'check' ? { ok: true, message: 'Pixel salvo: o navegador já envia. Cole o token da API de Conversões para não perder vendas.' } : { ok: false, message: 'Para enviar pelo servidor, cole o token da API de Conversões.' };
    if (mode === 'check' && !c.testEventCode) return checkMeta(c);
    if (!c.testEventCode) return { ok: false, message: 'Cole o "Código de teste" (Gerenciador de Eventos > Testar eventos) e clique de novo. Assim o teste não entra nos seus relatórios.' };
    const e = await testEvent('PageView');
    const r = await sendMeta(c, [e], { testCode: c.testEventCode });
    await logTest('meta', e, r);
    return { ok: r.ok, message: r.ok ? 'Evento de teste enviado! Abra o Gerenciador de Eventos > Testar eventos: ele aparece em até 1 minuto.' : r.message };
  }
  if (platform === 'tiktok') {
    const c = cfg.tiktok;
    if (!c) return { ok: false, message: 'Cole o código do Pixel primeiro.' };
    if (!c.accessToken) return mode === 'check' ? { ok: true, message: 'Pixel salvo: o navegador já envia. Cole o token da Events API para não perder vendas.' } : { ok: false, message: 'Para enviar pelo servidor, cole o token da Events API.' };
    if (!c.testEventCode) {
      return mode === 'check'
        ? { ok: null, message: 'Token salvo. Para confirmar que funciona, cole o "Código de teste" e clique em "Enviar evento de teste".' }
        : { ok: false, message: 'Cole o "Código de teste" (Eventos > seu pixel > Testar eventos) e clique de novo.' };
    }
    const e = await testEvent('ViewContent');
    const r = await sendTiktok(c, [e], { testCode: c.testEventCode });
    await logTest('tiktok', e, r);
    return { ok: r.ok, message: r.ok ? 'Evento de teste enviado! Abra Eventos > seu pixel > Testar eventos no TikTok.' : r.message };
  }
  const c = cfg.google;
  if (!c) return { ok: false, message: 'Cole o ID da métrica do GA4 (G-…) primeiro.' };
  if (!c.apiSecret) return mode === 'check' ? { ok: true, message: 'ID salvo: o navegador já envia. Cole a chave secreta da API para as compras de Pix e boleto chegarem.' } : { ok: false, message: 'Para enviar pelo servidor, crie e cole a chave secreta da API.' };
  const e = await testEvent('PageView');
  const v = await validateGoogle(c, e);
  if (!v.ok || mode === 'check') return { ok: v.ok, message: v.ok ? 'Chave salva e formato aceito pelo Google.' : v.message };
  const r = await sendGoogle(c, [e], { debug: true, name: 'lf_teste' });
  await logTest('google', e, r);
  return { ok: r.ok, message: r.ok ? 'Evento "lf_teste" enviado! Veja em Google Analytics > Administrador > DebugView.' : r.message };
}
