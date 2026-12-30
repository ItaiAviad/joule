import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Flame, Plus, Trash2 } from 'lucide-react';
import {
  computeSmartTdee,
  computeWeightTrend,
  resolveDailySteps,
} from '@/core/tdee';
import { formatWeightValue, type BodyWeightUnitId } from '@/core/units';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { FloatingSelect } from '@/components/ui/FloatingSelect';
import { WeightTrendChart } from '@/components/ui/WeightTrendChart';
import { EditWeightEntrySheet } from './EditWeightEntrySheet';
import type { WeightEntry } from '@/types/biometric';

const STEP_PRESETS = [0, 2000, 4000, 6000, 8000, 10000, 12000, 15000, 20000];

const WORKOUT_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => ({
  value: n,
  label: n === 0 ? 'None (0)' : `${n} / week`,
}));

export function BodyView() {
  const {
    weightEntries,
    foodLogs,
    profile,
    deleteWeightEntry,
    updateProfile,
  } = useAppStore();

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [stepPresetsOpen, setStepPresetsOpen] = useState(false);
  const stepPresetsRef = useRef<HTMLDivElement | null>(null);
  const [weightSheetOpen, setWeightSheetOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<WeightEntry | null>(null);
  const [showAllHistory, setShowAllHistory] = useState(false);

  useEffect(() => {
    if (!stepPresetsOpen) return;
    const onDown = (e: PointerEvent) => {
      if (stepPresetsRef.current && !stepPresetsRef.current.contains(e.target as Node)) {
        setStepPresetsOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [stepPresetsOpen]);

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
            <p className="text-[11px] font-semibold tracking-wider text-[#C4B5FD] uppercase">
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
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#7C6CF6] text-white active:scale-95 hover:bg-[#8B7CF8]"
          >
            <Plus className="h-5 w-5 stroke-[2.5]" />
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
            <span className="text-[11px] font-semibold tracking-wider text-[#FDBA74] uppercase">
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
              <div className="rounded-xl bg-white/[0.03] py-2">
                <div className="text-[10px] font-medium text-[#5B8DEF]">BMR</div>
                <div className="tabular text-xs font-semibold text-white">{smart.breakdown.bmr}</div>
              </div>
              <div className="rounded-xl bg-white/[0.03] py-2">
                <div className="text-[10px] font-medium text-sky-400">NEAT</div>
                <div className="tabular text-xs font-semibold text-white">{smart.breakdown.neat}</div>
              </div>
              <div className="rounded-xl bg-white/[0.03] py-2">
                <div className="text-[10px] font-medium text-emerald-400">EAT</div>
                <div className="tabular text-xs font-semibold text-white">{smart.breakdown.eat}</div>
              </div>
              <div className="rounded-xl bg-white/[0.03] py-2">
                <div className="text-[10px] font-medium text-amber-400">TEF</div>
                <div className="tabular text-xs font-semibold text-white">{smart.breakdown.tef}</div>
              </div>
            </div>

            {/* Adaptive data telemetry */}
            <div className="rounded-xl bg-white/[0.03] px-3 py-2.5 text-[11px] text-zinc-400">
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

        {/* Compact side-by-side controls for Steps & Workouts */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <div ref={stepPresetsRef} className="relative">
            <div className="flex items-center justify-between gap-1 rounded-xl bg-white/[0.08] px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#FF8A3D]/50">
              <div className="min-w-0 flex-1">
                <label
                  htmlFor="daily-steps-input"
                  className="block truncate text-[10px] font-medium text-zinc-400"
                >
                  Daily Steps
                </label>
                <input
                  id="daily-steps-input"
                  type="number"
                  min={0}
                  step={500}
                  inputMode="numeric"
                  value={currentSteps}
                  onChange={(e) =>
                    void updateProfile({
                      dailySteps: Math.max(0, Number(e.target.value) || 0),
                      useManualTdeeKcal: false,
                    })
                  }
                  className="tabular w-full bg-transparent text-sm font-semibold text-white focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  setStepPresetsOpen((v) => !v);
                }}
                aria-label="Step presets"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.08] hover:text-white active:scale-95"
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-150 ${
                    stepPresetsOpen ? 'rotate-180 text-white' : ''
                  }`}
                />
              </button>
            </div>
            {stepPresetsOpen && (
              <div className="absolute right-0 left-0 z-30 mt-1.5 grid grid-cols-3 gap-1 rounded-2xl bg-[#222636] p-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.65)]">
                {STEP_PRESETS.map((s) => {
                  const active = currentSteps === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        void updateProfile({ dailySteps: s, useManualTdeeKcal: false });
                        setStepPresetsOpen(false);
                      }}
                      className={`tabular rounded-xl py-2 text-xs font-semibold active:scale-95 ${
                        active
                          ? 'bg-[#FF8A3D] text-black'
                          : 'bg-white/[0.05] text-zinc-200 hover:bg-white/[0.12]'
                      }`}
                    >
                      {s === 0 ? '0' : `${s / 1000}k`}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <FloatingSelect
            label="Workouts / Week"
            value={currentWorkouts}
            displayValue={currentWorkouts === 0 ? 'None' : `${currentWorkouts}× / wk`}
            options={WORKOUT_OPTIONS}
            onChange={(w) => void updateProfile({ workoutsPerWeek: w, useManualTdeeKcal: false })}
          />
        </div>

        {/* Expandable Advanced Formula Controls (BMR equation + optional manual kcal override) */}
        <div className="border-t border-white/[0.06] pt-2">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex w-full items-center justify-between py-1 text-[11px] font-medium text-zinc-400 hover:text-zinc-200"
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
                <span className="text-[10px] font-medium text-zinc-500 uppercase">BMR Formula</span>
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
                        className={`rounded-xl py-1.5 text-[11px] font-semibold transition ${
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
                <label className="text-[10px] text-zinc-500 uppercase">Avg Workout (min)</label>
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
                    <label className="text-[10px] text-zinc-500 uppercase">NEAT kcal</label>
                    <input
                      type="number"
                      value={profile.customNeatKcal ?? smart?.breakdown.neat ?? 450}
                      onChange={(e) =>
                        void updateProfile({
                          customNeatKcal: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="tabular mt-1 w-full rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-zinc-500 uppercase">EAT kcal</label>
                    <input
                      type="number"
                      value={profile.eatKcal}
                      onChange={(e) =>
                        void updateProfile({ eatKcal: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="tabular mt-1 w-full rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white"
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
            <span className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
              History ({sortedHistory.length})
            </span>
            {sortedHistory.length > 10 && (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  setShowAllHistory((v) => !v);
                }}
                className="text-[11px] font-medium text-[#A78BFA]"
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
                    <div className="tabular text-[10px] leading-tight font-semibold text-white">
                      {formatWeightValue(w.weightKg, weightUnit)} {weightUnit}
                    </div>
                    <div className="tabular text-[9px] text-zinc-300">{w.date.slice(5)}</div>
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
                    {w.note && <p className="truncate text-[11px] text-zinc-500">{w.note}</p>}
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
    </div>
  );
}
