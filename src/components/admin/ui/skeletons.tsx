// Page-shaped loading skeletons (server-safe). Each admin screen's loading.tsx picks the one matching its layout.
import { cx } from './basic';

const bar = 'animate-pulse rounded-md bg-gray-200/70';
const card = 'rounded-xl border border-gray-200/80 bg-white shadow-[0_1px_0_rgba(16,24,40,.04)]';
const W = { wide: 'max-w-7xl', default: 'max-w-[1080px]', narrow: 'max-w-[760px]' } as const;

function Wrap({ width = 'default', children }: { width?: keyof typeof W; children: React.ReactNode }) {
  return <div aria-busy="true" aria-label="Carregando" className={cx('mx-auto w-full', W[width])}>{children}</div>;
}

function Header({ back, action }: { back?: boolean; action?: boolean }) {
  return (
    <div className="mb-5 flex items-start gap-3">
      {back && <div className={`${bar} h-8 w-8 shrink-0 rounded-lg`} />}
      <div className="flex-1 space-y-2"><div className={`${bar} h-6 w-44`} /><div className={`${bar} h-3.5 w-72 max-w-full`} /></div>
      {action && <div className={`${bar} hidden h-10 w-36 rounded-lg sm:block`} />}
    </div>
  );
}

function Rows({ n = 8, avatar = true }: { n?: number; avatar?: boolean }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex items-center gap-3 border-b border-gray-100 px-4 py-3 last:border-0">
          {avatar && <div className={`${bar} h-8 w-8 shrink-0 rounded-full`} />}
          <div className="flex-1 space-y-1.5"><div className={`${bar} h-3.5 w-2/5`} /><div className={`${bar} h-3 w-1/4`} /></div>
          <div className={`${bar} hidden h-5 w-20 rounded-full sm:block`} />
          <div className={`${bar} h-4 w-16`} />
        </div>
      ))}
    </>
  );
}

export function ListSkeleton({ tabs = 4, action = true }: { tabs?: number; action?: boolean }) {
  return (
    <Wrap width="wide">
      <Header action={action} />
      <div className={cx(card, 'overflow-hidden')}>
        <div className="flex gap-2 border-b border-gray-100 px-3 py-2">{Array.from({ length: tabs }, (_, i) => <div key={i} className={`${bar} h-7 w-20 rounded-lg`} />)}</div>
        <div className="border-b border-gray-100 px-3 py-2.5"><div className={`${bar} h-9 w-full max-w-sm rounded-lg`} /></div>
        <Rows />
      </div>
    </Wrap>
  );
}

export function DetailSkeleton({ width = 'default' }: { width?: keyof typeof W }) {
  return (
    <Wrap width={width}>
      <Header back action />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-5">
        <div className="space-y-4">
          <div className={cx(card, 'p-5')}><div className={`${bar} mb-4 h-4 w-32`} />{Array.from({ length: 3 }, (_, i) => <div key={i} className="mb-3 flex gap-3"><div className={`${bar} h-12 w-12 rounded-lg`} /><div className="flex-1 space-y-2"><div className={`${bar} h-3.5 w-1/2`} /><div className={`${bar} h-3 w-1/4`} /></div></div>)}</div>
          <div className={cx(card, 'p-5')}><div className={`${bar} mb-4 h-4 w-28`} /><div className="space-y-2.5">{Array.from({ length: 4 }, (_, i) => <div key={i} className={`${bar} h-3.5 w-full`} />)}</div></div>
        </div>
        <div className="space-y-4">
          {Array.from({ length: 3 }, (_, i) => <div key={i} className={cx(card, 'p-5')}><div className={`${bar} mb-3 h-4 w-24`} /><div className={`${bar} mb-2 h-3 w-3/4`} /><div className={`${bar} h-3 w-1/2`} /></div>)}
        </div>
      </div>
    </Wrap>
  );
}

export function FormSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <Wrap width="narrow">
      <Header back />
      <div className="space-y-4">
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className={cx(card, 'p-5')}>
            <div className={`${bar} mb-1.5 h-4 w-36`} /><div className={`${bar} mb-4 h-3 w-64 max-w-full`} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{Array.from({ length: 2 }, (_, j) => <div key={j} className="space-y-1.5"><div className={`${bar} h-3 w-20`} /><div className={`${bar} h-10 w-full rounded-lg`} /></div>)}</div>
          </div>
        ))}
      </div>
    </Wrap>
  );
}

export function InboxSkeleton() {
  return (
    <Wrap width="wide">
      <Header />
      <div className={cx(card, 'overflow-hidden lg:grid lg:min-h-[560px] lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)]')}>
        <div className="lg:border-r lg:border-gray-100">
          <div className="flex gap-2 border-b border-gray-100 px-3 py-2">{Array.from({ length: 3 }, (_, i) => <div key={i} className={`${bar} h-7 w-24 rounded-lg`} />)}</div>
          <Rows n={7} />
        </div>
        <div className="hidden p-6 lg:block">
          <div className="mb-5 flex gap-3"><div className={`${bar} h-11 w-11 rounded-full`} /><div className="flex-1 space-y-2"><div className={`${bar} h-4 w-40`} /><div className={`${bar} h-3 w-56`} /></div></div>
          <div className="space-y-2.5">{Array.from({ length: 5 }, (_, i) => <div key={i} className={`${bar} h-3.5`} style={{ width: `${90 - i * 12}%` }} />)}</div>
        </div>
      </div>
    </Wrap>
  );
}

export function GridSkeleton() {
  return (
    <Wrap>
      <Header />
      {Array.from({ length: 3 }, (_, g) => (
        <div key={g} className="mb-7">
          <div className={`${bar} mb-3 h-3.5 w-28`} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {Array.from({ length: 2 }, (_, i) => <div key={i} className={cx(card, 'flex gap-3.5 p-4')}><div className={`${bar} h-10 w-10 rounded-xl`} /><div className="flex-1 space-y-2"><div className={`${bar} h-4 w-32`} /><div className={`${bar} h-3 w-full`} /></div></div>)}
          </div>
        </div>
      ))}
    </Wrap>
  );
}

export function DashboardSkeleton() {
  return (
    <Wrap width="wide">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2"><div className={`${bar} h-7 w-52`} /><div className={`${bar} h-3.5 w-80 max-w-full`} /></div>
        <div className="flex gap-2"><div className={`${bar} h-10 w-44 rounded-lg`} /><div className={`${bar} h-10 w-28 rounded-lg`} /></div>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => <div key={i} className={cx(card, 'p-4')}><div className={`${bar} h-3 w-24`} /><div className={`${bar} mt-3 h-6 w-28`} /><div className={`${bar} mt-3 h-8 w-full`} /></div>)}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className={cx(card, 'p-5 lg:col-span-2')}><div className={`${bar} mb-4 h-4 w-32`} /><div className={`${bar} h-64 w-full`} /></div>
        <div className={cx(card, 'p-5')}><div className={`${bar} mb-4 h-4 w-28`} />{Array.from({ length: 4 }, (_, i) => <div key={i} className={`${bar} mb-3 h-8`} style={{ width: `${100 - i * 18}%` }} />)}</div>
      </div>
    </Wrap>
  );
}
