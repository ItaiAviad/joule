import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronRight, Sliders } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { sumLogEntries } from '@/core/nutrition';
import { haptics } from '@/core/haptics';
import type { TrackableNutrientKey } from '@/core/nutrientsCatalog';
import { useAppStore } from '@/store/useAppStore';
import { MacroBar } from '@/components/ui/MacroBar';
import { RingGauge } from '@/components/ui/RingGauge';
import {
  NutrientBreakdownSheet,
  type SelectedNutrientInfo,
} from './NutrientBreakdownSheet';
import type { NutrientProfile } from '@/types/nutrition';

interface NutrientsViewProps {
  focusNutrient?: TrackableNutrientKey | null;
  onBack: () => void;
  onEditTargets: () => void;
}

interface NutrientRowDef {
  key: keyof NutrientProfile;
  label: string;
  unit: string;
  refValue?: number; // Optional general label reference for subtle bar context
}

interface NutrientSectionDef {
  id: string;
  title: string;
  defaultOpen: boolean;
  items: NutrientRowDef[];
}

const NUTRIENT_SECTIONS: NutrientSectionDef[] = [
  {
    id: 'carbs_fats',
    title: 'Carbs & Lipids',
    defaultOpen: true,
    items: [
      { key: 'fiber', label: 'Dietary Fiber', unit: 'g' },
      { key: 'sugar', label: 'Total Sugars', unit: 'g' },
      { key: 'addedSugar', label: 'Added Sugars', unit: 'g' },
      { key: 'saturatedFat', label: 'Saturated Fat', unit: 'g', refValue: 20 },
      { key: 'monounsaturatedFat', label: 'Monounsaturated Fat', unit: 'g' },
      { key: 'polyunsaturatedFat', label: 'Polyunsaturated Fat', unit: 'g' },
      { key: 'transFat', label: 'Trans Fat', unit: 'g' },
      { key: 'cholesterol', label: 'Cholesterol', unit: 'mg', refValue: 300 },
    ],
  },
  {
    id: 'minerals',
    title: 'Minerals & Electrolytes',
    defaultOpen: true,
    items: [
      { key: 'sodium', label: 'Sodium', unit: 'mg', refValue: 2300 },
      { key: 'potassium', label: 'Potassium', unit: 'mg', refValue: 3400 },
      { key: 'calcium', label: 'Calcium', unit: 'mg', refValue: 1000 },
      { key: 'iron', label: 'Iron', unit: 'mg', refValue: 18 },
      { key: 'magnesium', label: 'Magnesium', unit: 'mg', refValue: 400 },
      { key: 'zinc', label: 'Zinc', unit: 'mg', refValue: 11 },
    ],
  },
  {
    id: 'vitamins',
    title: 'Vitamins',
    defaultOpen: false,
    items: [
      { key: 'vitaminD', label: 'Vitamin D', unit: 'mcg', refValue: 15 },
      { key: 'vitaminC', label: 'Vitamin C', unit: 'mg', refValue: 90 },
      { key: 'vitaminA', label: 'Vitamin A', unit: 'mcg', refValue: 900 },
      { key: 'vitaminB12', label: 'Vitamin B12', unit: 'mcg', refValue: 2.4 },
      { key: 'folate', label: 'Folate', unit: 'mcg', refValue: 400 },
    ],
  },
  {
    id: 'other',
    title: 'Other',
    defaultOpen: false,
    items: [
      { key: 'caffeine', label: 'Caffeine', unit: 'mg', refValue: 400 },
      { key: 'alcohol', label: 'Alcohol', unit: 'g' },
    ],
  },
];

