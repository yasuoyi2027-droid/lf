// Server-safe admin UI primitives (no hooks). Interactive pieces live in the other files of this folder.
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import type { Tone } from '@/lib/admin/format';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';
type BtnSize = 'sm' | 'md' | 'icon';
export function btn(variant: BtnVariant = 'secondary', size: BtnSize = 'md') {
  return cx(
    'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium transition active:scale-[.98] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7a2e3f]/40 select-none whitespace-nowrap',
    size === 'sm' && 'h-8 px-3 text-xs',
    size === 'md' && 'h-10 px-4 text-sm',
    size === 'icon' && 'h-9 w-9 text-sm',
    variant === 'primary' && 'bg-[#1f1f1f] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.14),inset_0_-1px_0_rgba(0,0,0,.4),0_1px_2px_rgba(0,0,0,.18)] hover:bg-[#333]',
    variant === 'secondary' && 'border border-gray-200 bg-white text-gray-800 shadow-[0_1px_0_rgba(16,24,40,.05)] hover:border-gray-300 hover:bg-gray-50',
    variant === 'ghost' && 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
    variant === 'danger' && 'bg-red-600 text-white shadow-sm hover:bg-red-700',
    variant === 'soft' && 'bg-[#dcaeb5]/25 text-[#66253a] hover:bg-[#dcaeb5]/40',
  );
}

const fieldBase =
  'h-10 rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-900 shadow-sm outline-none transition placeholder:text-gray-400 focus:border-[#7a2e3f] focus:ring-2 focus:ring-[#7a2e3f]/20 disabled:bg-gray-50 disabled:text-gray-500';
export const inputCls = fieldBase + ' w-full';
export const textareaCls = inputCls.replace('h-10', 'min-h-24 py-2');
/** No width: add w-full (forms) or w-auto (filters). */
export const selectCls = fieldBase + ' pr-8 appearance-none bg-[url("data:image/svg+xml,%3Csvg%20xmlns=%27http://www.w3.org/2000/svg%27%20width=%2716%27%20height=%2716%27%20fill=%27none%27%20stroke=%27%236b7280%27%20stroke-width=%272%27%3E%3Cpath%20d=%27m4%206%204%204%204-4%27/%3E%3C/svg%3E")] bg-[length:16px] bg-[right_.6rem_center] bg-no-repeat';

export function Card({ children, className, padded = true, id }: { children: React.ReactNode; className?: string; padded?: boolean; id?: string }) {
  return <section id={id} className={cx('min-w-0 rounded-xl border border-gray-200/80 bg-white shadow-[0_1px_0_rgba(16,24,40,.04),0_1px_3px_rgba(16,24,40,.05)]', padded && 'p-4 sm:p-5', className)}>{children}</section>;
}

