import { Check, RotateCcw } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { haptics } from '@/core/haptics';
import {
  DEFAULT_NUTRITION_CARD_BARS,
  NUTRIENT_SECTION_ORDER,
  TRACKABLE_NUTRIENTS,
  type NutritionBarKey,
} from '@/core/nutrientsCatalog';
import { useAppStore } from '@/store/useAppStore';

interface NutritionBarsPickerSheetProps {
  open: boolean;
  onClose: () => void;
}

const MAX_BARS = 4;

const CORE_MACROS: { key: NutritionBarKey; label: string; unit: string }[] = [
  { key: 'protein', label: 'Protein', unit: 'g' },
  { key: 'carbs', label: 'Carbs', unit: 'g' },
  { key: 'fat', label: 'Fat', unit: 'g' },
];

export function NutritionBarsPickerSheet({ open, onClose }: NutritionBarsPickerSheetProps) {
  const { profile, updateProfile } = useAppStore();
  const selected: NutritionBarKey[] = profile.nutritionCardNutrients ?? DEFAULT_NUTRITION_CARD_BARS;

  const toggle = (key: NutritionBarKey) => {
    const exists = selected.includes(key);
    if (!exists && selected.length >= MAX_BARS) return;
    haptics.tap();
    const next = exists ? selected.filter((k) => k !== key) : [...selected, key];
    void updateProfile({ nutritionCardNutrients: next });
  };

  const resetDefaults = () => {
    haptics.tap();
    void updateProfile({ nutritionCardNutrients: [...DEFAULT_NUTRITION_CARD_BARS] });
  };

  const atLimit = selected.length >= MAX_BARS;

  return (
    <BottomSheet open={open} onClose={onClose} title="Nutrition Bars">
      <div className="space-y-4 pb-2">
        <div className="flex items-center justify-between">
          <span className="tabular text-xs font-medium text-zinc-400">
            {selected.length} / {MAX_BARS}
          </span>
          <button
            type="button"
            onClick={resetDefaults}
            aria-label="Reset nutrition bars"
            title="Reset to defaults"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2B3144] text-zinc-300 active:scale-95 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Core Macros */}
        <div className="space-y-2">
          <div className="text-[0.76rem] font-semibold tracking-wider text-zinc-500 uppercase">
            Macros
          </div>
          <div className="flex flex-wrap gap-2">
            {CORE_MACROS.map((item) => {
              const active = selected.includes(item.key);
              const disabled = !active && atLimit;
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggle(item.key)}
                  className={`flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium transition-colors duration-100 active:scale-95 disabled:opacity-35 ${
                    active
                      ? 'bg-[#7C6CF6] text-white'
                      : 'bg-[#31374B] text-zinc-300 hover:bg-[#31374B]'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className={`text-[0.7rem] ${active ? 'text-white/70' : 'text-zinc-500'}`}>
                    {item.unit}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Trackable Label Nutrients */}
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
                  const disabled = !active && atLimit;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      disabled={disabled}
                      onClick={() => toggle(item.key)}
                      className={`flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium transition-colors duration-100 active:scale-95 disabled:opacity-35 ${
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
