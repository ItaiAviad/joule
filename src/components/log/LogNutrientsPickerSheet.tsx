import { BottomSheet } from '@/components/ui/BottomSheet';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { NutrientChips } from '@/components/ui/NutrientChips';
import { NUTRIENT_META_BY_KEY } from '@/core/nutrientsCatalog';
import { useStorePick } from '@/store/useAppStore';
import { showsAllLogHours } from './logPrefs';

interface LogNutrientsPickerSheetProps {
  open: boolean;
  onClose: () => void;
}

const LOG_EXTRA_KEYS = ['fiber', 'sugar', 'sodium', 'caffeine', 'saturatedFat'] as const;

export function LogNutrientsPickerSheet({ open, onClose }: LogNutrientsPickerSheetProps) {
  const { profile, updateProfile } = useStorePick('profile', 'updateProfile');
  const current = profile.pinnedLogNutrients ?? [];

  return (
    <BottomSheet open={open} onClose={onClose}>
      <div className="space-y-4 pb-2">
        <div className="flex items-center justify-between px-0.5">
          <span className="section-label">
            Summary bar nutrients
          </span>
          <span className="tabular text-xs font-medium text-zinc-400">
            {current.length} / 3 pinned
          </span>
        </div>

        <NutrientChips
          options={LOG_EXTRA_KEYS.map((key) => ({ ...NUTRIENT_META_BY_KEY[key], key }))}
          selected={current}
          max={3}
          onChange={(next) => void updateProfile({ pinnedLogNutrients: next })}
        />

        <div className="space-y-2">
          <div className="px-0.5 section-label">
            Timeline
          </div>
          <div className="surface-card divide-y divide-white/[0.07] rounded-2xl">
            <ToggleRow
              label="Hour totals"
              hint="Show kcal and macros for each hour"
              checked={profile.showHourTotals !== false}
              onChange={(v) => void updateProfile({ showHourTotals: v })}
            />
            <ToggleRow
              label="Swipe actions"
              hint="Swipe to copy or delete"
              checked={profile.logRowSwipeActions !== false}
              onChange={(v) => void updateProfile({ logRowSwipeActions: v })}
            />
            <ToggleRow
              label="Exact times"
              hint="Show the time of each item"
              checked={Boolean(profile.showExactLogTime)}
              onChange={(v) => void updateProfile({ showExactLogTime: v })}
            />
            <ToggleRow
              label="All 24 hours"
              hint="Show empty hours"
              checked={showsAllLogHours(profile)}
              onChange={(v) => void updateProfile({ showAllLogHours: v })}
            />
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
