import { useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { computeFormulaTdee, resolveDailySteps } from '@/core/tdee';
import { toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FloatingSelect } from '@/components/ui/FloatingSelect';
import type { BiologicalSex } from '@/types/biometric';

const STEP_OPTIONS = [3000, 4000, 6000, 7000, 8000, 10000, 12000, 14000, 16000, 20000].map(
  (n) => ({ value: n, label: `${n.toLocaleString()} / day` })
);
const WORKOUT_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => ({
  value: n,
  label: n === 0 ? 'None (0)' : `${n} / week`,
}));

interface OnboardingModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Fully optional, skippable first-run setup.
 * User can skip immediately, fill only what they want, or return anytime in Settings.
 */
export function OnboardingModal({ open, onClose }: OnboardingModalProps) {
  const { profile, updateProfile, upsertWeightEntry } = useAppStore();
  const [sex, setSex] = useState<BiologicalSex>(profile.sex ?? 'male');
  const [age, setAge] = useState(profile.age ? String(profile.age) : '');
  const [heightCm, setHeightCm] = useState(profile.heightCm ? String(profile.heightCm) : '');
  const [weightKg, setWeightKg] = useState('');
  const [bf, setBf] = useState(profile.bodyFatPercent ? String(profile.bodyFatPercent) : '');
  const [dailySteps, setDailySteps] = useState<number>(resolveDailySteps(profile));
  const [workoutsPerWeek, setWorkoutsPerWeek] = useState<number>(profile.workoutsPerWeek ?? 3);

  const previewTdee = computeFormulaTdee(
    {
      ...profile,
      sex,
      age: age ? Number(age) : undefined,
      heightCm: heightCm ? Number(heightCm) : undefined,
      bodyFatPercent: bf ? Number(bf) : undefined,
      dailySteps,
      workoutsPerWeek,
    },
    weightKg ? Number(weightKg) : undefined
  );

  const handleSkip = async () => {
    haptics.tap();
    await updateProfile({ onboardingDismissed: true });
    onClose();
  };

  const handleSave = async () => {
    haptics.success();
    const w = weightKg ? Number(weightKg) : undefined;
    const bfNum = bf ? Number(bf) : undefined;

    await updateProfile({
      sex,
      age: age ? Number(age) : undefined,
      heightCm: heightCm ? Number(heightCm) : undefined,
      bodyFatPercent: bfNum && bfNum >= 3 && bfNum <= 60 ? bfNum : undefined,
      dailySteps,
      workoutsPerWeek,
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

    onClose();
  };

  const inputCls =
    'tabular w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none';

  return (
    <BottomSheet
      open={open}
      onClose={() => void handleSkip()}
      title={`Welcome to ${APP_CONFIG.name}`}
      subtitle="Enter optional details. You can skip or change them later."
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
                ? 'border-[#5B8DEF] bg-[#5B8DEF]/15 text-white'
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
                ? 'border-[#5B8DEF] bg-[#5B8DEF]/15 text-white'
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

        <div className="grid grid-cols-2 gap-2">
          <FloatingSelect
            label="Daily Steps"
            value={dailySteps}
            displayValue={dailySteps.toLocaleString()}
            options={STEP_OPTIONS}
            onChange={setDailySteps}
          />
          <FloatingSelect
            label="Workouts / Week"
            value={workoutsPerWeek}
            displayValue={workoutsPerWeek === 0 ? 'None' : `${workoutsPerWeek}× / wk`}
            options={WORKOUT_OPTIONS}
            onChange={setWorkoutsPerWeek}
          />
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

        <div className="pt-1">
          <button
            type="button"
            onClick={() => void handleSave()}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#7C6CF6] text-sm font-semibold text-white active:scale-[0.98]"
          >
            <span>Save Profile</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
