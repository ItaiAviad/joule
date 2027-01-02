import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { WeightTrendChart } from '@/components/ui/WeightTrendChart';
import { formatCompactDateLabel, formatDay } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { formatWeightValue, type BodyWeightUnitId } from '@/core/units';
import type { TrendWeightPoint, WeightEntry } from '@/types/biometric';

interface WeightCardProps {
  /** Weigh-ins up to the selected day, and their trend */
  entries: WeightEntry[];
  trend: TrendWeightPoint[];
  /** Null until the weigh-ins can show it */
  weeklyRateKg: number | null;
  selectedDate: string;
  unit: BodyWeightUnitId;
  onWeighIn: () => void;
}

/**
 * Trend weight of the selected day, or of the chart point under the finger.
 * Every line keeps its place when it is empty, so the card never changes height.
 */
export function WeightCard({ entries, trend, weeklyRateKg, selectedDate, unit, onWeighIn }: WeightCardProps) {
  const [marked, setMarked] = useState<string | null>(null);
  const markedPoint = marked ? trend.find((p) => p.date === marked) : undefined;
  const point = markedPoint ?? trend[trend.length - 1];
  const entry = point && entries.find((w) => w.date === point.date);
  const isDayEntry = entry?.date === selectedDate;
  const hasDayEntry = entries.some((w) => w.date === selectedDate);

  return (
    <div className="card-weight rounded-2xl p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[0.76rem] font-semibold text-accent-pale uppercase">Weight</p>
          <p className={`tabular mt-1 text-3xl font-semibold ${point ? 'text-white' : 'text-zinc-500'}`}>
            {point ? formatWeightValue(point.trendKg, unit) : '—'}
            <span className="ml-1 text-xs font-normal text-zinc-500">{unit} trend</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onWeighIn();
          }}
          className="glass-btn flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-white active:scale-95 [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:text-accent-pale"
        >
          {hasDayEntry ? <Pencil /> : <Plus className="stroke-[2.5]" />}
          <span>Weigh-in</span>
        </button>
      </div>

      <div className="tabular mt-0.5 flex h-4 items-center text-xs whitespace-pre text-zinc-400">
        {point && (
          <>
            <span className="shrink-0">
              Scale {formatWeightValue(point.scaleKg, unit)} ({point.deltaFromTrend >= 0 ? '+' : ''}
              {formatWeightValue(point.deltaFromTrend, unit)})
              {(markedPoint || isDayEntry) && entry?.bodyFatPercent !== undefined && ` · ${entry.bodyFatPercent}% fat`}
            </span>
            {(markedPoint || !isDayEntry) && (
              <span className={`shrink-0 ${markedPoint ? 'text-white' : ''}`}>
                {' · '}
                {/* Beside the weekly rate there is no room for a year; the chart below shows it */}
                {markedPoint ? formatCompactDateLabel(point.date) : formatDay(point.date)}
              </span>
            )}
            {!markedPoint && isDayEntry && entry?.note && (
              <>
                <span>{' · '}</span>
                {/* The weigh-in shows the full note */}
                <span dir="auto" className="min-w-0 truncate text-zinc-500">
                  {entry.note}
                </span>
              </>
            )}
            {!markedPoint && weeklyRateKg !== null && (
              <span className="ml-auto shrink-0 pl-2 text-zinc-200">
                {weeklyRateKg > 0 ? '+' : ''}
                {formatWeightValue(weeklyRateKg, unit, 2)}
                <span className="text-zinc-500"> {unit} / wk</span>
              </span>
            )}
          </>
        )}
      </div>

      <div className="mt-3">
        <WeightTrendChart points={trend} unit={unit} marked={marked} onMark={setMarked} />
      </div>
    </div>
  );
}
