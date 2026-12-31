import { useState } from 'react';
import { APP_CONFIG } from '@/config/app';
import { haptics } from '@/core/haptics';
import { formatWeightValue, type BodyWeightUnitId } from '@/core/units';
import { useAppStore } from '@/store/useAppStore';
import type { TrendWeightPoint } from '@/types/biometric';

interface WeightTrendChartProps {
  points: TrendWeightPoint[];
  height?: number;
}

type ChartRangeId = '7d' | '14d' | '30d' | 'ytd' | 'all';

const RANGES: { id: ChartRangeId; label: string }[] = [
  { id: '7d', label: '7D' },
  { id: '14d', label: '14D' },
  { id: '30d', label: '30D' },
  { id: 'ytd', label: 'YTD' },
  { id: 'all', label: 'ALL' },
];

export function WeightTrendChart({ points, height = 148 }: WeightTrendChartProps) {
  const { profile } = useAppStore();
  const unit: BodyWeightUnitId = profile.weightUnit ?? 'kg';
  const [range, setRange] = useState<ChartRangeId>('30d');

  const sliced = (() => {
    if (range === 'all') return points;
    if (range === 'ytd') {
      const yearStart = `${new Date().getFullYear()}-01-01`;
      return points.filter((p) => p.date >= yearStart);
    }
    const days = range === '7d' ? 7 : range === '14d' ? 14 : 30;
    return points.slice(-days);
  })();

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 text-[0.76rem] font-medium text-zinc-400">
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-3 rounded-full bg-[#9D7BFF]" />
          Trend
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" />
          Scale
        </span>
      </div>

      {sliced.length < 2 ? (
        <div
          style={{ height }}
          className="flex items-center justify-center rounded-xl bg-black/20 text-xs text-zinc-400"
        >
          Log at least 2 weights to show chart
        </div>
      ) : (
        <ChartSvg points={sliced} height={height} unit={unit} />
      )}

      <div className="grid grid-cols-5 gap-1 rounded-2xl bg-black/25 p-1">
        {RANGES.map((r) => {
          const active = range === r.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                haptics.tap();
                setRange(r.id);
              }}
              className={`flex h-9 items-center justify-center rounded-xl text-xs font-semibold active:scale-95 ${
                active
                  ? 'bg-white/[0.14] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {r.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ChartSvg({
  points,
  height,
  unit,
}: {
  points: TrendWeightPoint[];
  height: number;
  unit: BodyWeightUnitId;
}) {
  const width = 340;
  const padL = 6;
  const padR = 38;
  const padT = 12;
  const padB = 20;

  const allVals = points.flatMap((p) => [p.scaleKg, p.trendKg]);
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const margin = Math.max(0.4, (rawMax - rawMin) * 0.18);
  const min = rawMin - margin;
  const max = rawMax + margin;
  const span = Math.max(0.5, max - min);

  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const xOf = (i: number) =>
    padL + (i / Math.max(1, points.length - 1)) * plotW;
  const yOf = (v: number) =>
    padT + (1 - (v - min) / span) * plotH;

  const trendPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.trendKg).toFixed(1)}`)
    .join(' ');

  const areaPath = `${trendPath} L ${xOf(points.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xOf(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const yTicks = [max, (max + min) / 2, min];
  const firstDate = points[0]?.date.slice(5) ?? '';
  const lastDate = points[points.length - 1]?.date.slice(5) ?? '';

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible" style={{ height }}>
      <defs>
        <linearGradient id="jouleTrendGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={APP_CONFIG.theme.accents.weightTrend} stopOpacity="0.24" />
          <stop offset="100%" stopColor={APP_CONFIG.theme.accents.weightTrend} stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Subtle horizontal gridlines + right Y ticks */}
      {yTicks.map((t, idx) => {
        const y = yOf(t);
        return (
          <g key={idx}>
            <line
              x1={padL}
              x2={width - padR}
              y1={y}
              y2={y}
              stroke="rgba(255,255,255,0.06)"
              strokeWidth="1"
            />
            <text
              x={width - padR + 6}
              y={y + 3}
              fill="#71717A"
              fontSize="9.5"
              className="tabular"
            >
              {formatWeightValue(t, unit)}
            </text>
          </g>
        );
      })}

      {/* Trend gradient area */}
      <path d={areaPath} fill="url(#jouleTrendGrad)" />

      {/* Vertical tether lines from scale dot to trend curve */}
      {points.map((p, i) => (
        <line
          key={`t_${p.date}`}
          x1={xOf(i)}
          x2={xOf(i)}
          y1={yOf(p.scaleKg)}
          y2={yOf(p.trendKg)}
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1"
        />
      ))}

      {/* Smooth EWMA Trend line */}
      <path
        d={trendPath}
        fill="none"
        stroke={APP_CONFIG.theme.accents.weightTrend}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Scale weight scatter points */}
      {points.map((p, i) => (
        <circle
          key={p.date}
          cx={xOf(i)}
          cy={yOf(p.scaleKg)}
          r={i === points.length - 1 ? 3.2 : 2.1}
          fill={i === points.length - 1 ? '#FFFFFF' : '#A1A1AA'}
          stroke="#000000"
          strokeWidth="1"
        />
      ))}

      {/* X-axis start/end dates */}
      <text x={padL} y={height - 3} fill="#52525B" fontSize="9.5" className="tabular">
        {firstDate}
      </text>
      <text
        x={width - padR}
        y={height - 3}
        textAnchor="end"
        fill="#52525B"
        fontSize="9.5"
        className="tabular"
      >
        {lastDate}
      </text>
    </svg>
  );
}
