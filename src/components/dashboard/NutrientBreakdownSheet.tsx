import { useMemo, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { nutrientTint } from '@/components/ui/MacroTiles';
import { IconButton } from '@/components/ui/IconButton';
import { Segmented } from '@/components/ui/Segmented';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { useStorePick } from '@/store/useAppStore';
import type { BreakdownTablePrefs } from '@/types/biometric';
import { formatHour } from '@/core/dates';
import { haptics } from '@/core/haptics';
import type { FoodLogEntry, NutrientProfile } from '@/types/nutrition';

export interface SelectedNutrientInfo {
  key: keyof NutrientProfile;
  label: string;
  unit: string;
  color: string;
  target?: number;
}

interface NutrientBreakdownSheetProps {
  nutrient: SelectedNutrientInfo | null;
  dayLogs: FoodLogEntry[];
  onClose: () => void;
}

type SortMode = 'highest' | 'lowest' | 'time';

const SORT_OPTIONS = [
  { id: 'highest', label: 'Highest' },
  { id: 'lowest', label: 'Lowest' },
  { id: 'time', label: 'Time' },
] as const;

function formatAmount(val: number): string {
  if (val === 0) return '0';
  if (val >= 100) return Math.round(val).toLocaleString();
  return Number(val.toFixed(1)).toString();
}

export function NutrientBreakdownSheet({
  nutrient,
  dayLogs,
  onClose,
}: NutrientBreakdownSheetProps) {
  const lastNutrientRef = useRef<SelectedNutrientInfo | null>(null);
  if (nutrient) lastNutrientRef.current = nutrient;
  const activeNutrient = nutrient ?? lastNutrientRef.current;

  const { profile, updateProfile } = useStorePick('profile', 'updateProfile');
  const [sortMode, setSortMode] = useState<SortMode>('highest');
  const [showZeroItems, setShowZeroItems] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);

  // Table display preferences (persisted with the profile)
  const prefs = profile.breakdownTablePrefs ?? {};
  const showRank = prefs.showRank === true;
  const showBars = prefs.showBars !== false;
  const showDetails = prefs.showDetails !== false;
  const groupRepeats = prefs.groupRepeats !== false;
  const setPref = (patch: BreakdownTablePrefs) =>
    void updateProfile({ breakdownTablePrefs: { ...prefs, ...patch } });

  const { total, rows, zeroCount } = useMemo(() => {
    if (!activeNutrient) return { total: 0, rows: [], zeroCount: 0 };

    const raw = dayLogs.map((entry) => ({
      id: entry.id,
      entry,
      value: Number(entry.nutrients[activeNutrient.key] ?? 0),
      grams: entry.grams,
      count: 1,
    }));

    const sum = raw.reduce((acc, item) => acc + item.value, 0);

    // Group identical foods in ranking modes (Highest / Lowest); keep chronological entries in Time mode
    let items = raw;
    if (sortMode !== 'time' && groupRepeats) {
      const grouped = new Map<string, (typeof raw)[number]>();
      for (const item of raw) {
        const key = `${item.entry.foodId}::${item.entry.foodName}`;
        const existing = grouped.get(key);
        if (existing) {
          existing.value += item.value;
          existing.grams += item.grams;
          existing.count += 1;
        } else {
          grouped.set(key, { ...item, id: key });
        }
      }
      items = Array.from(grouped.values());
    }

    const zeros = items.filter((m) => m.value <= 0).length;
    const filtered = showZeroItems ? items : items.filter((m) => m.value > 0);

    const sorted = [...filtered].sort((a, b) => {
      if (sortMode === 'highest') return b.value - a.value;
      if (sortMode === 'lowest') return a.value - b.value;
      return a.entry.hour - b.entry.hour || a.entry.minute - b.entry.minute;
    });

    return { total: sum, rows: sorted, zeroCount: zeros };
  }, [activeNutrient, dayLogs, sortMode, showZeroItems, groupRepeats]);

  const maxVal = useMemo(
    () => rows.reduce((m, r) => Math.max(m, r.value), 0),
    [rows]
  );

  return (
    <BottomSheet
      open={Boolean(nutrient)}
      onClose={onClose}
      size="tall"
      expandable
    >
      {activeNutrient && (
        <div className="space-y-4 pb-2">
          {/* Summary Banner */}
          <div
            className={`${nutrientTint(activeNutrient.key)} grid rounded-2xl ${
              activeNutrient.target && activeNutrient.target > 0
                ? 'grid-cols-2 divide-x divide-white/[0.07]'
                : 'grid-cols-1'
            }`}
          >
            <div className="px-4 py-3">
              <div className="text-[0.7rem] font-medium tracking-wider text-zinc-400 uppercase">
                {activeNutrient.label}
              </div>
              <div className="tabular mt-1 text-xl leading-tight font-semibold text-white">
                {formatAmount(total)}
                <span className="ml-1 text-xs font-normal text-zinc-400">
                  {activeNutrient.unit}
                </span>
              </div>
            </div>

            {activeNutrient.target && activeNutrient.target > 0 && (
              <div className="px-4 py-3">
                <div className="flex items-center justify-between text-[0.7rem] font-medium tracking-wider text-zinc-400 uppercase">
                  <span>Target</span>
                  <span className="tabular font-semibold" style={{ color: activeNutrient.color }}>
                    {Math.round((total / activeNutrient.target) * 100)}%
                  </span>
                </div>
                <div className="tabular mt-1 text-xl leading-tight font-semibold text-zinc-200">
                  {activeNutrient.target.toLocaleString()}
                  <span className="ml-1 text-xs font-normal text-zinc-400">
                    {activeNutrient.unit}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-2">
            <Segmented
              label="Sort foods"
              options={SORT_OPTIONS}
              value={sortMode}
              onChange={setSortMode}
              className="min-w-0 flex-1"
            />
            <IconButton
              icon={<SlidersHorizontal className="h-4 w-4" />}
              label="Table preferences"
              size="lg"
              active={showPrefs}
              onClick={() => {
                haptics.tap();
                setShowPrefs((v) => !v);
              }}
            />
          </div>

          {/* Table display preferences */}
          {showPrefs && (
            <div className="surface-card divide-y divide-white/[0.07] rounded-2xl">
              <ToggleRow
                label="Ranking numbers"
                hint="Show the rank of each food"
                checked={showRank}
                onChange={(v) => setPref({ showRank: v })}
              />
              <ToggleRow
                label="Contribution bars"
                hint="Compare each food with the top food"
                checked={showBars}
                onChange={(v) => setPref({ showBars: v })}
              />
              <ToggleRow
                label="Time & portion"
                hint="Show the hour and serving"
                checked={showDetails}
                onChange={(v) => setPref({ showDetails: v })}
              />
              <ToggleRow
                label="Combine repeated foods"
                hint="Show one row for each food"
                checked={groupRepeats}
                onChange={(v) => setPref({ groupRepeats: v })}
              />
            </div>
          )}

          {/* Contributor Table */}
          {rows.length === 0 ? (
            <div className="glass-tile rounded-2xl px-4 py-8 text-center text-xs text-zinc-400">
              No {activeNutrient.label.toLowerCase()} logged
            </div>
          ) : (
            <div className="glass-tile overflow-hidden rounded-2xl">
              {/* Table header */}
              <div className="grid grid-cols-[1fr_84px_68px] border-b border-white/[0.07] bg-white/[0.03] text-[0.68rem] font-semibold tracking-wider text-zinc-400 uppercase">
                <span className="px-3.5 py-2.5">Food</span>
                <span className="px-2 py-2.5 text-right">Amount</span>
                <span className="py-2.5 pr-4 pl-1.5 text-right">Share</span>
              </div>

              <div className="divide-y divide-white/[0.06]">
                {rows.map(({ id, entry, value, grams, count }, idx) => {
                  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
                  const barPct = maxVal > 0 ? Math.round((value / maxVal) * 100) : 0;
                  const showGrams =
                    entry.grams > 0 && !entry.servingLabel.includes(`${entry.grams}g`);

                  return (
                    <div key={id} className={`space-y-2 ${showBars || showDetails ? 'py-3' : 'py-2.5'}`}>
                      <div className="grid grid-cols-[1fr_84px_68px] items-center">
                        <div className="flex min-w-0 items-start gap-2.5 px-3.5">
                          {showRank && (
                            <span className="tabular mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-[0.68rem] font-semibold text-zinc-400">
                              {idx + 1}
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                dir="auto"
                                className="truncate text-xs font-medium text-white"
                              >
                                {entry.foodName}
                              </span>
                              {count > 1 && (
                                <span className="tabular glass-pill-violet shrink-0 rounded-md px-1.5 py-0.5 text-[0.66rem] leading-none font-semibold">
                                  {count}×
                                </span>
                              )}
                            </div>
                            {showDetails && (
                            <div className="tabular mt-0.5 text-[0.7rem] text-zinc-400">
                              {count > 1 ? (
                                grams > 0 ? (
                                  <span>{Math.round(grams)}g</span>
                                ) : null
                              ) : (
                                <>
                                  {formatHour(entry.hour)}
                                  <span className="mx-1.5 text-zinc-500">·</span>
                                  {entry.servingLabel}
                                  {showGrams ? ` (${entry.grams}g)` : ''}
                                </>
                              )}
                            </div>
                            )}
                          </div>
                        </div>

                        <div className="tabular px-2 py-1 text-right text-xs font-semibold text-white">
                          {formatAmount(value)}
                          <span className="ml-0.5 text-[0.68rem] font-normal text-zinc-400">
                            {activeNutrient.unit}
                          </span>
                        </div>

                        <div
                          className="tabular py-1 pr-4 pl-1.5 text-right text-xs font-semibold"
                          style={{ color: value > 0 ? activeNutrient.color : '#71717a' }}
                        >
                          {pct}%
                        </div>
                      </div>

                      {/* Relative contribution bar */}
                      {showBars && (
                        <div className="px-3.5">
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${barPct}%`, backgroundColor: activeNutrient.color }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {zeroCount > 0 && (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                setShowZeroItems((v) => !v);
              }}
              className={`mx-auto block h-9 rounded-xl px-3 text-xs font-medium active:scale-95 ${
                showZeroItems
                  ? 'glass-pill-violet text-accent-light'
                  : 'glass-btn text-zinc-300 hover:text-white'
              }`}
            >
              {showZeroItems ? 'Hide zeros' : `Show ${zeroCount} with 0 ${activeNutrient.unit}`}
            </button>
          )}
        </div>
      )}
    </BottomSheet>
  );
}
