'use client';
// Skeleton for the dashboard (/admin/) and for admin screens that do not have their own loading.tsx.
import { usePathname } from 'next/navigation';
import { DashboardSkeleton, ListSkeleton } from '@/components/admin/ui/skeletons';

export default function Loading() {
  const path = usePathname();
  return path === '/admin' || path === '/admin/' ? <DashboardSkeleton /> : <ListSkeleton />;
}
