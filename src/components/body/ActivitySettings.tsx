import { FloatingSelect } from '@/components/ui/FloatingSelect';
import { NumberField } from '@/components/ui/NumberField';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { DEFAULT_WORKOUT_MET, resolveDailySteps, WORKOUT_INTENSITIES } from '@/core/tdee';
import { useStorePick } from '@/store/useAppStore';

/**
 * The usual activity behind NEAT and EAT, or the user's own numbers for them. Every change saves at once.
 * Both take two lines, so the switch stays under the finger.
 */
export function ActivitySettings() {
  const { profile, updateProfile } = useStorePick('profile', 'updateProfile');
  const met: number = profile.workoutMet ?? DEFAULT_WORKOUT_MET;

  return (
    <div className="space-y-2">
      {profile.useManualTdeeKcal ? (
        <>
          <NumberField
            label="NEAT"
            max={9999}
            unit="kcal"
            whole
            value={profile.customNeatKcal ?? ''}
            placeholder="Auto"
            onChange={(v) => void updateProfile({ customNeatKcal: v ? Number(v) : undefined })}
          />
          <NumberField
            label="EAT"
            max={9999}
            unit="kcal"
            whole
            value={profile.eatKcal}
            onChange={(v) => void updateProfile({ eatKcal: Number(v) || 0 })}
          />
        </>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Steps / day"
            whole
            value={resolveDailySteps(profile)}
            onChange={(v) => void updateProfile({ dailySteps: Number(v) || 0 })}
          />
          <NumberField
            label="Workouts / wk"
            max={99}
            whole
            value={profile.workoutsPerWeek ?? 3}
            onChange={(v) => void updateProfile({ workoutsPerWeek: Number(v) || 0 })}
          />
          <NumberField
            label="Workout"
            max={999}
            unit="min"
            whole
            value={profile.avgWorkoutMinutes ?? 50}
            onChange={(v) => void updateProfile({ avgWorkoutMinutes: Number(v) || 0 })}
          />
          {/* As high as the number fields */}
          <div className="[&>div>button]:h-12 [&>div>button]:py-0">
            <FloatingSelect
              label="Intensity"
              align="right"
              value={met}
              displayValue={WORKOUT_INTENSITIES.find((i) => i.met === met)?.label ?? `${met} MET`}
              options={WORKOUT_INTENSITIES.map((i) => ({ value: i.met, label: `${i.label}: ${i.example}` }))}
              onChange={(workoutMet) => void updateProfile({ workoutMet })}
            />
          </div>
        </div>
      )}

      <div className="surface-card overflow-hidden rounded-xl">
        <ToggleRow
          label="Manual NEAT and EAT"
          checked={Boolean(profile.useManualTdeeKcal)}
          onChange={(v) => void updateProfile({ useManualTdeeKcal: v })}
        />
      </div>
    </div>
  );
}
