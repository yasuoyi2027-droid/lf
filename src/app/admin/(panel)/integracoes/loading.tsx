import { ListSkeleton } from '@/components/admin/ui/skeletons';

export default function Loading() {
  return <ListSkeleton tabs={2} action={false} />;
}
