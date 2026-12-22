'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { Globe, MousePointerClick, Search as SearchIcon, ShoppingCart, CreditCard } from 'lucide-react';
import { brl } from '@/lib/money';
import { fmtInt, fmtPct } from '@/lib/admin/format';
import { liveVisitorsAction } from '@/lib/admin/actions/dashboard';
import { cx } from '../ui/basic';
import { Segmented } from '../ui/select';
import { DateRangePicker, type CompareMode } from '../ui/date-picker';
import { InfoTip } from '../ui/controls';

type Bucket = { t: string; revenue: number; orders: number; sessions: number; atc: number; checkout: number; purchase: number };
type Gran = 'hour' | 'day' | 'week' | 'month';
type Metric = 'revenue' | 'orders' | 'sessions';
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function bucketLabel(t: string, gran: Gran, long = false) {
  const [y, m, d] = t.slice(0, 10).split('-').map(Number);
  const h = Number(t.slice(11, 13));
  if (gran === 'hour') return long ? `${String(h).padStart(2, '0')}:00 – ${String(h).padStart(2, '0')}:59` : `${h}h`;
  if (gran === 'month') return long ? `${MONTHS[m - 1]} de ${y}` : `${MONTHS[m - 1]}`;
  if (gran === 'week') return long ? `Semana de ${d} ${MONTHS[m - 1]}` : `${d} ${MONTHS[m - 1]}`;
  const wd = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return long ? `${wd}, ${d} ${MONTHS[m - 1]} ${y}` : `${d} ${MONTHS[m - 1]}`;
}

/* ---------------- period picker bound to the URL ---------------- */

export function DashboardRange({ value, compare }: { value: { key: string; from: string; to: string }; compare: CompareMode }) {
  const router = useRouter();
  return (
    <DateRangePicker
      value={value}
      compare={compare}
      onCompare
      onApply={(v, cmp) => {
        const q = new URLSearchParams();
        if (v.key === 'custom') { q.set('p', 'custom'); q.set('de', v.from); q.set('ate', v.to); }
        else if (v.key !== '30') q.set('p', v.key);
        if (cmp && cmp !== 'prev') q.set('cmp', cmp);
        const qs = q.toString();
        router.push(qs ? `/admin/?${qs}` : '/admin/', { scroll: false });
      }}
    />
  );
}

/* ---------------- main chart ---------------- */

const METRICS: { value: Metric; label: string }[] = [{ value: 'revenue', label: 'Vendas' }, { value: 'orders', label: 'Pedidos' }, { value: 'sessions', label: 'Visitas' }];
const fmtMetric = (m: Metric, v: number) => (m === 'revenue' ? brl(v) : fmtInt(v));

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
const axisMoney = (cents: number) => {
  const r = cents / 100;
  if (r >= 1000) return `R$ ${(r / 1000).toLocaleString('pt-BR', { maximumFractionDigits: r >= 10000 ? 0 : 1 })} mil`;
  return `R$ ${Math.round(r).toLocaleString('pt-BR')}`;
};

