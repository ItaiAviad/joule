import { useState } from 'react';
import { ArrowRight, Sparkles, Zap } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { buildMacroPreset, computeFormulaTdee } from '@/core/tdee';
import { toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '@/components/ui/BottomSheet';
import type { ActivityPreset, BiologicalSex } from '@/types/biometric';

interface OnboardingModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Fully optional, skippable first-run setup.
 * User can skip immediately, fill only what they want, or return anytime in Settings.
 */
export function OnboardingModal({ open, onClose }: OnboardingModalProps) {
  const { profile, updateProfile, updateTargets, upsertWeightEntry } = useAppStore();
  const [sex, setSex] = useState<BiologicalSex>(profile.sex ?? 'male');
  const [age, setAge] = useState(profile.age ? String(profile.age) : '');
  const [heightCm, setHeightCm] = useState(profile.heightCm ? String(profile.heightCm) : '');
  const [weightKg, setWeightKg] = useState('');
  const [bf, setBf] = useState(profile.bodyFatPercent ? String(profile.bodyFatPercent) : '');
  const [activity, setActivity] = useState<ActivityPreset>(profile.activityPreset);

  const previewTdee = computeFormulaTdee(
    {
      ...profile,
      sex,
      age: age ? Number(age) : undefined,
      heightCm: heightCm ? Number(heightCm) : undefined,
      bodyFatPercent: bf ? Number(bf) : undefined,
      activityPreset: activity,
    },
    weightKg ? Number(weightKg) : undefined
  );

  const handleSkip = async () => {
    haptics.tap();
    await updateProfile({ onboardingDismissed: true });
    onClose();
  };

  const handleSave = async (applyPresetTargets: boolean) => {
    haptics.success();
    const w = weightKg ? Number(weightKg) : undefined;
    const bfNum = bf ? Number(bf) : undefined;

    await updateProfile({
      sex,
      age: age ? Number(age) : undefined,
      heightCm: heightCm ? Number(heightCm) : undefined,
      bodyFatPercent: bfNum && bfNum >= 3 && bfNum <= 60 ? bfNum : undefined,
      activityPreset: activity,
      onboardingDismissed: true,
    });

    if (w && w >= 25 && w <= 350) {
      const today = toDateKey();
      await upsertWeightEntry({
        id: `w_${today}`,
        date: today,
        weightKg: w,
        bodyFatPercent: bfNum,
        createdAt: new Date().toISOString(),
      });
    }

    if (applyPresetTargets && previewTdee && w) {
      await updateTargets(
        buildMacroPreset({ tdeeKcal: previewTdee.total, weightKg: w, calorieDelta: 0 })
      );
    }

    onClose();
  };

  const inputCls =
    'tabular w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none';

  return (
    <BottomSheet
      open={open}
      onClose={() => void handleSkip()}
      title={`Welcome to ${APP_CONFIG.name}`}
      subtitle="Optional quick setup — skip or change anything anytime"
      headerRight={
        <button
          type="button"
          onClick={() => void handleSkip()}
          className="rounded-full bg-white/[0.07] px-3 py-1 text-xs font-medium text-zinc-300 hover:text-white"
        >
          Skip
        </button>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setSex('male')}
            className={`rounded-xl border py-2 text-xs font-medium ${
              sex === 'male'
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                : 'border-white/10 bg-white/[0.03] text-zinc-400'
            }`}
          >
            Male
          </button>
          <button
            type="button"
            onClick={() => setSex('female')}
            className={`rounded-xl border py-2 text-xs font-medium ${
              sex === 'female'
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                : 'border-white/10 bg-white/[0.03] text-zinc-400'
            }`}
          >
            Female
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            inputMode="numeric"
            value={age}
            onChange={(e) => setAge(e.target.value)}
            placeholder="Age (optional)"
            className={inputCls}
          />
          <input
            type="number"
            inputMode="numeric"
            value={heightCm}
            onChange={(e) => setHeightCm(e.target.value)}
            placeholder="Height cm (optional)"
            className={inputCls}
          />
          <input
            type="number"
            step="0.1"
            inputMode="decimal"
            value={weightKg}
            onChange={(e) => setWeightKg(e.target.value)}
            placeholder="Weight kg (optional)"
            className={inputCls}
          />
          <input
            type="number"
            step="0.5"
            inputMode="decimal"
            value={bf}
            onChange={(e) => setBf(e.target.value)}
            placeholder="Body Fat % (optional)"
            className={inputCls}
          />
        </div>

        <div>
          <label className="text-[10px] text-zinc-500 uppercase">Daily Activity (NEAT)</label>
          <select
            value={activity}
            onChange={(e) => setActivity(e.target.value as ActivityPreset)}
            className="mt-1 w-full rounded-xl border border-white/10 bg-[#12151A] px-3 py-2.5 text-sm text-zinc-200"
          >
            <option value="sedentary">Sedentary (&lt;5k steps)</option>
            <option value="light">Light (5k–7.5k steps)</option>
            <option value="moderate">Moderate (7.5k–10k steps)</option>
            <option value="active">Active (10k–14k steps)</option>
            <option value="very_active">Very Active (&gt;14k steps)</option>
          </select>
        </div>

        {previewTdee && (
          <div className="surface-elevated flex items-center justify-between rounded-2xl px-4 py-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-400" />
              <div>
                <div className="text-xs font-medium text-zinc-200">Estimated Formula TDEE</div>
                <div className="tabular text-[11px] text-zinc-500">
                  BMR {previewTdee.bmr} + NEAT {previewTdee.neat} + EAT {previewTdee.eat} + TEF {previewTdee.tef}
                </div>
              </div>
            </div>
            <span className="tabular text-lg font-semibold text-white">
              {previewTdee.total}
            </span>
          </div>
        )}

        <div className="space-y-2 pt-1">
          {previewTdee && (
            <button
              type="button"
              onClick={() => void handleSave(true)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3 text-sm font-semibold text-black transition active:scale-[0.98]"
            >
              <Zap className="h-4 w-4 fill-black" />
              <span>Save & Use {previewTdee.total} kcal Maintenance Preset</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleSave(false)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] py-3 text-sm font-medium text-zinc-200 transition active:scale-[0.98]"
          >
            <span>Save Profile (Keep Manual Targets)</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