export function CardTitle({ children, action, description, className }: { children: React.ReactNode; action?: React.ReactNode; description?: React.ReactNode; className?: string }) {
  return (
    <div className={cx('mb-3.5 flex items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-gray-900">{children}</h2>
        {description && <p className="mt-0.5 text-xs leading-relaxed text-gray-500">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/** Card section separated by a hairline (Polaris "Card.Section"). */
export function CardSection({ children, className, title, action }: { children: React.ReactNode; className?: string; title?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className={cx('border-t border-gray-100 px-4 py-3.5 first:border-t-0 sm:px-5', className)}>
      {(title || action) && <div className="mb-2 flex items-center justify-between gap-2"><p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</p>{action}</div>}
      {children}
    </div>
  );
}

const TONES: Record<Tone, string> = {
  gray: 'bg-gray-100 text-gray-700 ring-gray-200',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  yellow: 'bg-amber-50 text-amber-800 ring-amber-200',
  red: 'bg-red-50 text-red-700 ring-red-200',
  blue: 'bg-sky-50 text-sky-700 ring-sky-200',
  teal: 'bg-teal-50 text-teal-700 ring-teal-200',
  purple: 'bg-violet-50 text-violet-700 ring-violet-200',
  orange: 'bg-orange-50 text-orange-700 ring-orange-200',
};

export function Badge({ tone = 'gray', children, dot = true, className }: { tone?: Tone; children: React.ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset', TONES[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />}
      {children}
    </span>
  );
}

export function MapBadge({ map, value }: { map: Record<string, { label: string; tone: Tone }>; value: string }) {
  const m = map[value] ?? { label: value, tone: 'gray' as Tone };
  return <Badge tone={m.tone}>{m.label}</Badge>;
}

export type Crumb = { href?: string; label: string };

/** Page title row (Shopify style): back arrow, title + badges, description, actions on the right. */
export function PageHeader({ title, description, actions, back, badges, breadcrumbs, pagination }: {
  title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; back?: { href: string; label: string };
  badges?: React.ReactNode; breadcrumbs?: Crumb[]; pagination?: React.ReactNode;
}) {
  const crumbs = breadcrumbs ?? [];
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 md:flex-row md:items-center md:justify-between">
      <div className="flex min-w-0 items-start gap-2.5">
        {back && (
          <Link href={back.href} title={`Voltar para ${back.label}`} aria-label={`Voltar para ${back.label}`}
            className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-gray-500 transition hover:bg-black/5 hover:text-gray-900">
            <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M16 10H4m5-5-5 5 5 5" /></svg>
          </Link>
        )}
        <div className="min-w-0">
          {crumbs.length > 0 && (
            <nav aria-label="Trilha" className="mb-0.5 flex items-center gap-1 text-xs text-gray-500">
              {crumbs.map((c, i) => (
                <span key={i} className="flex items-center gap-1">
                  {c.href ? <Link href={c.href} className="hover:text-gray-900 hover:underline">{c.label}</Link> : <span>{c.label}</span>}
                  <span aria-hidden className="text-gray-300">/</span>
                </span>
              ))}
            </nav>
          )}
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <h1 className="min-w-0 truncate text-xl font-semibold tracking-tight text-gray-900">{title}</h1>
            {badges}
          </div>
          {description && <p className="mt-1 text-[13px] text-gray-500">{description}</p>}
        </div>
      </div>
      {(actions || pagination) && (
        <div className="flex flex-wrap items-center gap-2 md:shrink-0 md:justify-end">
          {actions}
          {pagination}
        </div>
      )}
    </div>
  );
}

/** Page width wrapper. wide = index pages, default = detail pages, narrow = settings forms. */
export function Page({ children, width = 'default', className }: { children: React.ReactNode; width?: 'wide' | 'default' | 'narrow'; className?: string }) {
  return <div className={cx('mx-auto w-full', width === 'wide' ? 'max-w-7xl' : width === 'default' ? 'max-w-[1080px]' : 'max-w-[760px]', className)}>{children}</div>;
}

/** Two columns (main + sidebar) like Shopify detail pages. */
export function Layout({ main, aside, className }: { main: React.ReactNode; aside: React.ReactNode; className?: string }) {
  return (
    <div className={cx('grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-5', className)}>
      <div className="min-w-0 space-y-4 lg:space-y-5">{main}</div>
      <div className="min-w-0 space-y-4 lg:space-y-5">{aside}</div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action, compact }: { icon: LucideIcon; title: string; description?: string; action?: React.ReactNode; compact?: boolean }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 text-center', compact ? 'py-8' : 'py-14')}>
      <div className={cx('relative grid place-items-center', compact ? 'mb-3 h-16 w-16' : 'mb-5 h-28 w-28')} aria-hidden>
        <svg viewBox="0 0 112 112" className="absolute inset-0 h-full w-full" fill="none">
          <circle cx="56" cy="56" r="52" fill="#dcaeb5" fillOpacity=".12" />
          <circle cx="56" cy="56" r="38" fill="#dcaeb5" fillOpacity=".18" />
          <rect x="18" y="70" width="22" height="14" rx="4" fill="#fff" stroke="#eed9dc" />
          <rect x="74" y="24" width="20" height="12" rx="4" fill="#fff" stroke="#eed9dc" />
          <circle cx="92" cy="74" r="4" fill="#f29fce" fillOpacity=".55" />
          <circle cx="22" cy="34" r="3" fill="#7a2e3f" fillOpacity=".35" />
          <path d="M84 88c4-2 7-5 8-9" stroke="#7a2e3f" strokeOpacity=".3" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <span className={cx('relative grid rotate-[-6deg] place-items-center rounded-2xl bg-white text-[#7a2e3f] shadow-md ring-1 ring-[#dcaeb5]/50', compact ? 'h-9 w-9' : 'h-14 w-14')}>
          <Icon className={compact ? 'h-4 w-4' : 'h-6 w-6'} strokeWidth={1.7} />
        </span>
      </div>
      <h3 className={cx('font-semibold text-gray-900', compact ? 'text-sm' : 'text-base')}>{title}</h3>
      {description && <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-gray-500">{description}</p>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function Field({ label, hint, children, className, htmlFor }: { label: React.ReactNode; hint?: React.ReactNode; children: React.ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-gray-700">{label}</label>
      {children}
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

/** Responsive table wrapper: horizontal scroll on small screens. */
export function TableWrap({ children }: { children: React.ReactNode }) {
  return <div className="-mx-px overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">{children}</table></div>;
}
export const thCls = 'whitespace-nowrap border-b border-gray-200/80 bg-gray-50/80 px-4 py-2 text-xs font-medium text-gray-500 first:rounded-tl-xl last:rounded-tr-xl';
export const tdCls = 'border-b border-gray-100 px-4 py-2.5 align-middle text-[13px] text-gray-700';

export function Stat({ label, value, sub, icon: Icon }: { label: string; value: React.ReactNode; sub?: React.ReactNode; icon?: LucideIcon }) {
  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-gray-500">{label}</p>
        {Icon && <Icon className="h-4 w-4 text-[#7a2e3f]" />}
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-gray-900 tabular-nums">{value}</p>
      {sub && <p className="mt-1 text-xs text-gray-500">{sub}</p>}
    </Card>
  );
}

export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map(i => (
        <svg key={i} width={size} height={size} viewBox="0 0 20 20" className={i <= value ? 'text-amber-400' : 'text-gray-200'} fill="currentColor" aria-hidden>
          <path d="M10 1.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L10 14.9l-5.3 2.7 1-5.8L1.5 7.7l5.9-.9L10 1.5z" />
        </svg>
      ))}
    </span>
  );
}

/* ---------------- small primitives ---------------- */

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded-md bg-gray-200/70', className)} aria-hidden />;
}

const AVATAR_COLORS = ['#e8d5f5', '#f6dfe2', '#fde2cf', '#dbe7fb', '#fbe0ea', '#e6efd2', '#fff1c2'];
const AVATAR_INK = ['#6b3f8c', '#5a1f2d', '#9a4a14', '#2e5596', '#9b2c58', '#4d6420', '#8a6100'];
export function Avatar({ name, size = 32, className }: { name: string; size?: number; className?: string }) {
  const initials = (name || '?').trim().split(/\s+/).filter(Boolean).map(s => s[0]).slice(0, 2).join('').toUpperCase() || '?';
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const i = h % AVATAR_COLORS.length;
  return (
    <span className={cx('inline-grid shrink-0 select-none place-items-center rounded-full font-semibold', className)}
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.38)), background: AVATAR_COLORS[i], color: AVATAR_INK[i] }} aria-hidden>
      {initials}
    </span>
  );
}

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return <kbd className={cx('inline-flex h-5 min-w-5 items-center justify-center rounded border border-gray-200 bg-white px-1 font-sans text-[11px] font-medium text-gray-500 shadow-[0_1px_0_rgba(0,0,0,.06)]', className)}>{children}</kbd>;
}

/** Key/value rows for detail cards. */
export function DL({ rows, className }: { rows: [React.ReactNode, React.ReactNode][]; className?: string }) {
  return (
    <dl className={cx('space-y-2 text-[13px]', className)}>
      {rows.map(([k, v], i) => (
        <div key={i} className="flex justify-between gap-4"><dt className="shrink-0 text-gray-500">{k}</dt><dd className="min-w-0 text-right text-gray-900">{v}</dd></div>
      ))}
    </dl>
  );
}
