import { Check, RotateCcw } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { haptics } from '@/core/haptics';
import {
  DEFAULT_HOME_NUTRIENTS,
  NUTRIENT_SECTION_ORDER,
  TRACKABLE_NUTRIENTS,
  type TrackableNutrientKey,
} from '@/core/nutrientsCatalog';
import { useAppStore } from '@/store/useAppStore';

interface HomeNutrientsPickerSheetProps {
  open: boolean;
  onClose: () => void;
}

export function HomeNutrientsPickerSheet({ open, onClose }: HomeNutrientsPickerSheetProps) {
  const { profile, updateProfile } = useAppStore();
  const selected: TrackableNutrientKey[] =
    profile.pinnedHomeNutrients && profile.pinnedHomeNutrients.length > 0
      ? profile.pinnedHomeNutrients
      : DEFAULT_HOME_NUTRIENTS;

  const toggle = (key: TrackableNutrientKey) => {
    haptics.tap();
    const exists = selected.includes(key);
    if (exists && selected.length <= 1) return; // Always keep at least 1 nutrient visible
    const next = exists ? selected.filter((k) => k !== key) : [...selected, key];
    void updateProfile({ pinnedHomeNutrients: next });
  };

  const resetDefaults = () => {
    haptics.tap();
    void updateProfile({ pinnedHomeNutrients: DEFAULT_HOME_NUTRIENTS });
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Home Nutrients">
      <div className="space-y-4 pb-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-400">
            Select nutrients to show on Home ({selected.length} selected).
          </span>
          <button
            type="button"
            onClick={resetDefaults}
            className="flex h-8 items-center gap-1.5 rounded-xl border border-white/10 bg-[#242836] px-2.5 text-[11px] font-medium text-zinc-300 active:scale-95 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </div>

        {NUTRIENT_SECTION_ORDER.map((section) => {
          const items = TRACKABLE_NUTRIENTS.filter((n) => n.section === section);
          return (
            <div key={section} className="space-y-2">
              <div className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
                {section}
              </div>
              <div className="flex flex-wrap gap-2">
                {items.map((item) => {
                  const active = selected.includes(item.key);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggle(item.key)}
                      className={`flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium active:scale-95 ${
                        active
                          ? 'border-[#7C6CF6]/70 bg-[#7C6CF6]/20 text-white'
                          : 'border-white/[0.08] bg-[#242836] text-zinc-300 hover:border-white/20'
                      }`}
                    >
                      {active && <Check className="h-3.5 w-3.5 text-[#A78BFA]" />}
                      <span>{item.shortLabel}</span>
                      <span className="text-[10px] text-zinc-500">{item.unit}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onClose();
          }}
          className="h-11 w-full rounded-2xl bg-[#7C6CF6] text-sm font-semibold text-white active:scale-[0.98]"
        >
          Done
        </button>
      </div>
    </BottomSheet>
  );
}