export function NutrientsView({ focusNutrient, onBack, onEditTargets }: NutrientsViewProps) {
  const { foodLogs, selectedDate, targets } = useAppStore();
  const [hideZero, setHideZero] = useState(false);
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);
  const [selectedNutrient, setSelectedNutrient] = useState<SelectedNutrientInfo | null>(null);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => {
    const initial = Object.fromEntries(NUTRIENT_SECTIONS.map((s) => [s.id, s.defaultOpen]));
    if (focusNutrient) {
      const match = NUTRIENT_SECTIONS.find((s) => s.items.some((it) => it.key === focusNutrient));
      if (match) initial[match.id] = true;
    }
    return initial;
  });

  useEffect(() => {
    if (!focusNutrient) return;
    const match = NUTRIENT_SECTIONS.find((s) => s.items.some((it) => it.key === focusNutrient));
    if (match) {
      setOpenSections((prev) => ({ ...prev, [match.id]: true }));
    }
    setHideZero(false);
    setHighlightedKey(focusNutrient);

    const scrollTimer = window.setTimeout(() => {
      const el = document.querySelector(`[data-nutrient-key="${focusNutrient}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    const clearTimer = window.setTimeout(() => setHighlightedKey(null), 1600);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [focusNutrient]);

  const dayLogs = foodLogs.filter((l) => l.date === selectedDate);
  const totals = sumLogEntries(dayLogs);
  const remaining = targets.calories - totals.calories;
  const accents = APP_CONFIG.theme.accents;

  const toggleSection = (id: string) => {
    haptics.tap();
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-4">
      {/* Clean minimal header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onBack();
            }}
            aria-label="Back"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1A1E2B] text-zinc-300 shadow-sm shadow-black/25 active:scale-95 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <h1 className="text-sm font-semibold text-white">Macros &amp; Nutrients</h1>
        </div>

        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onEditTargets();
          }}
          className="flex h-9 items-center gap-1.5 rounded-xl bg-[#1A1E2B] px-3 text-xs font-medium text-zinc-300 shadow-sm shadow-black/25 active:scale-95 hover:text-white"
        >
          <Sliders className="h-3.5 w-3.5" />
          <span>Targets</span>
        </button>
      </div>

      {/* Primary Macros Card */}
      <div className="surface-card space-y-4 rounded-2xl p-4">
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            setSelectedNutrient({
              key: 'calories',
              label: 'Calories',
              unit: 'kcal',
              color: accents.calories,
              target: targets.calories,
            });
          }}
          className="flex w-full items-center gap-4 text-left active:scale-[0.99]"
        >
          <RingGauge
            value={totals.calories}
            max={targets.calories}
            size={88}
            strokeWidth={7}
            color={accents.calories}
            centerTop={totals.calories.toLocaleString()}
            centerBottom="kcal"
          />
          <div className="flex-1 space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-zinc-400">Target</span>
              <span className="tabular text-sm font-semibold text-white">
                {targets.calories.toLocaleString()} kcal
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-zinc-400">
                {remaining >= 0 ? 'Remaining' : 'Over'}
              </span>
              <span
                className={`tabular text-sm font-semibold ${
                  remaining >= 0 ? 'text-zinc-200' : 'text-rose-400'
                }`}
              >
                {Math.abs(remaining).toLocaleString()} kcal
              </span>
            </div>
          </div>
        </button>

        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { key: 'protein', label: 'Protein', value: totals.protein, target: targets.protein, color: accents.protein },
              { key: 'carbs', label: 'Carbs', value: totals.carbs, target: targets.carbs, color: accents.carbs },
              { key: 'fat', label: 'Fat', value: totals.fat, target: targets.fat, color: accents.fat },
              { key: 'fiber', label: 'Fiber', value: totals.fiber, target: targets.fiber, color: accents.fiber },
            ] as const
          ).map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => {
                haptics.tap();
                setSelectedNutrient({
                  key: m.key,
                  label: m.label,
                  unit: 'g',
                  color: m.color,
                  target: m.target,
                });
              }}
              className="rounded-xl bg-white/[0.03] p-2.5 text-left active:scale-[0.98] hover:bg-white/[0.06]"
            >
              <MacroBar label={m.label} value={m.value} target={m.target} color={m.color} />
            </button>
          ))}
        </div>
      </div>

      {/* Modular Collapsible Nutrient Sections */}
      <div className="flex items-center justify-between px-1">
        <span className="text-[0.76rem] font-semibold tracking-wider text-zinc-500 uppercase">
          Label Nutrients
        </span>
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            setHideZero((v) => !v);
          }}
          className="text-[0.76rem] font-medium text-[#5B8DEF]"
        >
          {hideZero ? 'Show all' : 'Hide 0 values'}
        </button>
      </div>

      <div className="space-y-2.5">
        {NUTRIENT_SECTIONS.map((sec) => {
          const isOpen = Boolean(openSections[sec.id]);
          const rows = sec.items
            .map((it) => ({ ...it, val: totals[it.key] ?? 0 }))
            .filter((it) => (!hideZero ? true : it.val > 0));
          const nonZeroCount = sec.items.filter((it) => (totals[it.key] ?? 0) > 0).length;

          return (
            <div key={sec.id} className="surface-card overflow-hidden rounded-2xl">
              <button
                type="button"
                onClick={() => toggleSection(sec.id)}
                className="flex w-full items-center justify-between px-4 py-3 text-left transition active:bg-white/[0.02]"
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-zinc-200">{sec.title}</span>
                  {nonZeroCount > 0 && (
                    <span className="tabular rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[0.7rem] text-zinc-400">
                      {nonZeroCount}
                    </span>
                  )}
                </div>
                {isOpen ? (
                  <ChevronDown className="h-4 w-4 text-zinc-500" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-zinc-500" />
                )}
              </button>

              {isOpen && (
                <div className="divide-y divide-white/[0.05] border-t border-white/[0.06]">
                  {rows.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-zinc-500">None logged today</div>
                  ) : (
                    rows.map((r) => (
                      <button
                        key={r.key}
                        data-nutrient-key={r.key}
                        type="button"
                        onClick={() => {
                          haptics.tap();
                          setSelectedNutrient({
                            key: r.key,
                            label: r.label,
                            unit: r.unit,
                            color: accents.fiber,
                            target: r.key === 'fiber' ? targets.fiber : r.refValue,
                          });
                        }}
                        className={`flex w-full items-center justify-between px-4 py-2.5 text-left transition-colors active:bg-white/[0.04] hover:bg-white/[0.03] ${
                          highlightedKey === r.key ? 'bg-[#7C6CF6]/20' : ''
                        }`}
                      >
                        <span className="text-xs text-zinc-300">{r.label}</span>
                        <span className="flex items-center gap-1.5">
                          <span className="tabular text-xs font-semibold text-white">
                            {r.val}
                            <span className="ml-0.5 font-normal text-zinc-500">{r.unit}</span>
                            {r.refValue && (
                              <span className="ml-1.5 font-normal text-zinc-600">
                                / {r.refValue}
                              </span>
                            )}
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 text-zinc-600" />
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <NutrientBreakdownSheet
        nutrient={selectedNutrient}
        dayLogs={dayLogs}
        dateLabel={selectedDate}
        onClose={() => setSelectedNutrient(null)}
      />
    </div>
  );
}
