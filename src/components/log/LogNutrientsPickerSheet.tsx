import { Check } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { showsAllLogHours } from './logPrefs';

interface LogNutrientsPickerSheetProps {
  open: boolean;
  onClose: () => void;
}

const LOG_EXTRA_OPTIONS = [
  { id: 'fiber', label: 'Fiber', unit: 'g' },
  { id: 'sugar', label: 'Sugar', unit: 'g' },
  { id: 'sodium', label: 'Sodium', unit: 'mg' },
  { id: 'caffeine', label: 'Caffeine', unit: 'mg' },
  { id: 'saturatedFat', label: 'Sat Fat', unit: 'g' },
] as const;

export function LogNutrientsPickerSheet({ open, onClose }: LogNutrientsPickerSheetProps) {
  const { profile, updateProfile } = useAppStore();
  const current = profile.pinnedLogNutrients ?? [];

  const toggle = (id: (typeof LOG_EXTRA_OPTIONS)[number]['id']) => {
    haptics.tap();
    const active = current.includes(id);
    const next = active
      ? current.filter((x) => x !== id)
      : current.length < 3
        ? [...current, id]
        : current;
    void updateProfile({ pinnedLogNutrients: next });
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Log Preferences">
      <div className="space-y-4 pb-2">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[0.7rem] font-semibold tracking-wider text-zinc-500 uppercase">
            Summary bar nutrients
          </span>
          <span className="tabular text-xs font-medium text-zinc-400">
            {current.length} / 3 pinned
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {LOG_EXTRA_OPTIONS.map((opt) => {
            const active = current.includes(opt.id);
            const disabled = !active && current.length >= 3;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                onClick={() => toggle(opt.id)}
                className={`flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium transition-colors duration-100 active:scale-95 ${
                  active
                    ? 'glass-pill-violet'
                    : disabled
                      ? 'cursor-not-allowed bg-[#1E2230] text-zinc-600'
                      : 'glass-btn text-zinc-200'
                }`}
              >
                <span>{opt.label}</span>
                <span className={`text-[0.7rem] ${active ? 'text-white/70' : 'text-zinc-500'}`}>
                  {opt.unit}
                </span>
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          <div className="px-0.5 text-[0.7rem] font-semibold tracking-wider text-zinc-500 uppercase">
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

        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onClose();
          }}
          className="glass-accent-violet flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold text-white active:scale-[0.98]"
        >
          <Check className="h-4 w-4 stroke-[2.5]" />
          <span>Done</span>
        </button>
      </div>
    </BottomSheet>
  );
}
