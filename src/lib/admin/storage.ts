import 'server-only';
import { credential, getIntegration } from '@/lib/integrations';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { put, del } from '@vercel/blob';
import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { randomToken } from '@/lib/crypto';
import { fail } from './action';

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;
type Mime = keyof typeof TYPES;

/** Detects the real type from the file signature (never trust the browser's MIME type). */
function sniff(b: Buffer): Mime | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/** Extension from the first bytes of a video, or null. */
export function videoType(b: Buffer): 'mp4' | 'mov' | 'webm' | null {
  if (b.length > 12 && b.toString('ascii', 4, 8) === 'ftyp') return b.toString('ascii', 8, 10) === 'qt' ? 'mov' : 'mp4';
  return b.length > 4 && b.readUInt32BE(0) === 0x1a45dfa3 ? 'webm' : null;
}

/** Reads width/height from the image header (jpeg/png/webp). */
export function imageSize(b: Buffer, type: Mime): { width: number; height: number } | null {
  try {
    if (type === 'image/png') return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
    if (type === 'image/webp') {
      const chunk = b.toString('ascii', 12, 16);
      if (chunk === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
      if (chunk === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
      if (chunk === 'VP8L') {
        const bits = b.readUInt32LE(21);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
      }
      return null;
    }
    // jpeg: walk the segments until a SOFn marker
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1];
      const len = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
      }
      i += 2 + len;
    }
  } catch {}
  return null;
}

export type StoredFile = { url: string; width: number | null; height: number | null };

/** Validates and stores an uploaded image. Vercel Blob when there is one (blobAccess), else public/uploads (dev only). */
export async function storeImage(file: unknown, folder: 'products' | 'banners' | 'collections' | 'brand' | 'pages'): Promise<StoredFile> {
  if (!(file instanceof File) || file.size === 0) fail('Nenhum arquivo enviado.');
  if (file.size > MAX_UPLOAD_BYTES) fail('A imagem é maior que 8 MB. Reduza o tamanho e tente de novo.');
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniff(buf);
  if (!type) fail('Formato não suportado. Envie JPG, PNG ou WEBP.');
  const size = imageSize(buf, type);
  const name = `${folder}/${Date.now().toString(36)}-${randomToken(6)}.${TYPES[type]}`;

  const access = await blobAccess();
  if (access) {
    const blob = await put(name, buf, { access: 'public', contentType: type, addRandomSuffix: false, ...access });
    return { url: blob.url, width: size?.width ?? null, height: size?.height ?? null };
  }
  if (process.env.VERCEL) fail('Configure o Vercel Blob em Integrações para enviar imagens.');
  const dest = path.join(process.cwd(), 'public', 'uploads', name);
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, buf);
  return { url: `/uploads/${name}`, width: size?.width ?? null, height: size?.height ?? null };
}

/** Deletes an uploaded file if nothing else references it. Seeded files (/products, /banners…) are never deleted. */
export async function deleteStoredFileIfUnused(url: string | null | undefined) {
  if (!url) return;
  const isBlob = /^https:\/\/[^/]+\.public\.blob\.vercel-storage\.com\//.test(url);
  const isLocal = url.startsWith('/uploads/') && !url.includes('..');
  if (!isBlob && !isLocal) return;
  const rows = await db.execute<{ n: number }>(sql`select (
      (select count(*) from product_images where url = ${url}) +
      (select count(*) from products where video_url = ${url}) +
      (select count(*) from banners where image_url = ${url}) +
      (select count(*) from collections where ${url} in (image_url, banner_url, banner_mobile_url)) +
      (select count(*) from promotions where ${url} in (banner_url, banner_mobile_url)) +
      (select count(*) from settings where position(${url} in value::text) > 0)
    )::int as n`);
  if (Number(rows[0]?.n ?? 0) > 0) return;
  try {
    if (isBlob) { const access = await blobAccess(); if (access) await del(url, access); }
    else if (isLocal) await unlink(path.join(process.cwd(), 'public', url));
  } catch (e) {
    console.warn('[admin storage] could not delete', url, e);
  }
}


/** Vercel connects new Blob stores without a token: the project itself is recognized (OIDC) and only BLOB_STORE_ID exists. */
export const blobConnected = () => !!process.env.VERCEL && !!process.env.BLOB_STORE_ID;

/** How to talk to the Blob: a token, or nothing at all when the store is connected to the project. Null = no Blob. */
export async function blobAccess(): Promise<{ token?: string } | null> {
  const token = await blobCredential();
  return token ? { token } : blobConnected() ? {} : null;
}

/** Blob token from Integrações (if turned on) or the env var. */
async function blobCredential() {
  const saved = await getIntegration('blob');
  if (saved.updatedAt && !saved.enabled) return process.env.BLOB_READ_WRITE_TOKEN || undefined;
  return credential('blob', 'token', 'BLOB_READ_WRITE_TOKEN');
}
