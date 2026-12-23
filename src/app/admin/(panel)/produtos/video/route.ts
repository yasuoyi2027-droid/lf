// Product video. A video does not fit in a Vercel function request (4.5 MB), so with Vercel Blob the browser sends it
// straight to the Blob (this route only gives the permission). Without Blob (your computer) the file is saved in public/uploads.
import { createWriteStream } from 'node:fs';
import { mkdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { issueSignedToken } from '@vercel/blob';
import { handleUpload, handleUploadPresigned, type HandleUploadBody, type HandleUploadPresignedBody } from '@vercel/blob/client';
import { guardRoute } from '@/lib/admin/http';
import { blobAccess, videoType } from '@/lib/admin/storage';
import { randomToken } from '@/lib/crypto';
import { MAX_VIDEO_BYTES, VIDEO_TYPES } from '@/lib/admin/video';

/** Where should the browser send it? / permission for one upload to the Blob */
export async function POST(req: Request) {
  const user = await guardRoute(req, { mutating: true });
  if (user instanceof Response) return user;
  const access = await blobAccess();
  const body = (await req.json().catch(() => null)) as HandleUploadBody | HandleUploadPresignedBody | { ask: true } | null;
  if (!body) return Response.json({ error: 'Pedido inválido.' }, { status: 400 });
  if ('ask' in body) return !access && process.env.VERCEL ? Response.json({ error: 'Ligue o Vercel Blob em Integrações para enviar vídeos.' }, { status: 400 }) : Response.json({ blob: !!access, signed: !!access && !access.token });
  if (!access) return Response.json({ error: 'Vercel Blob desligado.' }, { status: 400 });
  const checkName = (pathname: string) => { if (!/^videos\/[\w-]+\.(mp4|webm|mov)$/.test(pathname)) throw new Error('Nome inválido.'); };
  try {
    // store connected without a token: a signed address, valid only for this file name, type and size
    if (!access.token) return Response.json(await handleUploadPresigned({
      request: req, body: body as HandleUploadPresignedBody,
      getSignedToken: async pathname => {
        checkName(pathname);
        const validUntil = Date.now() + 30 * 60_000;
        return { token: await issueSignedToken({ pathname, operations: ['put'], allowedContentTypes: [...VIDEO_TYPES], maximumSizeInBytes: MAX_VIDEO_BYTES, validUntil }), urlOptions: { addRandomSuffix: true } };
      },
    }));
    return Response.json(await handleUpload({
      token: access.token, request: req, body: body as HandleUploadBody,
      onBeforeGenerateToken: async pathname => {
        checkName(pathname);
        return { allowedContentTypes: [...VIDEO_TYPES], maximumSizeInBytes: MAX_VIDEO_BYTES, addRandomSuffix: true, validUntil: Date.now() + 30 * 60_000 };
      },
    }));
  } catch (e) {
    console.error('[admin video]', e);
    return Response.json({ error: 'Não foi possível enviar o vídeo.' }, { status: 400 });
  }
}

/** Local only: the file itself */
export async function PUT(req: Request) {
  const user = await guardRoute(req, { mutating: true });
  if (user instanceof Response) return user;
  if (process.env.VERCEL || !req.body) return Response.json({ error: 'Não disponível.' }, { status: 400 });
  const dir = path.join(process.cwd(), 'public', 'uploads', 'videos');
  await mkdir(dir, { recursive: true });
  const reader = req.body.getReader();
  const first = await reader.read();
  const ext = first.value ? videoType(Buffer.from(first.value)) : null;
  if (!ext) { reader.cancel().catch(() => {}); return Response.json({ error: 'Formato não aceito. Envie um vídeo MP4.' }, { status: 400 }); }
  const name = `${Date.now().toString(36)}-${randomToken(6)}.${ext}`;
  const dest = path.join(dir, name);
  let size = 0;
  async function* chunks() { yield first.value!; for (;;) { const { done, value } = await reader.read(); if (done) return; yield value; } }
  try {
    await pipeline(Readable.from(chunks()), new Transform({ transform(c: Buffer, _e, cb) { size += c.length; cb(size > MAX_VIDEO_BYTES ? new Error('size') : null, c); } }), createWriteStream(dest));
  } catch (e) {
    await unlink(dest).catch(() => {});
    return Response.json({ error: (e as Error).message === 'size' ? 'O vídeo é muito grande.' : 'Não foi possível salvar o vídeo.' }, { status: 400 });
  }
  return Response.json({ url: `/uploads/videos/${name}` });
}
