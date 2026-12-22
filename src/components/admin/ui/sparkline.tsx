// Tiny trend line for KPI cards (server-safe: no hooks). Comparison series is drawn dashed.
import { useId } from 'react';

export function Sparkline({ data, compare, width = 120, height = 36, color = '#7a2e3f', className }: {
  data: number[]; compare?: number[] | null; width?: number; height?: number; color?: string; className?: string;
}) {
  const id = useId().replace(/:/g, '');
  const all = [...data, ...(compare ?? [])];
  const max = Math.max(1e-9, ...all);
  const n = Math.max(data.length, compare?.length ?? 0);
  const x = (i: number) => (n <= 1 ? width / 2 : (i / (n - 1)) * (width - 2) + 1);
  const y = (v: number) => height - 2 - (v / max) * (height - 6);
  const path = (s: number[]) => s.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const line = path(data);
  const area = data.length > 1 ? `${line} L${x(data.length - 1).toFixed(1)},${height} L${x(0).toFixed(1)},${height} Z` : '';
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} preserveAspectRatio="none" className={className} aria-hidden>
      <defs>
        <linearGradient id={`sg-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity=".18" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {compare && compare.length > 1 && <path d={path(compare)} fill="none" stroke="#9ca3af" strokeWidth={1.25} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />}
      {area && <path d={area} fill={`url(#sg-${id})`} />}
      <path d={line} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
