'use client';
// Inbox layout: list on the left + reading pane on the right (desktop); on phones the list OR the open item fills the screen.
import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ChevronDown, ChevronUp } from 'lucide-react';
import { cx } from './basic';

export function InboxShell({ list, pane, explicit, backHref, prevHref, nextHref, toolbar, footer }: {
  list: React.ReactNode; pane: React.ReactNode; explicit: boolean; backHref: string; prevHref?: string | null; nextHref?: string | null;
  toolbar?: React.ReactNode; footer?: React.ReactNode;
}) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest('input,textarea,select,[contenteditable=true],[role=dialog]')) return;
      if (e.key === 'j' && nextHref) { e.preventDefault(); router.push(nextHref, { scroll: false }); }
      else if (e.key === 'k' && prevHref) { e.preventDefault(); router.push(prevHref, { scroll: false }); }
      else if (e.key === 'Escape' && explicit) router.push(backHref, { scroll: false });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router, nextHref, prevHref, explicit, backHref]);

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200/80 bg-white shadow-[0_1px_0_rgba(16,24,40,.04),0_1px_3px_rgba(16,24,40,.05)] lg:grid lg:min-h-[560px] lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)]">
      <div className={cx('min-w-0 flex-col lg:flex lg:border-r lg:border-gray-100', explicit ? 'hidden' : 'flex')}>
        {toolbar}
        <div className="min-w-0 flex-1">{list}</div>
        {footer}
      </div>
      <div className={cx('min-w-0 bg-white', explicit ? 'block' : 'hidden lg:block')}>
        <div className="flex items-center gap-1 border-b border-gray-100 px-2 py-1.5 lg:justify-end">
          <Link href={backHref} scroll={false} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-gray-700 hover:bg-gray-100 lg:hidden"><ArrowLeft className="h-4 w-4" /> Voltar para a lista</Link>
          <span className="flex-1 lg:hidden" />
          <NavBtn href={prevHref} label="Anterior (K)"><ChevronUp className="h-4 w-4" /></NavBtn>
          <NavBtn href={nextHref} label="Próxima (J)"><ChevronDown className="h-4 w-4" /></NavBtn>
        </div>
        {pane}
      </div>
    </div>
  );
}

function NavBtn({ href, label, children }: { href?: string | null; label: string; children: React.ReactNode }) {
  const cls = 'grid h-8 w-8 place-items-center rounded-lg border border-gray-200 text-gray-600';
  if (!href) return <span className={cx(cls, 'opacity-40')} aria-hidden>{children}</span>;
  return <Link href={href} scroll={false} title={label} aria-label={label} className={cx(cls, 'hover:bg-gray-50 hover:text-gray-900')}>{children}</Link>;
}

/** One row of the inbox list. */
export function InboxItem({ href, active, unread, children, leading }: { href: string; active?: boolean; unread?: boolean; children: React.ReactNode; leading?: React.ReactNode }) {
  return (
    <Link href={href} scroll={false} aria-current={active ? 'true' : undefined}
      className={cx('relative flex gap-3 border-b border-gray-100 px-4 py-3 transition-colors last:border-b-0', active ? 'hover:bg-gray-50 lg:bg-[#f5f1f2] lg:before:absolute lg:before:inset-y-0 lg:before:left-0 lg:before:w-[3px] lg:before:bg-[#7a2e3f]' : 'hover:bg-gray-50')}>
      <span className={cx('mt-[7px] h-2 w-2 shrink-0 rounded-full', unread ? 'bg-[#2f7a6e]' : 'bg-transparent')} aria-label={unread ? 'Nova' : undefined} />
      {leading}
      <span className="min-w-0 flex-1">{children}</span>
    </Link>
  );
}
