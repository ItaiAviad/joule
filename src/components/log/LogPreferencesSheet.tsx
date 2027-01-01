import { BottomSheet } from '@/components/ui/BottomSheet';
import { Segmented } from '@/components/ui/Segmented';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { useStorePick } from '@/store/useAppStore';
import type { UserProfile } from '@/types/biometric';
import { showsAllLogHours } from './logPrefs';

interface LogPreferencesSheetProps {
  open: boolean;
  onClose: () => void;
}

const WEEK_DAYS = (['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const).map((label, i) => ({
  id: i as NonNullable<UserProfile['weekStartDay']>,
  label,
}));

/** What changes most is first. Targets are not here: they are edited where they are shown. */
export function LogPreferencesSheet({ open, onClose }: LogPreferencesSheetProps) {
  const { profile, updateProfile } = useStorePick('profile', 'updateProfile');
  const set = (patch: Partial<UserProfile>) => void updateProfile(patch);

  return (
    <BottomSheet open={open} onClose={onClose} keepMounted>
      <div className="space-y-4 pb-2">
        <div className="surface-card divide-y divide-white/[0.07] overflow-hidden rounded-2xl">
          <ToggleRow
            label="Hour totals"
            hint="Show kcal and macros for each hour"
            checked={profile.showHourTotals !== false}
            onChange={(v) => set({ showHourTotals: v })}
          />
          <ToggleRow
            label="All 24 hours"
            hint="Show empty hours"
            checked={showsAllLogHours(profile)}
            onChange={(v) => set({ showAllLogHours: v })}
          />
          <ToggleRow
            label="Exact times"
            hint="Show the time of each item"
            checked={Boolean(profile.showExactLogTime)}
            onChange={(v) => set({ showExactLogTime: v })}
          />
          <ToggleRow
            label="Swipe actions"
            hint="Swipe to copy or delete"
            checked={profile.logRowSwipeActions !== false}
            onChange={(v) => set({ logRowSwipeActions: v })}
          />
        </div>

        <div className="space-y-2">
          <div className="section-label px-0.5">Week starts on</div>
          <Segmented
            label="Week starts on"
            options={WEEK_DAYS}
            value={profile.weekStartDay ?? 0}
            onChange={(day) => set({ weekStartDay: day })}
          />
        </div>
      </div>
    </BottomSheet>
  );
}
