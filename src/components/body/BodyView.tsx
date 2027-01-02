import { useMemo, useState } from 'react';
import { addDays, formatCompactDateLabel, toDateKey } from '@/core/dates';
import { computeSmartTdee, computeWeeklyRate, computeWeightTrend } from '@/core/tdee';
import { formatWeightValue, type BodyWeightUnitId } from '@/core/units';
import { haptics } from '@/core/haptics';
import { useStorePick } from '@/store/useAppStore';
import { TdeeComponentSheet } from './TdeeComponentSheet';
import { TDEE_PARTS, type TdeePartKey } from './tdeeParts';
import { WeightCard } from './WeightCard';
import type { WeightEntry } from '@/types/biometric';

interface BodyViewProps {
  /** Opens the weigh-in of the selected day, or a given one */
  onOpenWeighIn: (entry?: WeightEntry) => void;
}

/** Weight and expenditure as they were on the day selected in the date bar. */
export function BodyView({ onOpenWeighIn }: BodyViewProps) {
  const { weightEntries, foodLogs, profile, selectedDate } = useStorePick(
    'weightEntries',
    'foodLogs',
    'profile',
    'selectedDate'
  );
  const [inspectComponent, setInspectComponent] = useState<TdeePartKey | null>(null);

  const entries = useMemo(
    () => weightEntries.filter((w) => w.date <= selectedDate),
    [weightEntries, selectedDate]
  );
  const trend = useMemo(() => computeWeightTrend(entries), [entries]);
  const latest = trend[trend.length - 1];
  const weeklyRateKg = useMemo(() => computeWeeklyRate(trend, selectedDate), [trend, selectedDate]);
  const smart = useMemo(() => {
    const today = toDateKey();
    // A past day is complete, so its own food counts; today's does not yet
    const until = selectedDate < today ? addDays(selectedDate, 1) : today;
    return computeSmartTdee(profile, entries, foodLogs, until);
  }, [profile, entries, foodLogs, selectedDate]);

  const photoEntries = useMemo(
    () => weightEntries.filter((w) => w.photoDataUrl).sort((a, b) => b.date.localeCompare(a.date)),
    [weightEntries]
  );

  const weightUnit: BodyWeightUnitId = profile.weightUnit ?? 'kg';
  const measured = smart?.adaptive.avgIntakeKcal != null && [
    { label: 'kcal eaten', value: smart.adaptive.avgIntakeKcal.toLocaleString() },
    { label: 'kcal by formula', value: smart.formula.total.toLocaleString() },
    { label: 'measured', value: `${Math.round(smart.observedWeight * 100)}%` },
  ];

  return (
    <div className="space-y-4">
      <WeightCard
        entries={entries}
        trend={trend}
        weeklyRateKg={weeklyRateKg}
        selectedDate={selectedDate}
        unit={weightUnit}
        onWeighIn={() => onOpenWeighIn()}
      />

      {/* Unified Smart Expenditure & Reverse Decomposition */}
      <div className="card-expenditure space-y-4 rounded-2xl p-4">
        <div>
          <p className="text-[0.76rem] font-semibold text-[#FDBA74] uppercase">Expenditure</p>
          <p className={`tabular mt-1 text-3xl font-semibold ${smart ? 'text-white' : 'text-zinc-500'}`}>
            {smart ? smart.tdee.toLocaleString() : '—'}
            <span className="ml-1 text-xs font-normal text-zinc-500">kcal{smart?.adaptive.errorKcal != null && ` ± ${smart.adaptive.errorKcal}`}</span>
          </p>
        </div>

        {smart ? (
          <>
            {/* Each part's share of the total; a tap on a part explains it */}
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
              {TDEE_PARTS.filter(({ key }) => smart.breakdown[key] > 0).map(({ key, color }) => (
                <div
                  key={key}
                  // Borders are whole pixels of the screen, so every gap has the same width; a flex gap has not
                  className="border-l-2 border-transparent bg-clip-padding first:border-l-0"
                  style={{
                    width: `${(smart.breakdown[key] / smart.breakdown.total) * 100}%`,
                    backgroundColor: color,
                  }}
                />
              ))}
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              {TDEE_PARTS.map(({ key, label, color, tint }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setInspectComponent(key);
                  }}
                  className={`${tint} rounded-2xl px-1 pt-3 pb-2.5 active:scale-95`}
                >
                  <div className="tabular text-[0.95rem] leading-none font-semibold text-white">
                    {smart.breakdown[key].toLocaleString()}
                  </div>
                  <div className="mt-2 text-[0.72rem] leading-none font-semibold" style={{ color }}>
                    {label}
                  </div>
                </button>
              ))}
            </div>

            {/* What the weigh-ins and the food log say */}
            {measured ? (
              <div className="rounded-xl bg-white/[0.03] px-3 py-3 text-center">
                <div className="mb-2 grid grid-cols-3 gap-2">
                  {measured.map(({ label, value }) => (
                    <div key={label}>
                      <div className="tabular text-[0.84rem] leading-none font-semibold text-zinc-200">{value}</div>
                      <div className="mt-1.5 text-[0.7rem] leading-none whitespace-nowrap text-zinc-400">{label}</div>
                    </div>
                  ))}
                </div>
                <p className="text-[0.72rem] leading-4 text-zinc-500">{smart.adaptive.note}</p>
              </div>
            ) : (
              <p className="text-center text-[0.72rem] leading-4 text-zinc-500">{smart.adaptive.note}</p>
            )}
          </>
        ) : (
          <p className="text-xs text-zinc-500">Log a weight to calculate TDEE</p>
        )}
      </div>

      {photoEntries.length > 0 && (
        <div className="surface-card space-y-3 rounded-2xl p-4">
          <span className="section-label">Photos</span>
          <div data-scroll-x className="flex gap-2 overflow-x-auto">
            {photoEntries.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => onOpenWeighIn(w)}
                className="relative h-28 w-21 shrink-0 overflow-hidden rounded-xl bg-black/30 active:scale-95"
              >
                <img src={w.photoDataUrl} alt={`Progress ${w.date}`} className="h-full w-full object-cover" />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-1.5 pt-3 pb-1 text-left">
                  <div className="tabular text-[0.7rem] leading-tight font-semibold text-white">
                    {formatWeightValue(w.weightKg, weightUnit)} {weightUnit}
                  </div>
                  <div className="tabular text-[0.65rem] text-zinc-300">{formatCompactDateLabel(w.date)}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <TdeeComponentSheet
        component={inspectComponent}
        smart={smart}
        profile={profile}
        weightKg={latest?.trendKg ?? latest?.scaleKg ?? null}
        onClose={() => setInspectComponent(null)}
      />
    </div>
  );
}
