import { useEffect, useMemo, useState } from 'react';
import { Pin } from 'lucide-react';
import { NutrientBreakdownSheet } from '@/components/dashboard/NutrientBreakdownSheet';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Collapsible } from '@/components/ui/Collapsible';
import { Segmented } from '@/components/ui/Segmented';
import {
  NUTRIENT_SECTION_ORDER,
  TRACKABLE_NUTRIENTS,
  nutrientTarget,
  type TrackableNutrientKey,
} from '@/core/nutrientsCatalog';
import { preciseAmount, sumLogEntries } from '@/core/nutrition';
import { useLongPress } from '@/hooks/useLongPress';
import { usePinnedNutrients } from '@/hooks/usePinnedNutrients';
import { useDayTargets, useStorePick } from '@/store/useAppStore';

interface NutrientsSheetProps {
  open: boolean;
  /** Scrolls to this nutrient and marks it for a moment */
  focus?: TrackableNutrientKey | null;
  onClose: () => void;
}

const DEFAULT_OPEN: string[] = ['Carbs & Lipids', 'Minerals & Electrolytes'];

/** Every nutrient of the day. A tap shows its foods and target; a hold pins it to the Log. */
export function NutrientsSheet({ open, focus, onClose }: NutrientsSheetProps) {
  const { foodLogs, selectedDate, profile, updateProfile } = useStorePick(
    'foodLogs',
    'selectedDate',
    'profile',
    'updateProfile'
  );
  const targets = useDayTargets();
  const { pinned, togglePin } = usePinnedNutrients();
  const [selected, setSelected] = useState<TrackableNutrientKey | null>(null);
  const [marked, setMarked] = useState<TrackableNutrientKey | null>(null);

  const dayLogs = useMemo(() => foodLogs.filter((l) => l.date === selectedDate), [foodLogs, selectedDate]);
  const totals = useMemo(() => sumLogEntries(dayLogs), [dayLogs]);
  const hideZero = profile.hideZeroNutrients !== false;

  // Kept with the profile, so the groups are as the user left them after a restart
  const openSections = profile.openNutrientSections ?? DEFAULT_OPEN;
  const setSectionOpen = (title: string, isOpen: boolean) =>
    void updateProfile({
      openNutrientSections: isOpen ? [...openSections, title] : openSections.filter((t) => t !== title),
    });

  useEffect(() => {
    if (!open || !focus) return;
    const section = TRACKABLE_NUTRIENTS.find((n) => n.key === focus)?.section;
    if (section && !openSections.includes(section)) setSectionOpen(section, true);
    setMarked(focus);
    const scroll = window.setTimeout(
      () => document.querySelector(`[data-nutrient="${focus}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      260
    );
    const unmark = window.setTimeout(() => setMarked(null), 1800);
    return () => {
      window.clearTimeout(scroll);
      window.clearTimeout(unmark);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, focus]);

  const press = useLongPress<TrackableNutrientKey>(setSelected, togglePin);

  return (
    <>
      <BottomSheet open={open} onClose={onClose} size="tall" expandable keepMounted>
        <div className="space-y-2.5 pb-2">
          <Segmented
            label="Nutrients to show"
            options={[
              { id: 'logged', label: 'Logged' },
              { id: 'all', label: 'All' },
            ]}
            value={hideZero ? 'logged' : 'all'}
            onChange={(id) => void updateProfile({ hideZeroNutrients: id === 'logged' })}
          />

          {/* Gone once the user knows it */}
          {profile.pinnedLogNutrients === undefined && (
            <p className="text-center text-[0.72rem] text-zinc-500">Hold a nutrient to pin it to the Log</p>
          )}

          {/* Every group stays, also on a day without food */}
          {NUTRIENT_SECTION_ORDER.map((title) => {
            const items = TRACKABLE_NUTRIENTS.filter((n) => n.section === title);
            const logged = (key: TrackableNutrientKey) => (totals[key] ?? 0) > 0;
            const rows = items.filter((n) => !hideZero || logged(n.key) || pinned.includes(n.key) || n.key === focus);
            const isOpen = openSections.includes(title);

            return (
              <Collapsible
                key={title}
                title={title}
                count={items.filter((n) => logged(n.key)).length}
                open={isOpen}
                onToggle={() => setSectionOpen(title, !isOpen)}
              >
                {rows.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-zinc-500">0 logged</p>
                ) : (
                  <div className="divide-y divide-white/[0.05]">
                    {rows.map(({ key, label, unit }) => {
                      const target = nutrientTarget(targets, key);
                      return (
                        <button
                          key={key}
                          type="button"
                          data-nutrient={key}
                          {...press(key)}
                          className={`flex h-11 w-full items-center justify-between gap-3 px-4 text-left select-none active:bg-white/[0.04] ${
                            marked === key ? 'bg-accent/20' : ''
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-1.5 text-xs text-zinc-300">
                            <span className="truncate">{label}</span>
                            {pinned.includes(key) && (
                              <Pin aria-label="Pinned" className="h-3 w-3 shrink-0 fill-current text-accent-soft" />
                            )}
                          </span>
                          <span className="tabular shrink-0 text-xs font-semibold text-white">
                            {preciseAmount(totals[key] ?? 0)}
                            {target && <span className="font-normal text-zinc-500"> / {target.toLocaleString()}</span>}
                            <span className="ml-0.5 font-normal text-zinc-500">{unit}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </Collapsible>
            );
          })}
        </div>
      </BottomSheet>
      <NutrientBreakdownSheet nutrient={selected} dayLogs={dayLogs} onClose={() => setSelected(null)} />
    </>
  );
}
