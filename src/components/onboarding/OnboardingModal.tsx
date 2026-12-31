import { useEffect, useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { computeFormulaTdee, resolveDailySteps } from '@/core/tdee';
import { toDateKey } from '@/core/dates';
import {
  cmToFeetInches,
  feetInchesToCm,
  fromKg,
  toKg,
  type UnitSystem,
} from '@/core/units';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { DatePickerRow } from '@/components/ui/DatePickerRow';
import { ActivityControls } from '@/components/body/ActivityControls';
import type { BiologicalSex } from '@/types/biometric';

interface OnboardingModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Fully optional, skippable body profile setup.
 * User can skip immediately, fill only what they want, or return anytime in Settings.
 */
export function OnboardingModal({ open, onClose }: OnboardingModalProps) {
  const { profile, updateProfile, upsertWeightEntry } = useAppStore();
  const [unitSystem, setUnitSystem] = useState<UnitSystem>(profile.unitSystem ?? 'metric');
  const [sex, setSex] = useState<BiologicalSex>(profile.sex ?? 'male');
  const [birthDate, setBirthDate] = useState(profile.birthDate ?? '');
  const [heightCm, setHeightCm] = useState(profile.heightCm ? String(profile.heightCm) : '');
  const [heightFt, setHeightFt] = useState(() =>
    profile.heightCm ? String(cmToFeetInches(profile.heightCm).feet) : ''
  );
  const [heightIn, setHeightIn] = useState(() =>
    profile.heightCm ? String(cmToFeetInches(profile.heightCm).inches) : ''
  );
  const [weight, setWeight] = useState('');
  const [bf, setBf] = useState(profile.bodyFatPercent ? String(profile.bodyFatPercent) : '');
  const [dailySteps, setDailySteps] = useState<number>(() => resolveDailySteps(profile));
  const [workoutsPerWeek, setWorkoutsPerWeek] = useState<number>(profile.workoutsPerWeek ?? 3);

  useEffect(() => {
    if (!open) return;
    const sys: UnitSystem = profile.unitSystem ?? 'metric';
    setUnitSystem(sys);
    setSex(profile.sex ?? 'male');
    setBirthDate(profile.birthDate ?? '');
    setHeightCm(profile.heightCm ? String(profile.heightCm) : '');
    if (profile.heightCm) {
      const fi = cmToFeetInches(profile.heightCm);
      setHeightFt(String(fi.feet));
      setHeightIn(String(fi.inches));
    } else {
      setHeightFt('');
      setHeightIn('');
    }
    setWeight('');
    setBf(profile.bodyFatPercent ? String(profile.bodyFatPercent) : '');
    setDailySteps(resolveDailySteps(profile));
    setWorkoutsPerWeek(profile.workoutsPerWeek ?? 3);
  }, [open, profile]);

  const switchUnitSystem = (next: UnitSystem) => {
    if (next === unitSystem) return;
    haptics.tap();
    if (next === 'imperial') {
      if (heightCm && Number(heightCm) > 0) {
        const fi = cmToFeetInches(Number(heightCm));
        setHeightFt(String(fi.feet));
        setHeightIn(String(fi.inches));
      }
      if (weight && Number(weight) > 0) {
        setWeight(String(fromKg(Number(weight), 'lb')));
      }
    } else {
      if (heightFt || heightIn) {
        setHeightCm(String(feetInchesToCm(Number(heightFt) || 0, Number(heightIn) || 0)));
      }
      if (weight && Number(weight) > 0) {
        setWeight(String(fromKg(toKg(Number(weight), 'lb'), 'kg')));
      }
    }
    setUnitSystem(next);
  };

  const resolvedHeightCm =
    unitSystem === 'imperial'
      ? heightFt || heightIn
        ? feetInchesToCm(Number(heightFt) || 0, Number(heightIn) || 0)
        : undefined
      : heightCm
        ? Number(heightCm)
        : undefined;

  const resolvedWeightKg =
    weight && Number(weight) > 0
      ? unitSystem === 'imperial'
        ? toKg(Number(weight), 'lb')
        : Number(weight)
      : undefined;

  const previewTdee = computeFormulaTdee(
    {
      ...profile,
      sex,
      birthDate: birthDate || undefined,
      heightCm: resolvedHeightCm,
      bodyFatPercent: bf ? Number(bf) : undefined,
      dailySteps,
      workoutsPerWeek,
    },
    resolvedWeightKg
  );

  const handleSkip = async () => {
    haptics.tap();
    await updateProfile({ onboardingDismissed: true });
    onClose();
  };

  const handleSave = async () => {
    haptics.success();
    const bfNum = bf ? Number(bf) : undefined;
    const validBf = bfNum && bfNum >= 3 && bfNum <= 60 ? bfNum : undefined;

    await updateProfile({
      unitSystem,
      weightUnit: unitSystem === 'imperial' ? 'lb' : 'kg',
      sex,
      birthDate: birthDate || undefined,
      heightCm: resolvedHeightCm,
      bodyFatPercent: validBf,
      dailySteps,
      workoutsPerWeek,
      onboardingDismissed: true,
    });

    if (resolvedWeightKg && resolvedWeightKg >= 25 && resolvedWeightKg <= 350) {
      const today = toDateKey();
      await upsertWeightEntry({
        id: `w_${today}`,
        date: today,
        weightKg: Math.round(resolvedWeightKg * 100) / 100,
        bodyFatPercent: validBf,
        createdAt: new Date().toISOString(),
      });
    }

    onClose();
  };

  const inputCls =
    'tabular h-12 w-full rounded-xl bg-[#31374B] px-3 text-sm text-white placeholder:text-zinc-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_4px_12px_rgba(0,0,0,0.2)] focus:bg-[#373E54] focus:outline-none';

  return (
    <BottomSheet
      open={open}
      onClose={() => void handleSkip()}
      size="medium"
      title="Body Profile"
      headerRight={
        !profile.onboardingDismissed ? (
          <button
            type="button"
            onClick={() => void handleSkip()}
            className="glass-btn rounded-full px-3 py-1 text-xs font-medium text-zinc-200 active:scale-95 hover:text-white"
          >
            Skip
          </button>
        ) : undefined
      }
    >
      <div className="space-y-3.5 pb-2">
        {/* Sex + Units segmented controls */}
        <div className="grid grid-cols-2 gap-2">
          <div className="glass-tile grid grid-cols-2 gap-1 rounded-2xl p-1">
            {(['male', 'female'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  haptics.tap();
                  setSex(s);
                }}
                className={`h-9 rounded-xl text-xs font-semibold capitalize active:scale-95 ${
                  sex === s ? 'glass-accent-violet text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="glass-tile grid grid-cols-2 gap-1 rounded-2xl p-1">
            {(
              [
                { id: 'metric', label: 'Metric' },
                { id: 'imperial', label: 'Imperial' },
              ] as const
            ).map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => switchUnitSystem(u.id)}
                className={`h-9 rounded-xl text-xs font-semibold active:scale-95 ${
                  unitSystem === u.id ? 'glass-fab text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {u.label}
              </button>
            ))}
          </div>
        </div>

        {/* Date of Birth */}
        <DatePickerRow
          value={birthDate}
          onChange={setBirthDate}
          label="Birth Date"
          optional
          emptyLabel="Select"
          allowYearPicker
          hideSteppers
        />

        {/* Height, Weight, BF% with subtle inline unit indicators */}
        <div className="grid grid-cols-2 gap-2">
          {unitSystem === 'metric' ? (
            <div className="relative">
              <input
                type="number"
                inputMode="numeric"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                placeholder="Height"
                className={`${inputCls} ${heightCm ? 'pr-10' : 'pr-14'}`}
              />
              {heightCm ? (
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-zinc-400">
                  cm
                </span>
              ) : (
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[0.7rem] text-zinc-600">
                  optional
                </span>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              <div className="relative">
                <input
                  type="number"
                  inputMode="numeric"
                  value={heightFt}
                  onChange={(e) => setHeightFt(e.target.value)}
                  placeholder="ft"
                  className={`${inputCls} pr-7`}
                />
                {heightFt && (
                  <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-zinc-400">
                    ft
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type="number"
                  inputMode="numeric"
                  value={heightIn}
                  onChange={(e) => setHeightIn(e.target.value)}
                  placeholder="in"
                  className={`${inputCls} pr-7`}
                />
                {heightIn && (
                  <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-zinc-400">
                    in
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="relative">
            <input
              type="number"
              step="0.1"
              inputMode="decimal"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="Weight"
              className={`${inputCls} ${weight ? 'pr-10' : 'pr-14'}`}
            />
            {weight ? (
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-zinc-400">
                {unitSystem === 'imperial' ? 'lb' : 'kg'}
              </span>
            ) : (
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[0.7rem] text-zinc-600">
                optional
              </span>
            )}
          </div>
        </div>

        <div className="relative">
          <input
            type="number"
            step="0.5"
            inputMode="decimal"
            value={bf}
            onChange={(e) => setBf(e.target.value)}
            placeholder="Body Fat"
            className={`${inputCls} ${bf ? 'pr-9' : 'pr-16'}`}
          />
          {bf ? (
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-zinc-400">
              %
            </span>
          ) : (
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[0.7rem] text-zinc-600">
              optional
            </span>
          )}
        </div>

        <ActivityControls
          steps={dailySteps}
          workouts={workoutsPerWeek}
          onChangeSteps={setDailySteps}
          onChangeWorkouts={setWorkoutsPerWeek}
          accent="violet"
        />

        {previewTdee && (
          <div className="surface-elevated flex items-center justify-between rounded-2xl px-4 py-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-400" />
              <div>
                <div className="text-xs font-medium text-zinc-200">Formula TDEE</div>
                <div className="tabular text-[0.76rem] text-zinc-500">
                  BMR {previewTdee.bmr} + NEAT {previewTdee.neat} + EAT {previewTdee.eat} + TEF{' '}
                  {previewTdee.tef}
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
            className="glass-accent-violet flex h-11 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-white active:scale-[0.98]"
          >
            <span>Save</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
