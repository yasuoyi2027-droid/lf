import { requireAdmin } from '@/lib/auth';
import { AdminProviders } from '@/components/admin/ui/feedback';

// Full-screen editor, outside the admin sidebar shell. Owner and staff can use it.
export default async function EditorLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <AdminProviders>{children}</AdminProviders>;
}