export function SalesChart({ data, compare, gran, cmpLabel }: { data: Bucket[]; compare: Bucket[] | null; gran: Gran; cmpLabel: string }) {
  const [metric, setMetric] = useState<Metric>('revenue');
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const H = w < 500 ? 200 : 260, padL = metric === 'revenue' ? 70 : 34, padR = 8, padT = 12, padB = 26;
  const vals = data.map(d => d[metric]);
  const cvals = compare?.map(d => d[metric]) ?? [];
  const raw = Math.max(...vals, ...cvals, 0);
  // never below 4 units, so the 4 grid lines get different whole numbers; empty chart = R$ 0 to R$ 100
  const max = metric === 'revenue' ? (raw ? Math.max(4, niceMax(raw / 100)) * 100 : 10_000) : Math.ceil(Math.max(4, niceMax(raw)) / 4) * 4;
  const iw = w - padL - padR, ih = H - padT - padB;
  const n = data.length;
  const x = (i: number) => padL + (n <= 1 ? iw / 2 : (i * iw) / (n - 1));
  const y = (v: number) => padT + ih - (v / max) * ih;
  const pathOf = (s: number[]) => s.slice(0, n).map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const line = pathOf(vals);
  const area = n > 1 ? `${line} L${x(n - 1).toFixed(1)},${padT + ih} L${x(0).toFixed(1)},${padT + ih} Z` : '';
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => t * max);
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / (gran === 'hour' ? 34 : 58)))));
  const total = vals.reduce((a, b) => a + b, 0);
  const ctotal = cvals.reduce((a, b) => a + b, 0);

  function onMove(e: React.PointerEvent<SVGRectElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const i = n <= 1 ? 0 : Math.round(((e.clientX - r.left) / r.width) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  }
  const h = hover != null ? data[hover] : null;
  const hc = hover != null && compare ? compare[hover] : null;
  const delta = (a: number, b: number) => (b ? ((a - b) / b) * 100 : null);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-gray-500">{metric === 'revenue' ? 'Vendas ao longo do tempo' : metric === 'orders' ? 'Pedidos ao longo do tempo' : 'Visitas ao longo do tempo'}</p>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5">
            <p className="text-2xl font-semibold tabular-nums tracking-tight text-gray-900">{fmtMetric(metric, total)}</p>
            {compare && <DeltaPill cur={total} prev={ctotal} />}
          </div>
        </div>
        <Segmented value={metric} onChange={setMetric} options={METRICS} size="sm" layoutId="dash-metric" />
      </div>
      <div ref={wrap} className="relative">
        <svg width={w} height={H} className="block touch-pan-y" role="img" aria-label="Gráfico de vendas no período">
          <defs>
            <linearGradient id="trend-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#7a2e3f" stopOpacity="0.20" />
              <stop offset="100%" stopColor="#7a2e3f" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map(t => (
            <g key={t}>
              <line x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#e5e7eb' : '#f2f0f0'} />
              <text x={padL - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-gray-400 text-[10.5px] tabular-nums">
                {metric === 'revenue' ? axisMoney(t) : fmtInt(Math.round(t))}
              </text>
            </g>
          ))}
          {data.map((d, i) => ((i % labelEvery === 0 && n - 1 - i >= labelEvery) || i === n - 1) && (
            <text key={d.t} x={x(i)} y={H - 7} textAnchor={i === n - 1 && n > 1 ? 'end' : i === 0 && n > 1 ? 'start' : 'middle'} className="fill-gray-400 text-[10.5px]">{bucketLabel(d.t, gran)}</text>
          ))}
          {compare && cvals.length > 1 && (
            <path d={pathOf(cvals)} fill="none" stroke="#a3a9b3" strokeWidth={1.5} strokeDasharray="4 4" strokeLinejoin="round" />
          )}
          <motion.path key={metric + 'a'} d={area} fill="url(#trend-fill)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }} />
          <motion.path key={metric + 'l'} d={line} fill="none" stroke="#7a2e3f" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7, ease: 'easeOut' }} />
          {n === 1 && <circle cx={x(0)} cy={y(vals[0])} r={4} fill="#7a2e3f" />}
          {h && hover != null && (
            <g pointerEvents="none">
              <line x1={x(hover)} x2={x(hover)} y1={padT} y2={padT + ih} stroke="#9ca3af" strokeDasharray="3 3" />
              {hc && <circle cx={x(hover)} cy={y(hc[metric])} r={4} fill="#fff" stroke="#a3a9b3" strokeWidth={2} />}
              <circle cx={x(hover)} cy={y(h[metric])} r={5} fill="#7a2e3f" stroke="#fff" strokeWidth={2} />
            </g>
          )}
          <rect x={padL} y={padT} width={Math.max(1, iw)} height={ih} fill="transparent" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)} />
        </svg>
        <AnimatePresence>
          {h && hover != null && (
            <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}
              className="pointer-events-none absolute top-0 z-10 w-56 rounded-xl border border-gray-200 bg-white p-3 text-xs shadow-xl"
              style={{ left: Math.min(Math.max(x(hover) + 12, 0), w - 228) }}>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-gray-600"><span className="h-0.5 w-3 rounded-full bg-[#7a2e3f]" />{bucketLabel(h.t, gran, true)}</span>
              </div>
              <p className="mt-0.5 text-base font-semibold tabular-nums text-gray-900">{fmtMetric(metric, h[metric])}</p>
              {hc && (
                <>
                  <div className="mt-2 flex items-center gap-1.5 text-gray-500"><span className="h-0 w-3 border-t border-dashed border-gray-400" />{bucketLabel(hc.t, gran, true)}</div>
                  <p className="mt-0.5 font-semibold tabular-nums text-gray-600">{fmtMetric(metric, hc[metric])}</p>
                  {delta(h[metric], hc[metric]) != null && <div className="mt-1.5"><DeltaPill cur={h[metric]} prev={hc[metric]} /></div>}
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {compare && (
        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-gray-500">
          <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded-full bg-[#7a2e3f]" /> Período escolhido</span>
          <span className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-gray-400" /> Comparado com {cmpLabel}</span>
        </div>
      )}
    </div>
  );
}

export function DeltaPill({ cur, prev, invert }: { cur: number; prev: number; invert?: boolean }) {
  if (!prev && !cur) return <span className="text-xs text-gray-400">—</span>;
  if (!prev) return <span className="inline-flex items-center rounded-full bg-emerald-50 px-1.5 py-px text-xs font-medium text-emerald-700">novo</span>;
  const d = ((cur - prev) / prev) * 100;
  const flat = Math.abs(d) < 0.5;
  const good = invert ? d < 0 : d > 0;
  return (
    <span className={cx('inline-flex items-center gap-0.5 rounded-full px-1.5 py-px text-xs font-semibold tabular-nums', flat ? 'bg-gray-100 text-gray-600' : good ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700')}>
      {flat ? '=' : d > 0 ? '↑' : '↓'} {fmtPct(Math.abs(d), Math.abs(d) < 10 ? 1 : 0)}
    </span>
  );
}

/* ---------------- funnel ---------------- */

const FUNNEL_ICON = [Globe, SearchIcon, ShoppingCart, CreditCard, MousePointerClick];
export function Funnel({ steps }: { steps: { label: string; value: number; help: string }[] }) {
  const top = Math.max(1, steps[0]?.value ?? 1);
  return (
    <ol className="space-y-3.5">
      {steps.map((s, i) => {
        const pct = (s.value / top) * 100;
        const prev = i > 0 ? steps[i - 1].value : null;
        const lost = prev ? prev - s.value : 0;
        const Icon = FUNNEL_ICON[i] ?? Globe;
        return (
          <li key={s.label}>
            <div className="mb-1.5 flex items-center gap-2 text-[13px]">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-gray-100 text-gray-500"><Icon className="h-3.5 w-3.5" /></span>
              <span className="min-w-0 flex-1 truncate text-gray-700">{s.label}</span>
              <InfoTip text={s.help} />
              <b className="w-14 shrink-0 text-right font-semibold tabular-nums text-gray-900">{fmtInt(s.value)}</b>
            </div>
            <div className="ml-8 h-2 overflow-hidden rounded-full bg-gray-100">
              <motion.div className="h-full rounded-full" style={{ background: i === steps.length - 1 ? '#7a2e3f' : '#cf98a1' }} initial={{ width: 0 }} animate={{ width: `${Math.max(pct, s.value ? 1.5 : 0)}%` }} transition={{ duration: 0.7, delay: i * 0.07, ease: 'easeOut' }} />
            </div>
            {prev != null && prev > 0 && (
              <p className="ml-8 mt-1 text-[11px] text-gray-400">{fmtPct((s.value / prev) * 100, 0)} continuaram{lost > 0 ? ` · ${fmtInt(lost)} desistiram aqui` : ''}</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/* ---------------- where sales come from ---------------- */

type UtmRow = { source: string; medium: string; campaign: string; sessions: number; orders: number; revenue: number };
const SOURCE: Record<string, { label: string; color: string; mark: string }> = {
  instagram: { label: 'Instagram', color: '#d6249f', mark: 'IG' },
  facebook: { label: 'Facebook / anúncios Meta', color: '#1877f2', mark: 'f' },
  google: { label: 'Google', color: '#ea4335', mark: 'G' },
  tiktok: { label: 'TikTok', color: '#111111', mark: '♪' },
  whatsapp: { label: 'WhatsApp', color: '#25d366', mark: 'W' },
  '(direto)': { label: 'Direto (digitou o endereço ou link salvo)', color: '#6b7280', mark: '→' },
};
const srcInfo = (s: string) => SOURCE[s] ?? { label: s.charAt(0).toUpperCase() + s.slice(1), color: '#7a2e3f', mark: s.slice(0, 1).toUpperCase() };

export function SourcesTable({ rows }: { rows: UtmRow[] }) {
  const [group, setGroup] = useState<'source' | 'campaign'>('source');
  const grouped = useMemo(() => {
    const m = new Map<string, { key: string; source: string; label: string; sub?: string; sessions: number; orders: number; revenue: number }>();
    for (const r of rows) {
      const key = group === 'source' ? r.source : `${r.campaign}|${r.source}`;
      const cur = m.get(key) ?? {
        key, source: r.source, label: group === 'source' ? srcInfo(r.source).label : r.campaign === '—' ? 'Sem campanha' : r.campaign,
        sub: group === 'campaign' ? srcInfo(r.source).label : undefined, sessions: 0, orders: 0, revenue: 0,
      };
      cur.sessions += r.sessions; cur.orders += r.orders; cur.revenue += r.revenue;
      m.set(key, cur);
    }
    return [...m.values()].sort((a, b) => b.revenue - a.revenue || b.sessions - a.sessions);
  }, [rows, group]);
  const totalRev = Math.max(1, grouped.reduce((s, g) => s + g.revenue, 0));

  return (
    <div>
      <Segmented value={group} onChange={setGroup} size="sm" layoutId="src-group" className="mb-3" options={[{ value: 'source', label: 'Por lugar' }, { value: 'campaign', label: 'Por campanha' }]} />
      {grouped.length === 0 ? <p className="py-8 text-center text-[13px] text-gray-500">Nenhuma visita registrada neste período.</p> : (
        <ul className="divide-y divide-gray-100">
          {grouped.slice(0, 8).map(g => {
            const s = srcInfo(g.source);
            const share = (g.revenue / totalRev) * 100;
            return (
              <li key={g.key} className="flex items-center gap-3 py-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[11px] font-bold text-white" style={{ background: s.color }}>{s.mark}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-[13px] font-medium text-gray-900">{g.label}</p>
                    <p className="shrink-0 text-[13px] font-semibold tabular-nums text-gray-900">{brl(g.revenue)}</p>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full" style={{ width: `${share}%`, background: s.color, opacity: 0.75 }} /></div>
                    <p className="shrink-0 text-[11px] tabular-nums text-gray-500">{fmtInt(g.sessions)} {g.sessions === 1 ? 'visita' : 'visitas'} · {g.orders} {g.orders === 1 ? 'venda' : 'vendas'}{g.sub ? ` · ${g.sub}` : ''}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ---------------- live visitors ---------------- */

type Live = { now: number; carts: number; checkout: number; pages: { path: string; n: number }[] };
export function LiveVisitors({ initial }: { initial: Live }) {
  const [live, setLive] = useState(initial);
  useEffect(() => {
    const tick = async () => {
      if (document.visibilityState !== 'visible') return;
      try { const r = await liveVisitorsAction(); if (r?.ok && r.data) setLive(r.data); } catch { /* keep last */ }
    };
    const t = setInterval(tick, 15_000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1.5">
        <span className="relative flex h-2.5 w-2.5"><span className={cx('absolute inline-flex h-full w-full rounded-full opacity-60', live.now > 0 && 'animate-ping bg-emerald-400')} /><span className={cx('relative inline-flex h-2.5 w-2.5 rounded-full', live.now > 0 ? 'bg-emerald-500' : 'bg-gray-300')} /></span>
        <p className="text-[13px] font-medium text-gray-600">Na loja agora</p>
        <InfoTip text="Pessoas que mexeram na loja nos últimos 5 minutos. Atualiza sozinho a cada 15 segundos." />
      </div>
      <motion.p key={live.now} initial={{ opacity: 0.4, y: -2 }} animate={{ opacity: 1, y: 0 }} className="mt-1.5 text-2xl font-semibold tabular-nums tracking-tight text-gray-900">
        {fmtInt(live.now)} <span className="text-sm font-normal text-gray-500">{live.now === 1 ? 'pessoa' : 'pessoas'}</span>
      </motion.p>
      <p className="mt-1 text-xs text-gray-500">{live.carts} com carrinho · {live.checkout} pagando</p>
      {live.pages.length > 0 && (
        <ul className="mt-auto space-y-0.5 pt-2 text-[11px] text-gray-500">
          {live.pages.slice(0, 2).map(p => <li key={p.path} className="flex justify-between gap-2"><span className="truncate">{p.path === '/' ? 'Página inicial' : p.path.replace(/^\/produtos\//, '').replace(/[-/]+/g, ' ').trim()}</span><span className="tabular-nums">{p.n}</span></li>)}
        </ul>
      )}
    </div>
  );
}
