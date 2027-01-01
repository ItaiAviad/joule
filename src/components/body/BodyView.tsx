import { useMemo, useState } from 'react';
import { Flame, Pencil, Plus } from 'lucide-react';
import { addDays, formatCompactDateLabel, toDateKey } from '@/core/dates';
import { computeSmartTdee, computeWeightTrend, resolveDailySteps } from '@/core/tdee';
import { formatWeightValue, type BodyWeightUnitId } from '@/core/units';
import { haptics } from '@/core/haptics';
import { useStorePick } from '@/store/useAppStore';
import { WeightTrendChart } from '@/components/ui/WeightTrendChart';
import { ActivityControls } from './ActivityControls';
import { TdeeComponentSheet, type TdeeComponentKey } from './TdeeComponentSheet';
import type { WeightEntry } from '@/types/biometric';

interface BodyViewProps {
  /** Opens the weigh-in of the selected day, or a given one */
  onOpenWeighIn: (entry?: WeightEntry) => void;
}

/** Weight and expenditure as they were on the day selected in the date bar. */
export function BodyView({ onOpenWeighIn }: BodyViewProps) {
  const { weightEntries, foodLogs, profile, updateProfile, selectedDate } = useStorePick(
    'weightEntries',
    'foodLogs',
    'profile',
    'updateProfile',
    'selectedDate'
  );
  const [inspectComponent, setInspectComponent] = useState<TdeeComponentKey | null>(null);

  const entries = useMemo(
    () => weightEntries.filter((w) => w.date <= selectedDate),
    [weightEntries, selectedDate]
  );
  const trend = useMemo(() => computeWeightTrend(entries), [entries]);
  const latest = trend[trend.length - 1];
  const dayEntry = entries.find((w) => w.date === selectedDate);
  const smart = useMemo(() => {
    const today = toDateKey();
    // A past day is complete, so its own food counts; today's does not yet
    const until = selectedDate < today ? addDays(selectedDate, 1) : today;
    return computeSmartTdee(profile, entries, foodLogs, 14, until);
  }, [profile, entries, foodLogs, selectedDate]);

  const photoEntries = useMemo(
    () => weightEntries.filter((w) => w.photoDataUrl).sort((a, b) => b.date.localeCompare(a.date)),
    [weightEntries]
  );

  const currentSteps = resolveDailySteps(profile);
  const currentWorkouts = profile.workoutsPerWeek ?? 3;
  const weightUnit: BodyWeightUnitId = profile.weightUnit ?? 'kg';

  return (
    <div className="space-y-4">
      {/* Weight & Trend Chart */}
      <div className="card-weight rounded-2xl p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[0.76rem] font-semibold tracking-wider text-accent-pale uppercase">
              Weight
            </p>
            <div className="mt-1 space-y-0.5">
              <span className="tabular block text-3xl font-semibold text-white">
                {latest ? formatWeightValue(latest.trendKg, weightUnit) : '—'}
                <span className="ml-1 text-xs font-normal text-zinc-500">{weightUnit} trend</span>
              </span>
              {latest && (
                <span className="tabular block text-xs text-zinc-400">
                  Scale {formatWeightValue(latest.scaleKg, weightUnit)} (
                  {latest.deltaFromTrend >= 0 ? '+' : ''}
                  {formatWeightValue(latest.deltaFromTrend, weightUnit, 2)})
                  {dayEntry
                    ? dayEntry.bodyFatPercent !== undefined && ` · ${dayEntry.bodyFatPercent}% fat`
                    : ` · ${formatCompactDateLabel(latest.date)}`}
                </span>
              )}
              {dayEntry?.note && (
                <span dir="auto" className="block text-xs break-words text-zinc-500">
                  {dayEntry.note}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onOpenWeighIn();
            }}
            className="glass-btn flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-white active:scale-95 [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:text-accent-pale"
          >
            {dayEntry ? <Pencil /> : <Plus className="stroke-[2.5]" />}
            <span>Weigh-in</span>
          </button>
        </div>

        <div className="mt-4">
          <WeightTrendChart points={trend} height={150} />
        </div>
      </div>

      {/* Unified Smart Expenditure & Reverse Decomposition */}
      <div className="card-expenditure space-y-4 rounded-2xl p-4">
        <div className="flex items-start justify-between">
          <div>
            <span className="text-[0.76rem] font-semibold tracking-wider text-[#FDBA74] uppercase">
              Expenditure
            </span>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="tabular text-3xl font-semibold text-white">
                {smart ? smart.tdee.toLocaleString() : '—'}
              </span>
              <span className="text-xs text-zinc-500">kcal</span>
            </div>
          </div>
          <Flame className="h-5 w-5 text-[#FB7299]" />
        </div>

        {smart ? (
          <>
            {/* Stacked BMR + NEAT + EAT + TEF bar decomposed from actual TDEE */}
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                style={{ width: `${(smart.breakdown.bmr / smart.breakdown.total) * 100}%` }}
                className="bg-[#5B8DEF]"
              />
              <div
                style={{ width: `${(smart.breakdown.neat / smart.breakdown.total) * 100}%` }}
                className="bg-sky-400"
              />
              <div
                style={{ width: `${(smart.breakdown.eat / smart.breakdown.total) * 100}%` }}
                className="bg-emerald-400"
              />
              <div
                style={{ width: `${(smart.breakdown.tef / smart.breakdown.total) * 100}%` }}
                className="bg-amber-400"
              />
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-center">
              {(
                [
                  { key: 'bmr', label: 'BMR', val: smart.breakdown.bmr, color: 'text-[#5B8DEF]' },
                  { key: 'neat', label: 'NEAT', val: smart.breakdown.neat, color: 'text-sky-400' },
                  { key: 'eat', label: 'EAT', val: smart.breakdown.eat, color: 'text-emerald-400' },
                  { key: 'tef', label: 'TEF', val: smart.breakdown.tef, color: 'text-amber-400' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setInspectComponent(item.key);
                  }}
                  className="glass-tile rounded-xl py-2 active:scale-95"
                >
                  <div className={`text-[0.7rem] font-medium ${item.color}`}>{item.label}</div>
                  <div className="tabular text-xs font-semibold text-white">{item.val}</div>
                </button>
              ))}
            </div>

            {/* Adaptive data telemetry */}
            <div className="rounded-xl bg-white/[0.03] px-3 py-2.5 text-[0.76rem] text-zinc-400">
              <div className="flex items-center justify-between">
                <span>{smart.adaptive.note}</span>
                {smart.observedTdee && (
                  <span className="tabular font-semibold text-zinc-200">
                    Raw {smart.observedTdee}
                  </span>
                )}
              </div>
              {smart.adaptive.avgIntakeKcal !== null && (
                <div className="tabular mt-1.5 flex items-center justify-between border-t border-white/[0.05] pt-1.5 text-zinc-300">
                  <span>Avg {smart.adaptive.avgIntakeKcal} kcal</span>
                  <span>
                    Rate {smart.adaptive.weeklyRateKg && smart.adaptive.weeklyRateKg > 0 ? '+' : ''}
                    {smart.adaptive.weeklyRateKg !== null
                      ? formatWeightValue(smart.adaptive.weeklyRateKg, weightUnit, 2)
                      : '0'}{' '}
                    {weightUnit}/wk
                  </span>
                </div>
              )}
            </div>
          </>
        ) : (
          <p className="text-xs text-zinc-500">Log a weight to calculate TDEE</p>
        )}

        {/* Shared Daily Steps + Workouts / Week controls */}
        <div className="pt-1">
          <ActivityControls
            steps={currentSteps}
            workouts={currentWorkouts}
            onChangeSteps={(s) => void updateProfile({ dailySteps: s, useManualTdeeKcal: false })}
            onChangeWorkouts={(w) =>
              void updateProfile({ workoutsPerWeek: w, useManualTdeeKcal: false })
            }
          />
        </div>
      </div>

      {photoEntries.length > 0 && (
        <div className="surface-card space-y-3 rounded-2xl p-4">
          <span className="section-label">Photos</span>
          <div className="no-scrollbar flex gap-2 overflow-x-auto">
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
