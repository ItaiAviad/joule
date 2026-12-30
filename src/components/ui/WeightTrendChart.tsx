import { useState } from 'react';
import { APP_CONFIG } from '@/config/app';
import type { TrendWeightPoint } from '@/types/biometric';

interface WeightTrendChartProps {
  points: TrendWeightPoint[];
  height?: number;
}

const RANGES = [
  { id: 7, label: '7D' },
  { id: 14, label: '14D' },
  { id: 30, label: '30D' },
  { id: 0, label: 'ALL' },
] as const;

export function WeightTrendChart({ points, height = 148 }: WeightTrendChartProps) {
  const [rangeDays, setRangeDays] = useState<number>(30);
  const sliced = rangeDays === 0 ? points : points.slice(-rangeDays);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 text-[10px] font-medium text-zinc-500">
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-3 rounded-full bg-[#38BDF8]" />
            Trend
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" />
            Scale
          </span>
        </div>

        <div className="flex items-center gap-0.5 rounded-lg bg-white/[0.04] p-0.5">
          {RANGES.map((r) => (
            <button
              key={r.label}
              type="button"
              onClick={() => setRangeDays(r.id)}
              className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition duration-100 ${
                rangeDays === r.id
                  ? 'bg-white/[0.12] text-white'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {sliced.length < 2 ? (
        <div
          style={{ height }}
          className="flex items-center justify-center rounded-xl border border-dashed border-white/[0.08] bg-white/[0.01] text-xs text-zinc-500"
        >
          Log 2+ weigh-ins to plot scale vs. trend weight
        </div>
      ) : (
        <ChartSvg points={sliced} height={height} />
      )}
    </div>
  );
}

function ChartSvg({ points, height }: { points: TrendWeightPoint[]; height: number }) {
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
              {t.toFixed(1)}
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
