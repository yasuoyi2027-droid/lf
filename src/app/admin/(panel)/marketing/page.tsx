import type { Metadata } from 'next';
import { requireOwner } from '@/lib/auth';
import { PageHeader } from '@/components/admin/ui/basic';
import { MarketingBoard } from '@/components/admin/marketing/marketing-board';
import { getMarketingView } from './data';

export const metadata: Metadata = { title: 'Marketing: pixels e API de conversões' };

export default async function MarketingPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireOwner();
  const sp = await searchParams;
  const { platforms, options } = await getMarketingView();
  const open = sp.abrir === 'meta' || sp.abrir === 'tiktok' || sp.abrir === 'google' ? sp.abrir : null;
  return (
    <div className="mx-auto w-full max-w-[1080px]">
      <PageHeader title="Marketing" description="Conecte os anúncios da Meta, do TikTok e do Google para eles saberem quem comprou." />
      <MarketingBoard platforms={platforms} options={options} initialOpen={open} />
    </div>
  );
}
