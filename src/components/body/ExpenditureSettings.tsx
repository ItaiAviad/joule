import { LabeledInput } from '@/components/ui/LabeledInput';
import { Segmented } from '@/components/ui/Segmented';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { useStorePick } from '@/store/useAppStore';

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

      <LabeledInput
        label="Workout length (min)"
        step="5"
        value={profile.avgWorkoutMinutes ?? 50}
        onChange={(v) =>
          void updateProfile({ avgWorkoutMinutes: Math.max(0, Number(v) || 0), useManualTdeeKcal: false })
        }
      />

      <div className="glass-btn overflow-hidden rounded-xl">
        <ToggleRow
          label="Manual NEAT and EAT"
          checked={Boolean(profile.useManualTdeeKcal)}
          onChange={(v) => void updateProfile({ useManualTdeeKcal: v })}
        />
      </div>

      {profile.useManualTdeeKcal && (
        <div className="grid grid-cols-2 gap-2">
          <LabeledInput
            label="NEAT kcal"
            placeholder="Auto"
            value={profile.customNeatKcal ?? ''}
            onChange={(v) => void updateProfile({ customNeatKcal: v ? Math.max(0, Number(v) || 0) : undefined })}
          />
          <LabeledInput
            label="EAT kcal"
            value={profile.eatKcal}
            onChange={(v) => void updateProfile({ eatKcal: Math.max(0, Number(v) || 0) })}
          />
        </div>
      )}
    </div>
  );
}
