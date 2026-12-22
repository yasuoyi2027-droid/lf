import type { Metadata } from 'next';

// Admin is always dynamic (it edits everything) and never indexed.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: 'Admin', template: '%s · Admin' },
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-[#f1f1f1] text-[14px] text-gray-900 antialiased [color-scheme:light]">{children}</div>;
}
