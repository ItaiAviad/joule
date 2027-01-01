import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Segmented } from '@/components/ui/Segmented';
import { APP_CONFIG } from '@/config/app';
import { formatCompactDateLabel } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { formatWeightValue, type BodyWeightUnitId } from '@/core/units';
import type { TrendWeightPoint } from '@/types/biometric';

const TREND_COLOR = APP_CONFIG.theme.accents.weightTrend;
const HEIGHT = 150;
const PAD = { left: 3, right: 38, top: 12, bottom: 20 };
/** A finger that stays this long marks a point; a shorter press may be the start of a page scroll */
const PRESS_MS = 110;
/** The mark stays this long after the finger lifts, so that a short tap can be read */
const LINGER_MS = 1500;

type ChartRangeId = '7d' | '14d' | '30d' | 'ytd' | 'all';

const RANGES: { id: ChartRangeId; label: string }[] = [
  { id: '7d', label: '7D' },
  { id: '14d', label: '14D' },
  { id: '30d', label: '30D' },
  { id: 'ytd', label: 'YTD' },
  { id: 'all', label: 'ALL' },
];

function pointsInRange(points: TrendWeightPoint[], range: ChartRangeId): TrendWeightPoint[] {
  if (range === 'all') return points;
  if (range === 'ytd') {
    const yearStart = `${(points[points.length - 1]?.date ?? '').slice(0, 4)}-01-01`;
    return points.filter((p) => p.date >= yearStart);
  }
  return points.slice(range === '7d' ? -7 : range === '14d' ? -14 : -30);
}

interface WeightTrendChartProps {
  points: TrendWeightPoint[];
  unit: BodyWeightUnitId;
  /** Date of the point under the finger; the caller shows its numbers */
  marked: string | null;
  onMark: (date: string | null) => void;
}

/** Trend line over scale dots. Its height is the same with no weight, one weight or many. */
export function WeightTrendChart({ points, unit, marked, onMark }: WeightTrendChartProps) {
  const [range, setRange] = useState<ChartRangeId>('30d');
  const sliced = useMemo(() => pointsInRange(points, range), [points, range]);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2.5 text-[0.72rem] font-medium text-zinc-400">
        <span className="flex shrink-0 items-center gap-1">
          <span className="h-1.5 w-3 rounded-full" style={{ backgroundColor: TREND_COLOR }} />
          Trend
        </span>
        <span className="flex shrink-0 items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" />
          Scale
        </span>
        <Segmented
          label="Chart range"
          size="sm"
          options={RANGES}
          value={range}
          onChange={setRange}
          className="ml-auto max-w-60 min-w-0 flex-1"
        />
      </div>

      {sliced.length < 2 ? (
        <div
          style={{ height: HEIGHT }}
          className="flex items-center justify-center rounded-xl bg-black/15 px-4 text-center text-xs text-zinc-400"
        >
          {points.length === 0
            ? 'Log a weight to start your trend'
            : points.length === 1
              ? 'Log one more weight to see your trend'
              : 'Choose a longer range'}
        </div>
      ) : (
        <Chart points={sliced} unit={unit} marked={marked} onMark={onMark} />
      )}
    </div>
  );
}

