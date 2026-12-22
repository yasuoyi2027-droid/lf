import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Mercado Pago webhook signature (header x-signature: "ts=<ts>,v1=<hex hmac>").
 * Manifest: "id:<data.id>;request-id:<x-request-id>;ts:<ts>;" (parts whose value is missing are omitted),
 * HMAC-SHA256 with the webhook secret (Suas integrações > Webhooks > Assinatura secreta).
 */
export function buildManifest(dataId: string | null, requestId: string | null, ts: string): string {
  let m = '';
  if (dataId) m += `id:${/^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId};`;
  if (requestId) m += `request-id:${requestId};`;
  m += `ts:${ts};`;
  return m;
}

export function parseSignatureHeader(h: string | null): { ts: string; v1: string } | null {
  if (!h) return null;
  let ts = '', v1 = '';
  for (const part of h.split(',')) {
    const [k, v] = part.split('=').map(s => s?.trim());
    if (k === 'ts') ts = v ?? '';
    if (k === 'v1') v1 = v ?? '';
  }
  return ts && v1 ? { ts, v1 } : null;
}

export function verifyMpSignature(opts: { xSignature: string | null; xRequestId: string | null; dataId: string | null; secret: string | undefined; maxAgeSeconds?: number; now?: number }): boolean {
  if (!opts.secret) return false;
  const sig = parseSignatureHeader(opts.xSignature);
  if (!sig || !/^[0-9a-f]{64}$/i.test(sig.v1)) return false;
  // replay protection: ts is in ms (MP sends ms); tolerate seconds too
  if (opts.maxAgeSeconds) {
    const tsNum = Number(sig.ts);
    const tsMs = tsNum > 1e12 ? tsNum : tsNum * 1000;
    if (!Number.isFinite(tsMs) || Math.abs((opts.now ?? Date.now()) - tsMs) > opts.maxAgeSeconds * 1000) return false;
  }
  const expected = createHmac('sha256', opts.secret).update(buildManifest(opts.dataId, opts.xRequestId, sig.ts)).digest('hex');
  const a = Buffer.from(expected, 'hex'), b = Buffer.from(sig.v1.toLowerCase(), 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
