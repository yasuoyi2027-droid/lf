'use server';
import { z } from 'zod';
import { db, schema } from '@/lib/db';
import { inArray, sql } from 'drizzle-orm';
import { saveIntegration } from '@/lib/integrations';
import { INTEGRATION_FIELDS } from '@/lib/integrations/catalog';
import { adminAction, fail } from '@/lib/admin/action';
import { testTracking } from '@/lib/tracking/test';
import { TRACK_LOG_KEY, TRACK_OPTIONS_KEY, type Platform, type TrackingOptions } from '@/lib/tracking/types';

const owner = { owner: true } as const;
const P = z.enum(['meta', 'tiktok', 'google']);

const FORMATS: Record<string, { re: RegExp; msg: string }> = {
  'meta.pixelId': { re: /^\d{10,20}$/, msg: 'O ID do Pixel da Meta tem só números (15 ou 16 dígitos).' },
  'tiktok.pixelCode': { re: /^[A-Z0-9]{10,30}$/, msg: 'O código do Pixel do TikTok tem letras maiúsculas e números (ex.: C4ABCDEFGH12345).' },
  'google.ga4Id': { re: /^G-[A-Z0-9]{4,20}$/, msg: 'O ID do GA4 começa com G- (ex.: G-AB12CD34EF).' },
  'google.adsId': { re: /^AW-\d{6,15}$/, msg: 'O ID do Google Ads começa com AW- e depois números.' },
  'google.adsPurchaseLabel': { re: /^[A-Za-z0-9_-]{4,64}$/, msg: 'O rótulo da conversão tem só letras, números, - e _.' },
};

/** Saves the pasted ids/tokens (blank secret = keep), switches the platform on and checks the connection. */
export async function saveTrackingAction(platform: Platform, input: { values: Record<string, string>; clear?: string[] }) {
  return adminAction(async () => {
    const id = P.parse(platform);
    const data = z.object({ values: z.record(z.string(), z.string().max(1000)), clear: z.array(z.string()).max(10).default([]) }).parse(input);
    const patch: Record<string, string | undefined> = {};
    for (const f of INTEGRATION_FIELDS[id].fields) {
      if (data.clear.includes(f.key)) { patch[f.key] = ''; continue; }
      const raw = data.values[f.key];
      if (raw === undefined) continue;
      let v = raw.trim();
      if (f.key === 'ga4Id' || f.key === 'adsId' || f.key === 'pixelCode') v = v.toUpperCase();
      if (f.secret && v === '') continue;
      if (f.secret && /\s/.test(v)) fail(`${f.label}: tem espaço no meio. Copie de novo, sem espaços.`);
      const fmt = FORMATS[`${id}.${f.key}`];
      if (v && fmt && !fmt.re.test(v)) fail(fmt.msg);
      patch[f.key] = v;
    }
    await saveIntegration(id, { config: patch, enabled: true });
    return testTracking(id, 'check');
  }, { ...owner, message: '' });
}

export async function toggleTrackingAction(platform: Platform, enabled: boolean) {
  return adminAction(async () => { await saveIntegration(P.parse(platform), { enabled: z.boolean().parse(enabled) }); },
    { ...owner, message: enabled ? 'Ligado! Os eventos voltam a ser enviados.' : 'Desligado. Nada é enviado para essa plataforma.' });
}

export async function sendTestEventAction(platform: Platform) {
  return adminAction(async () => testTracking(P.parse(platform), 'event'), { ...owner, message: '' });
}

export async function removeTrackingAction(platform: Platform) {
  // validate inside adminAction: auth is checked first and a bad value becomes a friendly error, not a crash
  return adminAction(async () => {
    const id = P.parse(platform);
    await db.delete(schema.settings).where(inArray(schema.settings.key, [`integration.${id}`]));
    // "Últimos eventos" of this platform go too (they may show order numbers/values of the old account)
    await db.execute(sql`update settings set value = value - ${id}::text, updated_at = now() where key = ${TRACK_LOG_KEY}`);
  },
    { ...owner, message: 'Apagado. Essa plataforma não recebe mais nada.' });
}

export async function saveTrackingOptionsAction(input: TrackingOptions) {
  return adminAction(async () => {
    const value = z.object({ purchaseWithoutConsent: z.boolean(), purchaseWhen: z.enum(['pix', 'paid']), pixelWhen: z.enum(['accept', 'visit']) }).parse(input);
    await db.insert(schema.settings).values({ key: TRACK_OPTIONS_KEY, value }).onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
  }, { ...owner, message: 'Salvo!' });
}
