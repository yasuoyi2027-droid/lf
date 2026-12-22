import 'server-only';
import { eq } from 'drizzle-orm';
import QRCode from 'qrcode';
import { db, schema } from '@/lib/db';
import { decrypt, encrypt } from '@/lib/crypto';
import { getSettings } from '@/lib/settings';
import { generateTotpSecret, otpauthUri } from '@/lib/totp';

/**
 * Data for the setup screen. The secret is created once and kept encrypted (not yet active) until the person
 * confirms a code, so reloading the page shows the same QR code.
 */
export async function prepareMfaSetup(userId: string, email: string) {
  const [u] = await db.select({ secret: schema.adminUsers.totpSecretEncrypted, enabled: schema.adminUsers.totpEnabledAt }).from(schema.adminUsers).where(eq(schema.adminUsers.id, userId));
  let secret: string | null = null;
  if (u?.secret && !u.enabled) { try { secret = decrypt(u.secret); } catch { secret = null; } }
  if (!secret) {
    secret = generateTotpSecret();
    await db.update(schema.adminUsers).set({ totpSecretEncrypted: encrypt(secret), totpLastStep: null }).where(eq(schema.adminUsers.id, userId));
  }
  const { store } = await getSettings();
  const issuer = `${store.name || 'Loja'} (painel)`.replace(/:/g, '');
  const uri = otpauthUri(issuer, email, secret);
  const qr = await QRCode.toDataURL(uri, { errorCorrectionLevel: 'M', margin: 1, width: 220, color: { dark: '#1f1f1f', light: '#ffffff' } });
  return { secretGrouped: secret.match(/.{1,4}/g)!.join(' '), qr };
}