/** Where each point is, in pixels */
function layout(points: TrendWeightPoint[], width: number) {
  const values = points.flatMap((p) => [p.scaleKg, p.trendKg]);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const margin = Math.max(0.4, (high - low) * 0.18);
  const min = low - margin;
  const max = high + margin;
  const plotW = Math.max(1, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  return {
    ticks: [max, (max + min) / 2, min],
    bottom: PAD.top + plotH,
    xOf: (i: number) => PAD.left + (i / (points.length - 1)) * plotW,
    yOf: (kg: number) => PAD.top + (1 - (kg - min) / (max - min)) * plotH,
    /** The point nearest to a horizontal place */
    nearest: (x: number) =>
      Math.max(0, Math.min(points.length - 1, Math.round(((x - PAD.left) / plotW) * (points.length - 1)))),
  };
}
type Layout = ReturnType<typeof layout>;

function Chart({ points, unit, marked, onMark }: WeightTrendChartProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const at = useMemo(() => layout(points, width), [points, width]);

  useLayoutEffect(() => {
    const box = boxRef.current!;
    const measure = () => box.clientWidth && setWidth(box.clientWidth);
    measure();
    const size = new ResizeObserver(measure);
    size.observe(box);
    return () => size.disconnect();
  }, []);

  const gesture = useRef<{ x: number; on: boolean; date: string | null; timer: number }>({
    x: 0,
    on: false,
    date: null,
    timer: 0,
  });
  useEffect(() => () => window.clearTimeout(gesture.current.timer), []);

  const mark = (date: string | null) => {
    const g = gesture.current;
    if (date === g.date) return;
    g.date = date;
    if (date) haptics.tick();
    onMark(date);
  };
  const markAt = (clientX: number) => {
    gesture.current.on = true;
    mark(points[at.nearest(clientX - boxRef.current!.getBoundingClientRect().left)]!.date);
  };
  const later = (run: () => void, ms: number) => {
    window.clearTimeout(gesture.current.timer);
    gesture.current.timer = window.setTimeout(run, ms);
  };

  const onPointerDown = (e: PointerEvent) => {
    const g = gesture.current;
    if (!e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    g.x = e.clientX;
    g.on = false;
    later(() => markAt(g.x), PRESS_MS);
  };
  const onPointerMove = (e: PointerEvent) => {
    const g = gesture.current;
    if (!e.isPrimary || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    if (!g.on && Math.abs(e.clientX - g.x) < 5) return;
    window.clearTimeout(g.timer);
    markAt(e.clientX);
  };
  const onPointerUp = (e: PointerEvent) => {
    if (!e.isPrimary) return;
    markAt(e.clientX);
    later(() => mark(null), LINGER_MS);
  };
  // The page scrolls with this finger
  const onPointerCancel = () => {
    window.clearTimeout(gesture.current.timer);
    mark(null);
  };

  // The guide keeps its place while it fades away
  const markedIndex = marked ? points.findIndex((p) => p.date === marked) : -1;
  const shown = useRef(0);
  if (markedIndex >= 0) shown.current = markedIndex;
  const guide = Math.min(shown.current, points.length - 1);

  return (
    <div
      ref={boxRef}
      data-no-tab-swipe="true"
      style={{ height: HEIGHT, touchAction: 'pan-y' }}
      className="select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} className="block overflow-visible" role="img" aria-label="Weight trend">
          <Plot points={points} at={at} width={width} unit={unit} />
          <g
            style={{ opacity: markedIndex >= 0 ? 1 : 0, transition: 'opacity 160ms ease-out' }}
            transform={`translate(${at.xOf(guide)} 0)`}
          >
            <line y1={PAD.top} y2={at.bottom} stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
            <circle cy={at.yOf(points[guide]!.trendKg)} r="5.5" fill={TREND_COLOR} stroke="#FFFFFF" strokeWidth="1.5" />
            <circle cy={at.yOf(points[guide]!.scaleKg)} r="3.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1" />
          </g>
        </svg>
      )}
    </div>
  );
}

/** The drawing without the mark: it does not render again while a finger moves */
const Plot = memo(function Plot({
  points,
  at: { xOf, yOf, ticks, bottom },
  width,
  unit,
}: {
  points: TrendWeightPoint[];
  at: Layout;
  width: number;
  unit: BodyWeightUnitId;
}) {
  const last = points.length - 1;
  const line = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.trendKg).toFixed(1)}`)
    .join(' ');

  return (
    <>
      <defs>
        <linearGradient id="jouleTrendGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={TREND_COLOR} stopOpacity="0.24" />
          <stop offset="100%" stopColor={TREND_COLOR} stopOpacity="0" />
        </linearGradient>
      </defs>

      <g className="tabular" fill="#8B8B96" fontSize="9.5">
        {ticks.map((kg) => (
          <g key={kg}>
            <line x1={0} x2={xOf(last)} y1={yOf(kg)} y2={yOf(kg)} stroke="rgba(255,255,255,0.06)" />
            <text x={width} y={yOf(kg) + 3} textAnchor="end">
              {formatWeightValue(kg, unit)}
            </text>
          </g>
        ))}
        <text x={0} y={HEIGHT - 3}>
          {formatCompactDateLabel(points[0]!.date)}
        </text>
        <text x={xOf(last)} y={HEIGHT - 3} textAnchor="end">
          {formatCompactDateLabel(points[last]!.date)}
        </text>
      </g>

      <path d={`${line} L ${xOf(last)} ${bottom} L ${xOf(0)} ${bottom} Z`} fill="url(#jouleTrendGrad)" />

      {/* Ties each scale dot to the trend */}
      {points.map((p, i) => (
        <line
          key={p.date}
          x1={xOf(i)}
          x2={xOf(i)}
          y1={yOf(p.scaleKg)}
          y2={yOf(p.trendKg)}
          stroke="rgba(255,255,255,0.12)"
        />
      ))}

      <path d={line} fill="none" stroke={TREND_COLOR} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

      {points.map((p, i) => (
        <circle
          key={p.date}
          cx={xOf(i)}
          cy={yOf(p.scaleKg)}
          r={i === last ? 3.2 : 2.1}
          fill={i === last ? '#FFFFFF' : '#A1A1AA'}
          stroke="#000000"
        />
      ))}
    </>
  );
});
