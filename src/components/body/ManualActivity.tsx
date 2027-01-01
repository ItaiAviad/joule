import { NumberField } from '@/components/ui/NumberField';
import { useStorePick } from '@/store/useAppStore';

/** The user's own NEAT and EAT. They stand in for steps and workouts wherever those are shown. */
export function ManualActivity() {
  const { profile, updateProfile } = useStorePick('profile', 'updateProfile');
  return (
    <div className="grid grid-cols-2 gap-2">
      <NumberField
        label="NEAT"
        unit="kcal"
        whole
        value={profile.customNeatKcal ?? ''}
        placeholder="Auto"
        onChange={(v) => void updateProfile({ customNeatKcal: v ? Number(v) : undefined })}
      />
      <NumberField
        label="EAT"
        unit="kcal"
        whole
        value={profile.eatKcal}
        onChange={(v) => void updateProfile({ eatKcal: Number(v) || 0 })}
      />
    </div>
  );
}
