import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';

// Moved to the visual editor (Loja online → Personalizar loja).
export default async function Moved() {
  await requireAdmin();
  redirect('/admin/editor/?parte=product-carousel');
}
