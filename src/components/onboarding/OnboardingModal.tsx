import { useEffect, useState } from 'react';
import { SubmitButton } from '@/components/ui/SubmitButton';
import { Segmented } from '@/components/ui/Segmented';
import {
  cmToFeetInches,
  feetInchesToCm,
  type UnitSystem,
} from '@/core/units';
import { haptics } from '@/core/haptics';
import { useStorePick } from '@/store/useAppStore';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { DatePickerRow } from '@/components/ui/DatePickerRow';
import type { BiologicalSex } from '@/types/biometric';

interface OnboardingModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Fully optional, skippable body profile setup.
 * Holds only facts that live nowhere else: weight, body fat and activity belong to the Body page.
 */
export function OnboardingModal({ open, onClose }: OnboardingModalProps) {
  const { profile, updateProfile } = useStorePick('profile', 'updateProfile');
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
  }, [open, profile]);

  const switchUnitSystem = (next: UnitSystem) => {
    if (next === unitSystem) return;
    if (next === 'imperial') {
      if (heightCm && Number(heightCm) > 0) {
        const fi = cmToFeetInches(Number(heightCm));
        setHeightFt(String(fi.feet));
        setHeightIn(String(fi.inches));
      }
    } else {
      if (heightFt || heightIn) {
        setHeightCm(String(feetInchesToCm(Number(heightFt) || 0, Number(heightIn) || 0)));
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

  const handleSkip = async () => {
    haptics.tap();
    await updateProfile({ onboardingDismissed: true });
    onClose();
  };

  const handleSave = async () => {
    haptics.success();
    await updateProfile({
      unitSystem,
      weightUnit: unitSystem === 'imperial' ? 'lb' : 'kg',
      sex,
      birthDate: birthDate || undefined,
      heightCm: resolvedHeightCm,
      onboardingDismissed: true,
    });

    onClose();
  };

  const inputCls =
    'glass-input tabular h-12 w-full rounded-xl px-3 text-sm text-white placeholder:text-zinc-500';

  return (
    <BottomSheet
      open={open}
      onClose={() => void handleSkip()}
      size="tall"
      title={profile.onboardingDismissed ? undefined : 'Profile'}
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
      footer={
        <SubmitButton label="Save profile" onClick={() => void handleSave()} />
      }
    >
      <div className="space-y-3.5 pb-2">
        {/* Sex + Units segmented controls */}
        <div className="grid grid-cols-2 gap-2">
          <Segmented
            label="Sex"
            options={[
              { id: 'male', label: 'Male' },
              { id: 'female', label: 'Female' },
            ]}
            value={sex}
            onChange={setSex}
          />
          <Segmented
            label="Units"
            options={[
              { id: 'metric', label: 'Metric' },
              { id: 'imperial', label: 'Imperial' },
            ]}
            value={unitSystem}
            onChange={switchUnitSystem}
          />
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

        {/* Height with subtle inline unit indicators */}
        <div>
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
        </div>
      </div>
    </BottomSheet>
  );
}
