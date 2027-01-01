import { Segmented } from '@/components/ui/Segmented';
import { useStorePick } from '@/store/useAppStore';

/** The formula for energy at rest; Katch needs a body fat percentage. */
export function BmrFormulaSetting() {
  const { profile, updateProfile } = useStorePick('profile', 'updateProfile');
  const bodyFat = profile.bodyFatPercent ?? 0;
  const hasBodyFat = bodyFat >= 3 && bodyFat <= 60;

  return (
    <Segmented
      label="BMR formula"
      options={[
        { id: 'auto', label: 'Auto' },
        { id: 'mifflin', label: 'Mifflin' },
        { id: 'katch', label: 'Katch (BF%)', disabled: !hasBodyFat },
      ]}
      value={profile.bmrFormula === 'katch' && !hasBodyFat ? 'auto' : profile.bmrFormula}
      onChange={(id) => void updateProfile({ bmrFormula: id })}
    />
  );
}
