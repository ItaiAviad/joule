import { useEffect, useState } from 'react';
import { Segmented } from '@/components/ui/Segmented';
import {
  cmToFeetInches,
  feetInchesToCm,
  type UnitSystem,
} from '@/core/units';
import { useStorePick } from '@/store/useAppStore';
import { ActivitySettings } from '@/components/body/ActivitySettings';
import { BmrFormulaSetting } from '@/components/body/BmrFormulaSetting';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { NumberField } from '@/components/ui/NumberField';
import { DatePickerRow } from '@/components/ui/DatePickerRow';
import type { BiologicalSex } from '@/types/biometric';

interface BodyPrefsSheetProps {
  open: boolean;
  onClose: () => void;
}

/**
 * The activity and body facts behind the expenditure, and its formula: the preferences of the Body page.
 * Closing saves.
 */
export function BodyPrefsSheet({ open, onClose }: BodyPrefsSheetProps) {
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
      // Whole inches are less exact: an untouched height keeps its centimeters
      const fi = cmToFeetInches(Number(heightCm) || 0);
      const same = String(fi.feet) === heightFt && String(fi.inches) === heightIn;
      if ((heightFt || heightIn) && !same) {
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

  const handleSave = async () => {
    await updateProfile({
      unitSystem,
      ...(unitSystem !== (profile.unitSystem ?? 'metric') && {
        weightUnit: unitSystem === 'imperial' ? ('lb' as const) : ('kg' as const),
      }),
      sex,
      birthDate: birthDate || undefined,
      heightCm: resolvedHeightCm,
    });

    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => void handleSave()}
      size="tall"
    >
      <div className="space-y-2 pb-2">
        {/* What changes most often comes first */}
        <p className="section-label px-0.5">Activity</p>
        <ActivitySettings />
        <p className="section-label px-0.5 pt-3">Body</p>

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
        />

        {unitSystem === 'metric' ? (
          <NumberField label="Height" unit="cm" max={300} value={heightCm} onChange={setHeightCm} optional />
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="Height" unit="ft" whole max={9} value={heightFt} onChange={setHeightFt} />
            <NumberField label="Height" unit="in" max={11.99} value={heightIn} onChange={setHeightIn} />
          </div>
        )}

        <p className="section-label px-0.5 pt-3">BMR formula</p>
            <BmrFormulaSetting />
      </div>
    </BottomSheet>
  );
}
