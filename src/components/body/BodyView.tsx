import { useMemo, useRef, useState } from 'react';
import { Camera, Check, ChevronDown, ChevronUp, Flame, Footprints, Pencil, Scale, Trash2, X } from 'lucide-react';
import {
  computeSmartTdee,
  computeWeightTrend,
  resolveDailySteps,
} from '@/core/tdee';
import { compressImageToDataUrl } from '@/core/images';
import { toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { WeightTrendChart } from '@/components/ui/WeightTrendChart';
import { EditWeightEntrySheet } from './EditWeightEntrySheet';
import type { WeightEntry } from '@/types/biometric';

const STEP_PRESETS = [4000, 7000, 10000, 13000, 16000] as const;
const WORKOUT_PRESETS = [0, 2, 3, 4, 5, 6] as const;

export function BodyView() {
  const {
    weightEntries,
    foodLogs,
    profile,
    upsertWeightEntry,
    deleteWeightEntry,
    updateProfile,
  } = useAppStore();

  const [weightDate, setWeightDate] = useState(() => toDateKey());
  const [weightInput, setWeightInput] = useState('');
  const [bfInput, setBfInput] = useState(
    profile.bodyFatPercent !== undefined ? String(profile.bodyFatPercent) : ''
  );
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [editingEntry, setEditingEntry] = useState<WeightEntry | null>(null);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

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

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setPhotoDataUrl(dataUrl);
      haptics.tap();
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const logWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    const kg = Number(weightInput);
    if (!Number.isFinite(kg) || kg < 25 || kg > 350) return;
    haptics.success();
    const bf = bfInput ? Number(bfInput) : undefined;
    await upsertWeightEntry({
      id: `w_${weightDate}`,
      date: weightDate,
      weightKg: Math.round(kg * 100) / 100,
      bodyFatPercent: bf && bf >= 3 && bf <= 60 ? bf : undefined,
      photoDataUrl,
      createdAt: new Date().toISOString(),
    });
    if (bf && bf >= 3 && bf <= 60) {
      await updateProfile({ bodyFatPercent: bf });
    }
    setWeightInput('');
    setPhotoDataUrl(undefined);
  };

  return (
    <div className="space-y-4">
      {/* Weigh-in & Trend Chart */}
      <div className="card-weight rounded-2xl p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-[#C4B5FD] uppercase">
              Weight
            </p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="tabular text-3xl font-semibold text-white">
                {latest ? latest.trendKg.toFixed(1) : '—'}
                <span className="ml-1 text-xs font-normal text-zinc-500">kg trend</span>
              </span>
              {latest && (
                <span className="tabular text-xs text-zinc-400">
                  Scale {latest.scaleKg.toFixed(1)} kg ({latest.deltaFromTrend >= 0 ? '+' : ''}
                  {latest.deltaFromTrend.toFixed(2)})
                </span>
              )}
            </div>
          </div>
          <Scale className="h-5 w-5 text-[#9D7BFF]" />
        </div>

        <div className="mt-4">
          <WeightTrendChart points={trend} height={150} />
        </div>

        <form onSubmit={(e) => void logWeight(e)} className="mt-4 space-y-2.5">
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handlePickPhoto(e)}
            className="hidden"
          />
          <div className="flex gap-2">
            <input
              type="number"
              step="0.05"
              inputMode="decimal"
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              placeholder="Weight (kg)"
              className="tabular flex-1 rounded-xl bg-white/[0.08] px-3 py-2.5 text-sm text-white placeholder:text-zinc-400 focus:ring-2 focus:ring-[#A78BFA]/60 focus:outline-none"
            />
            <input
              type="number"
              step="0.5"
              inputMode="decimal"
              value={bfInput}
              onChange={(e) => setBfInput(e.target.value)}
              placeholder="BF%"
              className="tabular w-20 rounded-xl bg-white/[0.08] px-3 py-2.5 text-sm text-white placeholder:text-zinc-400 focus:ring-2 focus:ring-[#A78BFA]/60 focus:outline-none"
            />
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => photoInputRef.current?.click()}
              aria-label="Attach progress photo"
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl active:scale-95 ${
                photoDataUrl
                  ? 'bg-[#A78BFA]/30 text-white'
                  : 'bg-white/[0.08] text-zinc-200 hover:bg-white/[0.14]'
              }`}
            >
              <Camera className="h-4 w-4" />
            </button>
            <button
              type="submit"
              className="flex items-center justify-center rounded-xl bg-white px-3.5 py-2.5 text-sm font-semibold text-black active:scale-95"
            >
              <Check className="h-4 w-4 stroke-[2.5]" />
            </button>
          </div>

          {photoDataUrl && (
            <div className="flex items-center gap-2.5 rounded-xl bg-black/25 p-2">
              <img
                src={photoDataUrl}
                alt="Pending progress photo"
                className="h-12 w-12 rounded-lg object-cover"
              />
              <span className="flex-1 text-xs text-zinc-300">Photo attached</span>
              <button
                type="button"
                onClick={() => setPhotoDataUrl(undefined)}
                aria-label="Remove attached photo"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>Weigh-in date</span>
            <input
              type="date"
              value={weightDate}
              onChange={(e) => setWeightDate(e.target.value)}
              className="tabular rounded-lg bg-white/[0.08] px-2.5 py-1 text-[11px] text-zinc-200 focus:outline-none"
            />
          </div>
        </form>
      </div>

      {/* Unified Smart Expenditure & Reverse Decomposition */}
      <div className="card-expenditure space-y-4 rounded-2xl p-4">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold tracking-wider text-[#FDBA74] uppercase">
                Expenditure
              </span>
              {smart && (
                <span className="rounded-md bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-zinc-300">
                  {smart.mode}
                </span>
              )}
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="tabular text-3xl font-semibold text-white">
                {smart ? smart.tdee.toLocaleString() : '—'}
              </span>
              <span className="text-xs text-zinc-500">kcal/day</span>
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
                    {smart.adaptive.weeklyRateKg} kg/wk
                  </span>
                </div>
              )}
            </div>
          </>
        ) : (
          <p className="text-xs text-zinc-500">Log a weight to calculate TDEE.</p>
        )}

        {/* Tactile Steps selector (drives NEAT estimate) */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
              <Footprints className="h-3.5 w-3.5 text-sky-400" />
              Daily Steps
            </span>
            <span className="tabular text-xs font-semibold text-white">
              {currentSteps.toLocaleString()}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {STEP_PRESETS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  haptics.tap();
                  void updateProfile({ dailySteps: s, useManualTdeeKcal: false });
                }}
                className={`tabular rounded-xl py-2.5 text-xs font-semibold active:scale-95 ${
                  currentSteps === s && !profile.useManualTdeeKcal
                    ? 'bg-white text-black'
                    : 'border border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {s / 1000}k
              </button>
            ))}
          </div>
        </div>

        {/* Tactile Weekly Workouts selector (drives EAT estimate) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-zinc-400">Workouts / Week</span>
            <span className="tabular text-xs font-semibold text-white">{currentWorkouts}×</span>
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {WORKOUT_PRESETS.map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => {
                  haptics.tap();
                  void updateProfile({ workoutsPerWeek: w, useManualTdeeKcal: false });
                }}
                className={`tabular rounded-xl py-2.5 text-xs font-semibold active:scale-95 ${
                  currentWorkouts === w && !profile.useManualTdeeKcal
                    ? 'bg-white text-black'
                    : 'border border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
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
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        void updateProfile({ bmrFormula: opt.id });
                      }}
                      className={`rounded-xl py-1.5 text-[11px] font-semibold transition ${
                        profile.bmrFormula === opt.id
                          ? 'bg-[#5B8DEF] text-white'
                          : 'border border-white/[0.08] bg-white/[0.03] text-zinc-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-zinc-500 uppercase">Exact Steps</label>
                  <input
                    type="number"
                    step="500"
                    value={currentSteps}
                    onChange={(e) =>
                      void updateProfile({
                        dailySteps: Math.max(0, Number(e.target.value) || 0),
                        useManualTdeeKcal: false,
                      })
                    }
                    className="tabular mt-1 w-full rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-zinc-500 uppercase">Session (min)</label>
                  <input
                    type="number"
                    step="5"
                    value={profile.avgWorkoutMinutes ?? 50}
                    onChange={(e) =>
                      void updateProfile({
                        avgWorkoutMinutes: Math.max(0, Number(e.target.value) || 0),
                        useManualTdeeKcal: false,
                      })
                    }
                    className="tabular mt-1 w-full rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  void updateProfile({ useManualTdeeKcal: !profile.useManualTdeeKcal });
                }}
                className="flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-xs text-zinc-300"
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
                  onClick={() => {
                    haptics.tap();
                    setEditingEntry(w);
                  }}
                  className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-black/30 active:scale-95"
                >
                  <img
                    src={w.photoDataUrl}
                    alt={`Progress ${w.date}`}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-1.5 pt-3 pb-1 text-left">
                    <div className="tabular text-[10px] leading-tight font-semibold text-white">
                      {w.weightKg} kg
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
                  onClick={() => {
                    haptics.tap();
                    setEditingEntry(w);
                  }}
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
                      <span className="tabular font-semibold text-white">{w.weightKg} kg</span>
                      {w.bodyFatPercent !== undefined && (
                        <span className="tabular text-zinc-500">{w.bodyFatPercent}%</span>
                      )}
                    </div>
                    {w.note && <p className="truncate text-[11px] text-zinc-500">{w.note}</p>}
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      setEditingEntry(w);
                    }}
                    aria-label={`Edit ${w.date}`}
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-400 hover:bg-white/[0.08] hover:text-white"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.delete();
                      void deleteWeightEntry(w.id);
                    }}
                    aria-label={`Delete ${w.date}`}
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <EditWeightEntrySheet entry={editingEntry} onClose={() => setEditingEntry(null)} />
    </div>
  );
}
