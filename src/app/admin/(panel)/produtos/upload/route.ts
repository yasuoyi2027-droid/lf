// Image upload with real progress (XHR) for the product/collection editors. Same validation as uploadImageAction.
import { guardRoute } from '@/lib/admin/http';
import { friendlyError } from '@/lib/admin/action';
import { storeImage } from '@/lib/admin/storage';

export async function POST(req: Request) {
  const user = await guardRoute(req, { mutating: true });
  if (user instanceof Response) return user;
  try {
    const form = await req.formData();
    const folder = String(form.get('folder') ?? 'products');
    if (folder !== 'products' && folder !== 'collections') return Response.json({ error: 'Pasta inválida.' }, { status: 400 });
    const file = await storeImage(form.get('file'), folder);
    return Response.json(file);
  } catch (e) {
    return Response.json({ error: friendlyError(e) }, { status: 400 });
  }
}
