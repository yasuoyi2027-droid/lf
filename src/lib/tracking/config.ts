import 'server-only';
import { cache } from 'react';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { getIntegration, saveIntegration } from '@/lib/integrations';
import { loadIntegration } from '@/lib/integrations/config';
import { DEFAULT_TRACKING_OPTIONS, TRACK_OPTIONS_KEY, type PublicTrackingConfig, type TrackingOptions } from './types';
import { testOverridesAllowed } from '@/lib/env';

// Credentials live in the plug-and-play integrations 'meta' | 'tiktok' | 'google' (encrypted, edited in /admin/marketing/).
// The old settings.tracking ids (metaPixelId / ga4Id / tiktokPixelId) are migrated into them on first read.

export type TrackingConfig = {
  meta: { pixelId: string; accessToken?: string; testEventCode?: string } | null;
  tiktok: { pixelCode: string; accessToken?: string; testEventCode?: string } | null;
  google: { ga4Id?: string; apiSecret?: string; adsId?: string; adsPurchaseLabel?: string } | null;
  options: TrackingOptions;
};

const safeId = (s: string | undefined) => (s ? s.replace(/[^A-Za-z0-9_-]/g, '') || undefined : undefined);

/** Copies the legacy settings.tracking ids into the integrations (only into empty fields), then clears them. Idempotent. */
export async function migrateLegacyTracking(): Promise<{ migrated: string[] }> {
  const [row] = await db.select().from(schema.settings).where(eq(schema.settings.key, 'tracking'));
  const legacy = (row?.value ?? {}) as { metaPixelId?: string; ga4Id?: string; tiktokPixelId?: string };
  const plan: [id: 'meta' | 'tiktok' | 'google', field: string, value: string | undefined][] = [
    ['meta', 'pixelId', safeId(legacy.metaPixelId)], ['tiktok', 'pixelCode', safeId(legacy.tiktokPixelId)], ['google', 'ga4Id', safeId(legacy.ga4Id)],
  ];
  const migrated: string[] = [];
  for (const [id, field, value] of plan) {
    if (!value) continue;
    const cur = await getIntegration(id);
    if (!(cur.config as Record<string, string>)[field]) {
      await saveIntegration(id, { config: { [field]: value }, enabled: cur.updatedAt ? cur.enabled : true });
      migrated.push(id);
    }
  }
  if (plan.some(p => p[2])) {
    await db.update(schema.settings).set({ value: { metaPixelId: '', ga4Id: '', tiktokPixelId: '' }, updatedAt: new Date() }).where(eq(schema.settings.key, 'tracking'));
  }
  return { migrated };
}

export async function readTrackingOptions(): Promise<TrackingOptions> {
  const [row] = await db.select().from(schema.settings).where(eq(schema.settings.key, TRACK_OPTIONS_KEY));
  return { ...DEFAULT_TRACKING_OPTIONS, ...((row?.value ?? {}) as Partial<TrackingOptions>) };
}

/** Server-side config with secrets. Never send it to the browser (use publicTrackingConfig). Cached per request. */
export const loadTrackingConfig = cache(async (): Promise<TrackingConfig> => {
  try { await migrateLegacyTracking(); } catch (e) { console.error('[tracking] migração dos pixels antigos', e); }
  const [m, t, g, options] = await Promise.all([loadIntegration('meta'), loadIntegration('tiktok'), loadIntegration('google'), readTrackingOptions()]);
  const meta = !m.disabled && safeId(m.values.pixelId)
    ? { pixelId: safeId(m.values.pixelId)!, accessToken: m.values.accessToken, testEventCode: m.values.testEventCode } : null;
  const tiktok = !t.disabled && safeId(t.values.pixelCode)
    ? { pixelCode: safeId(t.values.pixelCode)!, accessToken: t.values.accessToken, testEventCode: t.values.testEventCode } : null;
  const ga4Id = safeId(g.values.ga4Id), adsId = safeId(g.values.adsId);
  const google = !g.disabled && (ga4Id || adsId)
    ? { ga4Id, apiSecret: g.values.apiSecret, adsId, adsPurchaseLabel: safeId(g.values.adsPurchaseLabel) } : null;
  return { meta, tiktok, google, options };
});

/** Only the public ids (pixel id, pixel code, G-/AW- ids and the Ads label). */
export async function publicTrackingConfig(): Promise<PublicTrackingConfig> {
  const c = await loadTrackingConfig();
  return {
    meta: c.meta ? { pixelId: c.meta.pixelId } : null,
    tiktok: c.tiktok ? { pixelCode: c.tiktok.pixelCode } : null,
    google: c.google ? { ga4Id: c.google.ga4Id ?? null, adsId: c.google.adsId ?? null, adsPurchaseLabel: c.google.adsPurchaseLabel ?? null } : null,
    beforeAnswer: c.options.pixelWhen === 'visit',
  };
}

/**
 * Test-only: lets the local test suite point the three APIs at a mock server. Ignored in production builds.
 * TRACKING_META_BASE / TRACKING_TIKTOK_BASE / TRACKING_GA_BASE.
 */
export function apiBase(which: 'meta' | 'tiktok' | 'ga'): string {
  const def = { meta: 'https://graph.facebook.com', tiktok: 'https://business-api.tiktok.com', ga: 'https://www.google-analytics.com' }[which];
  if (!testOverridesAllowed()) return def;
  const env = { meta: process.env.TRACKING_META_BASE, tiktok: process.env.TRACKING_TIKTOK_BASE, ga: process.env.TRACKING_GA_BASE }[which];
  return (env || def).replace(/\/+$/, '');
}

export const META_GRAPH_VERSION = process.env.META_GRAPH_VERSION || 'v27.0';
