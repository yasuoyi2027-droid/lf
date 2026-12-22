import { requireAdmin } from '@/lib/auth';

export default async function PrintLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <div className="min-h-dvh bg-white">{children}</div>;
}
