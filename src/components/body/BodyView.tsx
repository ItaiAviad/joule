import { useMemo, useState } from 'react';
import { Flame } from 'lucide-react';
import { addDays, formatCompactDateLabel, toDateKey } from '@/core/dates';
import { computeSmartTdee, computeWeightTrend, resolveDailySteps } from '@/core/tdee';
import { formatWeightValue, type BodyWeightUnitId } from '@/core/units';
import { haptics } from '@/core/haptics';
import { useStorePick } from '@/store/useAppStore';
import { ManualActivity } from './ManualActivity';
import { ActivityControls } from './ActivityControls';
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
  const { weightEntries, foodLogs, profile, updateProfile, selectedDate } = useStorePick(
    'weightEntries',
    'foodLogs',
    'profile',
    'updateProfile',
    'selectedDate'
  );
  const [inspectComponent, setInspectComponent] = useState<TdeePartKey | null>(null);

  const entries = useMemo(
    () => weightEntries.filter((w) => w.date <= selectedDate),
    [weightEntries, selectedDate]
  );
  const trend = useMemo(() => computeWeightTrend(entries), [entries]);
  const latest = trend[trend.length - 1];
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
      <WeightCard
        entries={entries}
        trend={trend}
        selectedDate={selectedDate}
        unit={weightUnit}
        onWeighIn={() => onOpenWeighIn()}
      />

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
            {/* Each part's share of the total; a tap on a part explains it */}
            <div className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-white/[0.06]">
              {TDEE_PARTS.map(({ key, color }) => (
                <div
                  key={key}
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

            {/* Adaptive data telemetry */}
            <div className="rounded-xl bg-white/[0.03] px-3 py-2.5 text-[0.76rem] text-zinc-400">
              <div className="flex items-center justify-between">
                <span>{smart.adaptive.note}</span>
                {smart.observedTdee && (
                  <span className="tabular font-semibold text-zinc-200">
                    Raw {smart.observedTdee.toLocaleString()}
                  </span>
                )}
              </div>
              {smart.adaptive.avgIntakeKcal !== null && (
                <div className="tabular mt-1.5 flex items-center justify-between border-t border-white/[0.05] pt-1.5 text-zinc-300">
                  <span>Avg {smart.adaptive.avgIntakeKcal.toLocaleString()} kcal</span>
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
          {profile.useManualTdeeKcal ? (
            <ManualActivity />
          ) : (
            <ActivityControls
              steps={currentSteps}
              workouts={currentWorkouts}
              onChangeSteps={(s) => void updateProfile({ dailySteps: s })}
              onChangeWorkouts={(w) => void updateProfile({ workoutsPerWeek: w })}
            />
          )}
        </div>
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
