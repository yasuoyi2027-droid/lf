import 'server-only';
import { eq, like } from 'drizzle-orm';
import { db, schema } from './db';
import { decrypt, encrypt } from './crypto';

/**
 * Plug-and-play integrations: the owner pastes credentials in /admin (Integrações), no .env editing.
 * Stored in `settings` under key `integration.<id>` as { enabled, config: <AES-256-GCM encrypted JSON>, updatedAt }.
 * Env vars still work as a fallback (handy on Vercel), but the admin value wins when present.
 *
 * Ids in use: mercadopago, appmax, paradisepag, atomicfypag, ironpay (payments), melhorenvio (shipping), resend (email),
 * utmify (UTM/sales tracking), blob (uploads). Each owner defines its config fields.
 */
export type IntegrationId = 'mercadopago' | 'appmax' | 'paradisepag' | 'atomicfypag' | 'ironpay' | 'beehive' | 'melhorenvio' | 'resend' | 'utmify' | 'blob' | (string & {});
type Stored = { enabled: boolean; config: string; updatedAt: string };

const KEY = (id: string) => `integration.${id}`;

/** Decrypted config + enabled flag. Missing -> { enabled: false, config: {} }. */
export async function getIntegration<T extends Record<string, string> = Record<string, string>>(id: IntegrationId): Promise<{ enabled: boolean; config: Partial<T>; updatedAt: string | null }> {
  const [row] = await db.select().from(schema.settings).where(eq(schema.settings.key, KEY(id)));
  if (!row) return { enabled: false, config: {}, updatedAt: null };
  const v = row.value as Stored;
  try {
    return { enabled: !!v.enabled, config: v.config ? JSON.parse(decrypt(v.config)) : {}, updatedAt: v.updatedAt ?? null };
  } catch (e) {
    console.error(`[integrations] cannot decrypt ${id} (ENCRYPTION_KEY changed?)`, e);
    return { enabled: false, config: {}, updatedAt: v.updatedAt ?? null };
  }
}

/**
 * Saves credentials. Fields whose value is undefined keep their previous value
 * (so the admin form can leave secret inputs blank = "unchanged"). Empty string clears a field.
 */
export async function saveIntegration(id: IntegrationId, patch: { enabled?: boolean; config?: Record<string, string | undefined> }) {
  const cur = await getIntegration(id);
  const config: Record<string, string> = { ...(cur.config as Record<string, string>) };
  for (const [k, v] of Object.entries(patch.config ?? {})) {
    if (v === undefined) continue;
    if (v === '') delete config[k]; else config[k] = v.trim();
  }
  const value: Stored = { enabled: patch.enabled ?? cur.enabled, config: encrypt(JSON.stringify(config)), updatedAt: new Date().toISOString() };
  await db.insert(schema.settings).values({ key: KEY(id), value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
}

/** For admin lists: which integrations have something saved, without decrypting. */
export async function listSavedIntegrations(): Promise<{ id: string; enabled: boolean; updatedAt: string | null }[]> {
  const rows = await db.select().from(schema.settings).where(like(schema.settings.key, 'integration.%'));
  return rows.map(r => ({ id: r.key.slice('integration.'.length), enabled: !!(r.value as Stored).enabled, updatedAt: (r.value as Stored).updatedAt ?? null }));
}

/** Config value from the admin, falling back to an env var. */
export async function credential(id: IntegrationId, field: string, envVar?: string): Promise<string | undefined> {
  const { config } = await getIntegration(id);
  return (config as Record<string, string>)[field] || (envVar ? process.env[envVar] : undefined) || undefined;
}

/** Masks a secret for display: "APP_USR-…a1b2". Never send full secrets to the browser. */
export const maskSecret = (s?: string) => (s ? (s.length <= 8 ? '••••' : `${s.slice(0, 6)}…${s.slice(-4)}`) : '');
