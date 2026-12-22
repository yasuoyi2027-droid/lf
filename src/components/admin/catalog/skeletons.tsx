// Loading skeletons for the catalog screens (server-safe).
const bar = 'block animate-pulse rounded-lg bg-gray-200/70';
const card = 'rounded-2xl border border-gray-200/80 bg-white';

export function ListSkeleton({ rows = 8, tabs = 4 }: { rows?: number; tabs?: number }) {
  return (
    <div aria-busy="true" aria-label="Carregando">
      <div className="mb-6 flex items-end justify-between gap-3">
        <div className="space-y-2"><span className={`${bar} h-7 w-40`} /><span className={`${bar} h-4 w-72 max-w-full`} /></div>
        <span className={`${bar} h-11 w-40 rounded-xl`} />
      </div>
      <div className={`${card} overflow-hidden`}>
        <div className="flex gap-4 border-b border-gray-200 px-4 py-3.5">{Array.from({ length: tabs }, (_, i) => <span key={i} className={`${bar} h-4 w-20`} />)}</div>
        <div className="border-b border-gray-100 p-3"><span className={`${bar} h-11 w-full`} /></div>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-4 border-b border-gray-100 px-4 py-3 last:border-0">
            <span className={`${bar} h-14 w-11 shrink-0`} />
            <div className="flex-1 space-y-2"><span className={`${bar} h-4 w-1/3`} /><span className={`${bar} h-3 w-1/5`} /></div>
            <span className={`${bar} hidden h-6 w-24 rounded-full sm:block`} />
            <span className={`${bar} h-4 w-16`} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function EditorSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando">
      <div className="mb-6 flex items-center gap-3">
        <span className={`${bar} h-10 w-10 rounded-xl`} />
        <div className="flex-1 space-y-2"><span className={`${bar} h-7 w-64 max-w-full`} /><span className={`${bar} h-4 w-40`} /></div>
        <span className={`${bar} hidden h-10 w-32 rounded-xl sm:block`} />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <div className={`${card} space-y-4 p-5`}><span className={`${bar} h-4 w-32`} /><span className={`${bar} h-12 w-full`} /><span className={`${bar} h-40 w-full`} /></div>
          <div className={`${card} space-y-3 p-5`}>
            <span className={`${bar} h-4 w-24`} />
            <div className="grid grid-cols-4 gap-2.5">{Array.from({ length: 4 }, (_, i) => <span key={i} className={`${bar} aspect-[3/4] w-full rounded-xl`} />)}</div>
          </div>
        </div>
        <div className="space-y-5">
          {[0, 1, 2].map(i => <div key={i} className={`${card} space-y-3 p-5`}><span className={`${bar} h-4 w-28`} /><span className={`${bar} h-14 w-full`} /></div>)}
        </div>
      </div>
    </div>
  );
}
