import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Flame, Plus, Trash2 } from 'lucide-react';
import {
  computeSmartTdee,
  computeWeightTrend,
  resolveDailySteps,
} from '@/core/tdee';
import { formatWeightValue, type BodyWeightUnitId } from '@/core/units';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { WeightTrendChart } from '@/components/ui/WeightTrendChart';
import { ActivityControls } from './ActivityControls';
import { EditWeightEntrySheet } from './EditWeightEntrySheet';
import { TdeeComponentSheet, type TdeeComponentKey } from './TdeeComponentSheet';
import type { WeightEntry } from '@/types/biometric';

export function BodyView() {
  const {
    weightEntries,
    foodLogs,
    profile,
    deleteWeightEntry,
    updateProfile,
  } = useAppStore();

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [weightSheetOpen, setWeightSheetOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<WeightEntry | null>(null);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [inspectComponent, setInspectComponent] = useState<TdeeComponentKey | null>(null);

  const trend = useMemo(() => computeWeightTrend(weightEntries), [weightEntries]);
  const latest = trend[trend.length - 1];
  const smart = useMemo(
    () => computeSmartTdee(profile, weightEntries, foodLogs, 14),
    [profile, weightEntries, foodLogs]
  );

  const sortedHistory = useMemo(
    () => [...weightEntries].sort((a, b) => b.date.localeCompare(a.date)),
    [weightEntries]
  );
  const photoEntries = useMemo(
    () => sortedHistory.filter((w) => Boolean(w.photoDataUrl)),
    [sortedHistory]
  );

  const currentSteps = resolveDailySteps(profile);
  const currentWorkouts = profile.workoutsPerWeek ?? 3;
  const weightUnit: BodyWeightUnitId = profile.weightUnit ?? 'kg';

  const openNewWeighIn = () => {
    haptics.tap();
    setEditingEntry(null);
    setWeightSheetOpen(true);
  };

  const openEditWeighIn = (entry: WeightEntry) => {
    haptics.tap();
    setEditingEntry(entry);
    setWeightSheetOpen(true);
  };

  return (
    <div className="space-y-4">
      {/* Weight & Trend Chart */}
      <div className="card-weight rounded-2xl p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[0.76rem] font-semibold tracking-wider text-[#C4B5FD] uppercase">
              Weight
            </p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="tabular text-3xl font-semibold text-white">
                {latest ? formatWeightValue(latest.trendKg, weightUnit) : '—'}
                <span className="ml-1 text-xs font-normal text-zinc-500">{weightUnit} trend</span>
              </span>
              {latest && (
                <span className="tabular text-xs text-zinc-400">
                  Scale {formatWeightValue(latest.scaleKg, weightUnit)} {weightUnit} (
                  {latest.deltaFromTrend >= 0 ? '+' : ''}
                  {formatWeightValue(latest.deltaFromTrend, weightUnit, 2)})
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={openNewWeighIn}
            aria-label="Log weigh-in"
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-white/[0.1] px-3 text-xs font-semibold text-white active:scale-95 hover:bg-white/[0.16]"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5] text-[#C4B5FD]" />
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
          <Flame className="h-5 w-5 text-[#FF8A3D]" />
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
                  className="rounded-xl bg-white/[0.04] py-2 transition-colors active:scale-95 hover:bg-white/[0.08]"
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
            accent="orange"
          />
        </div>

        {/* Expandable Advanced Formula Controls (BMR equation + optional manual kcal override) */}
        <div className="border-t border-white/[0.06] pt-2">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex w-full items-center justify-between py-1 text-[0.76rem] font-medium text-zinc-400 hover:text-zinc-200"
          >
            <span>Formula &amp; Manual Overrides</span>
            {showAdvanced ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {showAdvanced && (
            <div className="mt-2.5 space-y-3">
              <div className="space-y-1.5">
                <span className="text-[0.7rem] font-medium text-zinc-500 uppercase">BMR Formula</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'mifflin', label: 'Mifflin' },
                      { id: 'katch', label: 'Katch (BF%)' },
                    ] as const
                  ).map((opt) => {
                    const hasBf =
                      typeof profile.bodyFatPercent === 'number' &&
                      profile.bodyFatPercent >= 3 &&
                      profile.bodyFatPercent <= 60;
                    const disabled = opt.id === 'katch' && !hasBf;
                    const active = !disabled && profile.bmrFormula === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={disabled}
                        title={disabled ? 'Add Body Fat % to enable Katch' : undefined}
                        onClick={() => {
                          if (disabled) return;
                          haptics.tap();
                          void updateProfile({ bmrFormula: opt.id });
                        }}
                        className={`rounded-xl py-1.5 text-[0.76rem] font-semibold transition ${
                          active
                            ? 'bg-[#5B8DEF] text-white'
                            : disabled
                              ? 'cursor-not-allowed bg-white/[0.03] text-zinc-600'
                              : 'bg-white/[0.06] text-zinc-400 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-[0.7rem] text-zinc-500 uppercase">Avg Workout (min)</label>
                <input
                  type="number"
                  step="5"
                  inputMode="numeric"
                  value={profile.avgWorkoutMinutes ?? 50}
                  onChange={(e) =>
                    void updateProfile({
                      avgWorkoutMinutes: Math.max(0, Number(e.target.value) || 0),
                      useManualTdeeKcal: false,
                    })
                  }
                  className="tabular mt-1 w-full rounded-xl bg-white/[0.08] px-3 py-2 text-xs text-white focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  void updateProfile({ useManualTdeeKcal: !profile.useManualTdeeKcal });
                }}
                className="flex w-full items-center justify-between rounded-xl bg-white/[0.06] px-3 py-2 text-xs text-zinc-300"
              >
                <span>Manual NEAT / EAT kcal</span>
                <span className="font-semibold text-[#5B8DEF]">
                  {profile.useManualTdeeKcal ? 'On' : 'Off'}
                </span>
              </button>

              {profile.useManualTdeeKcal && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[0.7rem] text-zinc-500 uppercase">NEAT kcal</label>
                    <input
                      type="number"
                      value={profile.customNeatKcal ?? smart?.breakdown.neat ?? 450}
                      onChange={(e) =>
                        void updateProfile({
                          customNeatKcal: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="tabular mt-1 w-full rounded-xl bg-[#31374B] px-2.5 py-1.5 text-xs text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] focus:bg-[#373E54] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[0.7rem] text-zinc-500 uppercase">EAT kcal</label>
                    <input
                      type="number"
                      value={profile.eatKcal}
                      onChange={(e) =>
                        void updateProfile({ eatKcal: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="tabular mt-1 w-full rounded-xl bg-[#31374B] px-2.5 py-1.5 text-xs text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] focus:bg-[#373E54] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Weigh-in History & Photo Timeline */}
      {sortedHistory.length > 0 && (
        <div className="surface-card space-y-3 rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-[0.76rem] font-semibold tracking-wider text-zinc-500 uppercase">
              History ({sortedHistory.length})
            </span>
            {sortedHistory.length > 10 && (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  setShowAllHistory((v) => !v);
                }}
                className="text-[0.76rem] font-medium text-[#A78BFA]"
              >
                {showAllHistory ? 'Show recent' : 'Show all'}
              </button>
            )}
          </div>

          {/* Horizontal Progress Photo Timeline */}
          {photoEntries.length > 0 && (
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              {photoEntries.map((w) => (
                <button
                  key={`photo_${w.id}`}
                  type="button"
                  onClick={() => openEditWeighIn(w)}
                  className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-black/30 active:scale-95"
                >
                  <img
                    src={w.photoDataUrl}
                    alt={`Progress ${w.date}`}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-1.5 pt-3 pb-1 text-left">
                    <div className="tabular text-[0.7rem] leading-tight font-semibold text-white">
                      {formatWeightValue(w.weightKg, weightUnit)} {weightUnit}
                    </div>
                    <div className="tabular text-[0.65rem] text-zinc-300">{w.date.slice(5)}</div>
                  </div>
                </button>
              ))}
            </div>
          )}

          <div className="divide-y divide-white/[0.05]">
            {(showAllHistory ? sortedHistory : sortedHistory.slice(0, 10)).map((w) => (
              <div key={w.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                <button
                  type="button"
                  onClick={() => openEditWeighIn(w)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  {w.photoDataUrl && (
                    <img
                      src={w.photoDataUrl}
                      alt={w.date}
                      className="h-9 w-9 shrink-0 rounded-lg object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="tabular text-zinc-400">{w.date}</span>
                      <span className="tabular font-semibold text-white">
                        {formatWeightValue(w.weightKg, weightUnit)} {weightUnit}
                      </span>
                      {w.bodyFatPercent !== undefined && (
                        <span className="tabular text-zinc-500">{w.bodyFatPercent}%</span>
                      )}
                    </div>
                    {w.note && <p className="truncate text-[0.76rem] text-zinc-500">{w.note}</p>}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    haptics.delete();
                    void deleteWeightEntry(w.id);
                  }}
                  aria-label={`Delete ${w.date}`}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-rose-500/15 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <EditWeightEntrySheet
        open={weightSheetOpen}
        entry={editingEntry}
        onClose={() => setWeightSheetOpen(false)}
      />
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
