'use client';
/** Makes a big photo smaller in the browser before sending: Vercel refuses requests over 4.5 MB, and phones take 8 MB photos. */
export async function shrinkImage(file: File, maxSide = 2400, limit = 3_500_000): Promise<File> {
  if (file.size <= limit || !/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    // webp keeps transparency (logos); Safari answers with png when it cannot write webp, so a photo goes as jpeg there
    for (const [type, q] of [['image/webp', 0.88], [file.type === 'image/png' ? 'image/webp' : 'image/jpeg', 0.86], ['image/jpeg', 0.75]] as const) {
      const b = await new Promise<Blob | null>(r => c.toBlob(r, type, q));
      if (b && b.type === type && b.size <= limit) return new File([b], file.name.replace(/\.\w+$/, '') + (type === 'image/webp' ? '.webp' : '.jpg'), { type });
    }
  } catch { /* the server says what is wrong with the file */ }
  return file;
}
