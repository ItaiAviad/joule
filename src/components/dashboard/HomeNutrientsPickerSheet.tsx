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
  const selected: TrackableNutrientKey[] = profile.pinnedHomeNutrients ?? DEFAULT_HOME_NUTRIENTS;

  const toggle = (key: TrackableNutrientKey) => {
    haptics.tap();
    const exists = selected.includes(key);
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
          <span className="tabular text-xs font-medium text-zinc-400">
            {selected.length} selected
          </span>
          <button
            type="button"
            onClick={resetDefaults}
            aria-label="Reset home nutrients"
            title="Reset to defaults"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2B3144] text-zinc-300 active:scale-95 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {NUTRIENT_SECTION_ORDER.map((section) => {
          const items = TRACKABLE_NUTRIENTS.filter((n) => n.section === section);
          return (
            <div key={section} className="space-y-2">
              <div className="text-[0.76rem] font-semibold tracking-wider text-zinc-500 uppercase">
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
                      className={`flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium transition-colors duration-100 active:scale-95 ${
                        active
                          ? 'bg-[#7C6CF6] text-white'
                          : 'bg-[#31374B] text-zinc-300 hover:bg-[#31374B]'
                      }`}
                    >
                      <span>{item.shortLabel}</span>
                      <span className={`text-[0.7rem] ${active ? 'text-white/70' : 'text-zinc-500'}`}>
                        {item.unit}
                      </span>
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
          aria-label="Done"
          className="glass-accent-violet flex h-11 w-full items-center justify-center rounded-2xl text-white active:scale-[0.98]"
        >
          <Check className="h-5 w-5 stroke-[2.6]" />
        </button>
      </div>
    </BottomSheet>
  );
}
