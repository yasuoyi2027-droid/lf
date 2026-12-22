// Product video: a file sent in the admin (our Blob or /uploads) or a YouTube link.
export type ProductVideo = { kind: 'file'; url: string } | { kind: 'youtube'; id: string };
export const youtubeId = (u: string): string | null =>
  /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})(?![\w-])/.exec(u.trim())?.[1] ?? null;
export const isVideoFile = (u: string) => /^\/uploads\/videos\/[\w.-]+$/.test(u) || /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/videos\/[\w./-]+$/i.test(u);
export function parseVideo(u: string | null | undefined): ProductVideo | null {
  if (!u) return null;
  const id = youtubeId(u);
  return id ? { kind: 'youtube', id } : isVideoFile(u) ? { kind: 'file', url: u } : null;
}
