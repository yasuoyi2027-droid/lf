import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';

// Any unknown /admin/... address shows the styled admin 404 (inside the panel layout).
export default async function UnknownAdminPage() {
  await requireAdmin();
  notFound();
}
