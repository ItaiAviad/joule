import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { MacroTiles, macroTiles } from '@/components/ui/MacroTiles';
import { APP_CONFIG } from '@/config/app';
import { sumLogEntries } from '@/core/nutrition';
import { haptics } from '@/core/haptics';
import {
  NUTRIENT_SECTION_ORDER,
  TRACKABLE_NUTRIENTS,
  nutrientTarget,
  type TrackableNutrientKey,
} from '@/core/nutrientsCatalog';
import { useDayTargets, useStorePick } from '@/store/useAppStore';
import {
  NutrientBreakdownSheet,
  type SelectedNutrientInfo,
} from './NutrientBreakdownSheet';

interface NutrientsViewProps {
  focusNutrient?: TrackableNutrientKey | null;
}

const DEFAULT_OPEN: string[] = ['Carbs & Lipids', 'Minerals & Electrolytes'];
const NUTRIENT_SECTIONS = NUTRIENT_SECTION_ORDER.map((title) => ({
  title,
  items: TRACKABLE_NUTRIENTS.filter((n) => n.section === title),
}));

export function NutrientsView({ focusNutrient }: NutrientsViewProps) {
  const { foodLogs, selectedDate, profile, updateProfile } = useStorePick('foodLogs', 'selectedDate', 'profile', 'updateProfile');
  const targets = useDayTargets();
  const hideZero = profile.hideZeroNutrients !== false;
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);
  const [selectedNutrient, setSelectedNutrient] = useState<SelectedNutrientInfo | null>(null);
  // Kept with the profile, so the groups are as the user left them after a restart
  const openSections = profile.openNutrientSections ?? DEFAULT_OPEN;
  const setSectionOpen = (title: string, open: boolean) =>
    void updateProfile({
      openNutrientSections: open ? [...openSections, title] : openSections.filter((t) => t !== title),
    });

  useEffect(() => {
    if (!focusNutrient) return;
    const match = NUTRIENT_SECTIONS.find((s) => s.items.some((it) => it.key === focusNutrient));
    if (match) {
      if (!openSections.includes(match.title)) setSectionOpen(match.title, true);
    }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusNutrient]);

  const dayLogs = foodLogs.filter((l) => l.date === selectedDate);
  const totals = sumLogEntries(dayLogs);
  const accents = APP_CONFIG.theme.accents;

  // Every group stays on the page, also on a day without food
  const sections = NUTRIENT_SECTIONS.map((sec) => ({
    ...sec,
    rows: sec.items
      .map((it) => ({ ...it, val: totals[it.key] ?? 0, target: nutrientTarget(targets, it.key) }))
      .filter((it) => !hideZero || it.val > 0 || it.key === focusNutrient),
  }));

  return (
    <div className="space-y-4">
      {/* Calories and macros: each tile opens its breakdown */}
      <MacroTiles
        calories={totals.calories}
        calorieTarget={targets.calories}
        tiles={macroTiles(totals, targets)}
        onSelect={setSelectedNutrient}
      />

      {/* Modular Collapsible Nutrient Sections */}
      <div className="space-y-2.5">
        {sections.map(({ rows, ...sec }) => {
          const isOpen = openSections.includes(sec.title);
          const nonZeroCount = sec.items.filter((it) => (totals[it.key] ?? 0) > 0).length;

          return (
            <div key={sec.title} className="surface-card overflow-hidden rounded-2xl">
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  setSectionOpen(sec.title, !isOpen);
                }}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between px-4 py-3 text-left transition active:bg-white/[0.02]"
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-zinc-200">{sec.title}</span>
                  <span
                    className={`tabular rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[0.7rem] ${
                      nonZeroCount > 0 ? 'text-zinc-400' : 'text-zinc-600'
                    }`}
                  >
                    {nonZeroCount}
                  </span>
                </div>
                <ChevronDown
                  className={`h-4 w-4 text-zinc-500 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {isOpen && rows.length === 0 && (
                <p className="border-t border-white/[0.06] px-4 py-2.5 text-xs text-zinc-500">0 logged</p>
              )}
              {isOpen && rows.length > 0 && (
                <div className="divide-y divide-white/[0.05] border-t border-white/[0.06]">
                  {rows.map((r) => (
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
                          target: r.target,
                        });
                      }}
                      className={`flex w-full items-center justify-between px-4 py-2.5 text-left transition-colors active:bg-white/[0.04] hover:bg-white/[0.03] ${
                        highlightedKey === r.key ? 'bg-accent/20' : ''
                      }`}
                    >
                      <span className="text-xs text-zinc-300">{r.label}</span>
                      <span className="flex items-center gap-1.5">
                        <span className="tabular text-xs font-semibold text-white">
                          {r.val}
                          <span className="ml-0.5 font-normal text-zinc-500">{r.unit}</span>
                          {r.target && (
                            <span className="ml-1.5 font-normal text-zinc-600">
                              / {r.target}
                            </span>
                          )}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 text-zinc-600" />
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <NutrientBreakdownSheet
        nutrient={selectedNutrient}
        dayLogs={dayLogs}
        onClose={() => setSelectedNutrient(null)}
      />
    </div>
  );
}
