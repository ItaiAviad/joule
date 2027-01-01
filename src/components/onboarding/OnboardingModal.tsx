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
import { ActivitySettings } from '@/components/body/ActivitySettings';
import { BmrFormulaSetting } from '@/components/body/BmrFormulaSetting';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { NumberField } from '@/components/ui/NumberField';
import { DatePickerRow } from '@/components/ui/DatePickerRow';
import type { BiologicalSex } from '@/types/biometric';

interface OnboardingModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * The activity and body facts behind the expenditure, and its formula: the preferences of the Body page.
 * The first run shows the same facts as an optional setup with Skip and Save; later, closing saves.
 */
export function OnboardingModal({ open, onClose }: OnboardingModalProps) {
  const { profile, updateProfile } = useStorePick('profile', 'updateProfile');
  const firstRun = !profile.onboardingDismissed;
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
    // Only when it opens: the settings below save at once and must not undo what is typed here
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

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
    if (firstRun) haptics.success();
    await updateProfile({
      unitSystem,
      ...(unitSystem !== (profile.unitSystem ?? 'metric') && {
        weightUnit: unitSystem === 'imperial' ? ('lb' as const) : ('kg' as const),
      }),
      sex,
      birthDate: birthDate || undefined,
      heightCm: resolvedHeightCm,
      onboardingDismissed: true,
    });

    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => void (firstRun ? handleSkip() : handleSave())}
      size="tall"
      title={firstRun ? 'Profile' : undefined}
      headerRight={
        firstRun ? (
          <button
            type="button"
            onClick={() => void handleSkip()}
            className="glass-btn rounded-full px-3 py-1 text-xs font-medium text-zinc-200 active:scale-95 hover:text-white"
          >
            Skip
          </button>
        ) : undefined
      }
      footer={firstRun && <SubmitButton label="Save profile" onClick={() => void handleSave()} />}
    >
      <div className="space-y-2 pb-2">
        {/* What changes most often comes first */}
        {!firstRun && (
          <>
            <p className="section-label px-0.5">Activity</p>
            <ActivitySettings />
            <p className="section-label px-0.5 pt-3">Body</p>
          </>
        )}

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

        {unitSystem === 'metric' ? (
          <NumberField label="Height" unit="cm" value={heightCm} onChange={setHeightCm} optional />
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="Height" unit="ft" whole value={heightFt} onChange={setHeightFt} />
            <NumberField label="Height" unit="in" value={heightIn} onChange={setHeightIn} />
          </div>
        )}

        {!firstRun && (
          <>
            <p className="section-label px-0.5 pt-3">BMR formula</p>
            <BmrFormulaSetting />
          </>
        )}
      </div>
    </BottomSheet>
  );
}
