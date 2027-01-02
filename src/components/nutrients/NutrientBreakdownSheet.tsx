import { useMemo, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { nutrientTint } from '@/components/ui/MacroTiles';
import { renderMiddotText } from '@/components/ui/MiddotText';
import { Reveal } from '@/components/ui/Reveal';
import { ProgressTrack } from '@/components/ui/ProgressTrack';
import { StatTile } from '@/components/ui/StatTile';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { useOnSheetClosed } from '@/hooks/useOnSheetClosed';
import { useDayTargets, useStorePick } from '@/store/useAppStore';
import type { BreakdownPrefs } from '@/types/biometric';
import { totalAmount } from '@/core/nutrition';
import { formatHour } from '@/core/dates';
import { macroCalories } from '@/core/targets';
import { haptics } from '@/core/haptics';
import { LoggedFoodSheet } from './LoggedFoodSheet';
import { groupFoods, type FoodGroup } from './foodGroups';
import { nutrientInfo } from './nutrientInfo';
import { TargetField } from './TargetField';
import type { FoodLogEntry, NutrientProfile } from '@/types/nutrition';

interface NutrientBreakdownSheetProps {
  nutrient: keyof NutrientProfile | null;
  dayLogs: FoodLogEntry[];
  onClose: () => void;
}

const PREFS: { key: keyof BreakdownPrefs; label: string }[] = [
  { key: 'combine', label: 'Combine repeated foods' },
  { key: 'share', label: 'Share of the total' },
  { key: 'bars', label: 'Share bars' },
  { key: 'portion', label: 'Serving' },
  { key: 'time', label: 'Time' },
  { key: 'rank', label: 'Ranking numbers' },
];

/** A nutrient of the day: its total and target, then the foods it comes from, highest first. */
export function NutrientBreakdownSheet({ nutrient, dayLogs, onClose }: NutrientBreakdownSheetProps) {
  // Keeps its content while it slides away
  const lastKey = useRef<keyof NutrientProfile | null>(null);
  if (nutrient) lastKey.current = nutrient;
  const key = nutrient ?? lastKey.current;

  const { profile, updateProfile, updateTargets, selectedDate } = useStorePick(
    'profile',
    'updateProfile',
    'updateTargets',
    'selectedDate'
  );
  const targets = useDayTargets();
  const [showZeros, setShowZeros] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const [openFood, setOpenFood] = useState<FoodGroup | null>(null);

  useOnSheetClosed(Boolean(nutrient), () => {
    setShowPrefs(false);
    setShowZeros(false);
  });

  const prefs: BreakdownPrefs = { combine: true, ...profile.breakdownPrefs };
  const { total, rows, zeros } = useMemo(() => {
    const groups = groupFoods(dayLogs, prefs.combine).map((group) => ({
      group,
      value: key ? Number(group.nutrients[key] ?? 0) : 0,
    }));
    return {
      total: groups.reduce((sum, r) => sum + r.value, 0),
      rows: groups.filter((r) => showZeros || r.value > 0).sort((a, b) => b.value - a.value),
      zeros: groups.filter((r) => r.value <= 0).length,
    };
  }, [key, dayLogs, showZeros, prefs.combine]);

  const info = key && nutrientInfo(key);

  return (
    <>
      <BottomSheet open={Boolean(nutrient)} onClose={onClose} size="tall" expandable>
        {key && info && (
          <div className="space-y-4 pb-2">
            <div className={`${nutrientTint(key)} grid grid-cols-2 divide-x divide-white/[0.07] rounded-2xl`}>
              <StatTile label={info.label} value={totalAmount(total)} unit={info.unit} />
              <TargetField key={`${key}-${selectedDate}`} nutrient={key} total={total} />
            </div>

            {key === 'calories' && targets.calories !== macroCalories(targets) && (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  void updateTargets({ ...targets, calories: macroCalories(targets) }, selectedDate);
                }}
                className="glass-btn tabular h-10 w-full rounded-xl text-xs font-medium text-zinc-200 active:scale-[0.98]"
              >
                Use {macroCalories(targets).toLocaleString()} kcal from macros
              </button>
            )}

            {/* One card in two parts: the rows glide down and uncover the preferences */}
            <div className="relative">
              {/* The table header opens the table preferences */}
              <button
                type="button"
                aria-label="Table preferences"
                aria-expanded={showPrefs}
                onClick={() => {
                  haptics.tap();
                  setShowPrefs((v) => !v);
                }}
                // The color of the nutrient, as a thin light from above
                style={{ backgroundImage: `linear-gradient(180deg, ${info.color}30, ${info.color}12)` }}
                className="glass-card-head flex w-full items-center rounded-t-2xl px-3.5 py-2.5 text-left text-[0.68rem] font-semibold text-zinc-300 uppercase"
              >
                <span className="flex flex-1 items-center gap-1.5">
                  Food
                  <SlidersHorizontal className={`h-3 w-3 ${showPrefs ? 'text-accent-pale' : 'text-zinc-400'}`} />
                </span>
                <span>Amount</span>
                {prefs.share && <span className="w-12 text-right">Share</span>}
              </button>

              <Reveal open={showPrefs}>
                <div className="glass-card-inset divide-y divide-white/[0.06] border-t border-white/[0.07]">
                  {PREFS.map((p) => (
                    <ToggleRow
                      key={p.key}
                      label={p.label}
                      checked={Boolean(prefs[p.key])}
                      onChange={(on) => void updateProfile({ breakdownPrefs: { ...prefs, [p.key]: on } })}
                    />
                  ))}
                </div>
              </Reveal>

              <div className="glass-card-body will-change-transform divide-y divide-white/[0.06] overflow-hidden rounded-b-2xl border-t border-white/[0.07]">
                {rows.length === 0 && (
                  <p className="px-4 py-8 text-center text-xs text-zinc-400">No {info.label.toLowerCase()} logged</p>
                )}
                {rows.map(({ group, value }, i) => {
                  const details = [prefs.time && group.hours.map(formatHour).join(', '), prefs.portion && group.portion];
                  const detail = details.filter(Boolean).join(' · ');
                  return (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        setOpenFood(group);
                      }}
                      className="block w-full px-3.5 py-2.5 text-left active:bg-white/[0.04]"
                    >
                      <span className="flex items-center gap-2.5">
                        {prefs.rank && (
                          <span className="tabular w-4 shrink-0 text-center text-[0.7rem] font-semibold text-zinc-500">
                            {i + 1}
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          {/* One line: a press shows the full name */}
                          <span className="flex items-center gap-1.5">
                            <bdi className="truncate text-[0.82rem] font-medium text-white">{group.name}</bdi>
                            {group.entries.length > 1 && (
                              <span className="glass-pill-violet tabular shrink-0 rounded-md px-1.5 py-0.5 text-[0.68rem] leading-none font-semibold">
                                {group.entries.length}×
                              </span>
                            )}
                          </span>
                          {detail && (
                            <span className="tabular mt-0.5 block text-[0.7rem] text-zinc-400">
                              {renderMiddotText(detail, 'text-zinc-500')}
                            </span>
                          )}
                        </span>
                        <span className="tabular shrink-0 text-[0.82rem] font-semibold text-white">
                          {totalAmount(value)}
                          <span className="ml-0.5 text-[0.68rem] font-normal text-zinc-400">{info.unit}</span>
                        </span>
                        {prefs.share && (
                          <span
                            className="tabular -ml-2.5 w-12 shrink-0 text-right text-xs font-semibold"
                            style={{ color: value > 0 ? info.color : '#71717a' }}
                          >
                            {total > 0 ? Math.round((value / total) * 100) : 0}%
                          </span>
                        )}
                      </span>
                      {prefs.bars && (
                        <span className="mt-2 block">
                          <ProgressTrack value={value} target={total} color={info.color} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {zeros > 0 && (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  setShowZeros((v) => !v);
                }}
                className={`mx-auto block h-9 rounded-xl px-3 text-xs font-medium active:scale-95 ${
                  showZeros ? 'glass-pill-violet' : 'glass-btn text-zinc-300'
                }`}
              >
                {showZeros ? 'Hide zeros' : `Show ${zeros} with 0 ${info.unit}`}
              </button>
            )}
          </div>
        )}
      </BottomSheet>
      <LoggedFoodSheet food={openFood} onClose={() => setOpenFood(null)} />
    </>
  );
}
