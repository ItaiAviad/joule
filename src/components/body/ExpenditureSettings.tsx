import { NumberField } from '@/components/ui/NumberField';
import { Segmented } from '@/components/ui/Segmented';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { useStorePick } from '@/store/useAppStore';
import { ManualActivity } from './ManualActivity';

/** How the expenditure on the Body page is calculated. Every change saves at once. */
export function ExpenditureSettings() {
  const { profile, updateProfile } = useStorePick('profile', 'updateProfile');
  const bodyFat = profile.bodyFatPercent ?? 0;
  const hasBodyFat = bodyFat >= 3 && bodyFat <= 60;

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <span className="section-label px-0.5">BMR formula</span>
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
      </div>

      <div className="surface-card overflow-hidden rounded-xl">
        <ToggleRow
          label="Manual NEAT and EAT"
          checked={Boolean(profile.useManualTdeeKcal)}
          onChange={(v) => void updateProfile({ useManualTdeeKcal: v })}
        />
      </div>

      {/* Only what counts: workout time has no effect on manual numbers */}
      {profile.useManualTdeeKcal ? (
        <ManualActivity />
      ) : (
        <NumberField
          label="Workout"
          unit="min"
          whole
          value={profile.avgWorkoutMinutes ?? 50}
          onChange={(v) => void updateProfile({ avgWorkoutMinutes: Number(v) || 0 })}
        />
      )}
    </div>
  );
}
