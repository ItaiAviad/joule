import { useMemo, useState } from 'react';
import { Check, Flame, Scale, Sparkles, Trash2 } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import {
  buildMacroPreset,
  computeAdaptiveTdee,
  computeFormulaTdee,
  computeWeightTrend,
} from '@/core/tdee';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { Sparkline } from '@/components/ui/Sparkline';
import type { ActivityPreset } from '@/types/biometric';

const ACTIVITY_LABELS: { id: ActivityPreset; label: string }[] = [
  { id: 'sedentary', label: 'Sedentary' },
  { id: 'light', label: 'Light' },
  { id: 'moderate', label: 'Moderate' },
  { id: 'active', label: 'Active' },
  { id: 'very_active', label: 'Very Active' },
  { id: 'custom', label: 'Custom NEAT' },
];

export function BodyView() {
  const {
    weightEntries,
    foodLogs,
    profile,
    selectedDate,
    upsertWeightEntry,
    deleteWeightEntry,
    updateProfile,
    updateTargets,
  } = useAppStore();

  const [weightInput, setWeightInput] = useState('');
  const [bfInput, setBfInput] = useState(
    profile.bodyFatPercent !== undefined ? String(profile.bodyFatPercent) : ''
  );
  const [appliedToast, setAppliedToast] = useState<string | null>(null);

  const trend = useMemo(() => computeWeightTrend(weightEntries), [weightEntries]);
  const latest = trend[trend.length - 1];
  const formula = useMemo(
    () => computeFormulaTdee(profile, latest?.scaleKg),
    [profile, latest?.scaleKg]
  );
  const adaptive = useMemo(
    () => computeAdaptiveTdee(weightEntries, foodLogs, 14),
    [weightEntries, foodLogs]
  );

  const logWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    const kg = Number(weightInput);
    if (!Number.isFinite(kg) || kg < 25 || kg > 350) return;
    haptics.success();
    const bf = bfInput ? Number(bfInput) : undefined;
    await upsertWeightEntry({
      id: `w_${selectedDate}`,
      date: selectedDate,
      weightKg: Math.round(kg * 100) / 100,
      bodyFatPercent: bf && bf >= 3 && bf <= 60 ? bf : undefined,
      createdAt: new Date().toISOString(),
    });
    if (bf && bf >= 3 && bf <= 60) {
      await updateProfile({ bodyFatPercent: bf });
    }
    setWeightInput('');
  };

  const applyOptionalPreset = async (label: string, tdee: number, delta: number) => {
    const kg = latest?.trendKg ?? latest?.scaleKg ?? 75;
    haptics.success();
    const next = buildMacroPreset({ tdeeKcal: tdee, weightKg: kg, calorieDelta: delta });
    await updateTargets(next);
    setAppliedToast(`Applied ${label} (${next.calories} kcal, ${next.protein}g P)`);
    setTimeout(() => setAppliedToast(null), 2600);
  };

  const activeTdeeForPreset = adaptive.estimatedTdee ?? formula?.total ?? null;

  return (
    <div className="space-y-4">
      {/* Weigh-in Card */}
      <div className="surface-card rounded-2xl p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
              Scale vs. Trend Weight
            </p>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="tabular text-3xl font-semibold text-white">
                {latest ? latest.trendKg.toFixed(1) : '—'}
                <span className="ml-1 text-xs font-normal text-zinc-500">kg trend</span>
              </span>
              {latest && (
                <span className="tabular text-xs text-zinc-400">
                  Scale {latest.scaleKg.toFixed(1)} kg (
                  {latest.deltaFromTrend >= 0 ? '+' : ''}
                  {latest.deltaFromTrend.toFixed(2)})
                </span>
              )}
            </div>
          </div>
          <Scale className="h-5 w-5 text-teal-400" />
        </div>

        <div className="mt-4">
          <Sparkline
            values={trend.slice(-30).map((p) => p.trendKg)}
            secondaryValues={trend.slice(-30).map((p) => p.scaleKg)}
            stroke={APP_CONFIG.theme.accents.weightTrend}
            secondaryStroke={APP_CONFIG.theme.accents.weightScale}
            height={72}
          />
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-zinc-500">
            <span>Solid = EWMA Trend</span>
            <span>Dashed = Daily Scale</span>
          </div>
        </div>

        <form onSubmit={(e) => void logWeight(e)} className="mt-4 flex gap-2">
          <input
            type="number"
            step="0.05"
            inputMode="decimal"
            value={weightInput}
            onChange={(e) => setWeightInput(e.target.value)}
            placeholder={`Log ${selectedDate} (kg)`}
            className="tabular flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-teal-400/60 focus:outline-none"
          />
          <input
            type="number"
            step="0.5"
            inputMode="decimal"
            value={bfInput}
            onChange={(e) => setBfInput(e.target.value)}
            placeholder="BF% (opt)"
            className="tabular w-24 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-teal-400/60 focus:outline-none"
          />
          <button
            type="submit"
            className="flex items-center gap-1 rounded-xl bg-white px-3.5 py-2.5 text-sm font-semibold text-black transition duration-100 active:scale-95"
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
          </button>
        </form>
      </div>

      {/* Formula TDEE Breakdown (Full user control over BMR, NEAT, EAT, TEF) */}
      <div className="surface-card space-y-4 rounded-2xl p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
              Formula TDEE Breakdown
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="tabular text-3xl font-semibold text-white">
                {formula ? formula.total.toLocaleString() : '—'}
              </span>
              <span className="text-xs text-zinc-500">
                kcal/day {formula ? `(${formula.formulaUsed === 'katch' ? 'Katch-McArdle' : 'Mifflin-St Jeor'})` : ''}
              </span>
            </div>
          </div>
          <Flame className="h-5 w-5 text-violet-400" />
        </div>

        {formula ? (
          <>
            {/* Stacked visual bar */}
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                style={{ width: `${(formula.bmr / formula.total) * 100}%` }}
                className="bg-violet-400"
                title={`BMR ${formula.bmr}`}
              />
              <div
                style={{ width: `${(formula.neat / formula.total) * 100}%` }}
                className="bg-sky-400"
                title={`NEAT ${formula.neat}`}
              />
              <div
                style={{ width: `${(formula.eat / formula.total) * 100}%` }}
                className="bg-emerald-400"
                title={`EAT ${formula.eat}`}
              />
              <div
                style={{ width: `${(formula.tef / formula.total) * 100}%` }}
                className="bg-amber-400"
                title={`TEF ${formula.tef}`}
              />
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded-xl bg-white/[0.03] py-2">
                <div className="text-[10px] text-violet-400">BMR</div>
                <div className="tabular text-xs font-semibold text-white">{formula.bmr}</div>
              </div>
              <div className="rounded-xl bg-white/[0.03] py-2">
                <div className="text-[10px] text-sky-400">NEAT</div>
                <div className="tabular text-xs font-semibold text-white">{formula.neat}</div>
              </div>
              <div className="rounded-xl bg-white/[0.03] py-2">
                <div className="text-[10px] text-emerald-400">EAT</div>
                <div className="tabular text-xs font-semibold text-white">{formula.eat}</div>
              </div>
              <div className="rounded-xl bg-white/[0.03] py-2">
                <div className="text-[10px] text-amber-400">TEF</div>
                <div className="tabular text-xs font-semibold text-white">{formula.tef}</div>
              </div>
            </div>

            {formula.leanBodyMassKg && (
              <p className="tabular text-[11px] text-zinc-400">
                Estimated Lean Body Mass: <strong className="text-zinc-200">{formula.leanBodyMassKg} kg</strong> (at {profile.bodyFatPercent}% BF)
              </p>
            )}
          </>
        ) : (
          <p className="text-xs text-zinc-500">Log your first weigh-in above to calculate BMR, NEAT, EAT & TEF.</p>
        )}

        {/* Direct inline controls for TDEE factors */}
        <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
          <div>
            <label className="text-[10px] text-zinc-500 uppercase">NEAT Activity</label>
            <select
              value={profile.activityPreset}
              onChange={(e) =>
                void updateProfile({ activityPreset: e.target.value as ActivityPreset })
              }
              className="mt-1 w-full rounded-xl border border-white/10 bg-[#12151A] px-2.5 py-2 text-xs text-zinc-200"
            >
              {ACTIVITY_LABELS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] text-zinc-500 uppercase">Daily Exercise (EAT kcal)</label>
            <input
              type="number"
              value={profile.eatKcal}
              onChange={(e) => void updateProfile({ eatKcal: Math.max(0, Number(e.target.value) || 0) })}
              className="tabular mt-1 w-full rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-2 text-xs text-white"
            />
          </div>
          {profile.activityPreset === 'custom' && (
            <div>
              <label className="text-[10px] text-zinc-500 uppercase">Custom NEAT (kcal)</label>
              <input
                type="number"
                value={profile.customNeatKcal ?? 500}
                onChange={(e) =>
                  void updateProfile({ customNeatKcal: Math.max(0, Number(e.target.value) || 0) })
                }
                className="tabular mt-1 w-full rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-2 text-xs text-white"
              />
            </div>
          )}
          <div>
            <label className="text-[10px] text-zinc-500 uppercase">BMR Equation</label>
            <select
              value={profile.bmrFormula}
              onChange={(e) =>
                void updateProfile({
                  bmrFormula: e.target.value as 'auto' | 'mifflin' | 'katch',
                })
              }
              className="mt-1 w-full rounded-xl border border-white/10 bg-[#12151A] px-2.5 py-2 text-xs text-zinc-200"
            >
              <option value="auto">Auto (Katch if BF% set)</option>
              <option value="mifflin">Mifflin-St Jeor</option>
              <option value="katch">Katch-McArdle (BF%)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Adaptive Observed TDEE Card */}
      <div className="surface-card space-y-3 rounded-2xl p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
              Adaptive Observed TDEE
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="tabular text-3xl font-semibold text-white">
                {adaptive.estimatedTdee ? adaptive.estimatedTdee.toLocaleString() : '—'}
              </span>
              <span className="text-xs text-zinc-500">kcal/day</span>
            </div>
          </div>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-medium uppercase text-zinc-400">
            {adaptive.confidence} confidence
          </span>
        </div>

        <p className="text-xs text-zinc-400">{adaptive.note}</p>

        {adaptive.avgIntakeKcal !== null && (
          <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white/[0.03] p-3 text-center">
            <div>
              <div className="text-[10px] text-zinc-500">Avg Intake</div>
              <div className="tabular text-xs font-semibold text-white">
                {adaptive.avgIntakeKcal} kcal
              </div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-500">Trend Δ</div>
              <div className="tabular text-xs font-semibold text-white">
                {adaptive.trendChangeKg && adaptive.trendChangeKg > 0 ? '+' : ''}
                {adaptive.trendChangeKg} kg
              </div>
            </div>
            <div>
              <div className="text-[10px] text-zinc-500">Weekly Rate</div>
              <div className="tabular text-xs font-semibold text-white">
                {adaptive.weeklyRateKg && adaptive.weeklyRateKg > 0 ? '+' : ''}
                {adaptive.weeklyRateKg} kg/wk
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Optional 1-Tap Target Presets (Manual, Zero Coach Nagging) */}
      {activeTdeeForPreset && (
        <div className="surface-card space-y-2.5 rounded-2xl p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            <span>Optional 1-Tap Target Presets (2.0g/kg Protein)</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => void applyOptionalPreset('Cut -500', activeTdeeForPreset, -500)}
              className="rounded-xl border border-white/10 bg-white/[0.03] py-2 text-xs font-medium text-zinc-200 transition active:scale-95 hover:border-emerald-500/40"
            >
              Cut (-500)
            </button>
            <button
              type="button"
              onClick={() => void applyOptionalPreset('Maintain', activeTdeeForPreset, 0)}
              className="rounded-xl border border-white/10 bg-white/[0.03] py-2 text-xs font-medium text-zinc-200 transition active:scale-95 hover:border-emerald-500/40"
            >
              Maintain
            </button>
            <button
              type="button"
              onClick={() => void applyOptionalPreset('Lean Bulk +250', activeTdeeForPreset, 250)}
              className="rounded-xl border border-white/10 bg-white/[0.03] py-2 text-xs font-medium text-zinc-200 transition active:scale-95 hover:border-emerald-500/40"
            >
              Bulk (+250)
            </button>
          </div>
          {appliedToast && (
            <p className="text-center text-xs font-medium text-emerald-400">{appliedToast}</p>
          )}
        </div>
      )}

      {/* Recent weigh-ins */}
      {weightEntries.length > 0 && (
        <div className="surface-card space-y-2 rounded-2xl p-4">
          <div className="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
            Recent Weigh-ins
          </div>
          <div className="space-y-1.5">
            {[...weightEntries]
              .sort((a, b) => b.date.localeCompare(a.date))
              .slice(0, 10)
              .map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between rounded-xl bg-white/[0.02] px-3 py-2 text-xs"
                >
                  <span className="tabular text-zinc-400">{w.date}</span>
                  <div className="flex items-center gap-3">
                    <span className="tabular font-semibold text-white">{w.weightKg} kg</span>
                    {w.bodyFatPercent !== undefined && (
                      <span className="tabular text-zinc-500">{w.bodyFatPercent}% BF</span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        haptics.delete();
                        void deleteWeightEntry(w.id);
                      }}
                      className="text-zinc-600 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
