import { useMemo, useState } from 'react';
import { Pin } from 'lucide-react';
import { NutrientBreakdownSheet } from '@/components/nutrients/NutrientBreakdownSheet';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { NutrientSections } from '@/components/nutrients/NutrientSections';
import { ShowAllButton } from '@/components/ui/ShowAllButton';
import {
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
  onClose: () => void;
}

/** What the food of the day reports, and the pinned nutrients; or all of them, to set a target. A tap shows its foods and target; a hold pins it to the Log. */
export function NutrientsSheet({ open, onClose }: NutrientsSheetProps) {
  const { foodLogs, selectedDate, profile, updateProfile } = useStorePick(
    'foodLogs',
    'selectedDate',
    'profile',
    'updateProfile'
  );
  const targets = useDayTargets();
  const { pinned, togglePin } = usePinnedNutrients();
  const [selected, setSelected] = useState<TrackableNutrientKey | null>(null);

  const dayLogs = useMemo(() => foodLogs.filter((l) => l.date === selectedDate), [foodLogs, selectedDate]);
  const totals = useMemo(() => sumLogEntries(dayLogs), [dayLogs]);

  const reported = TRACKABLE_NUTRIENTS.filter((n) => (totals[n.key] ?? 0) > 0);
  // A day without food reports nothing, but its targets can still be set
  const showAll = profile.allNutrients === true || reported.length === 0;
  const rows = showAll
    ? TRACKABLE_NUTRIENTS
    : TRACKABLE_NUTRIENTS.filter((n) => reported.includes(n) || pinned.includes(n.key));

  const press = useLongPress<TrackableNutrientKey>(setSelected, togglePin);

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        size="tall"
        expandable
        keepMounted
        headerRight={
          reported.length > 0 && (
            <ShowAllButton showAll={showAll} onChange={(next) => void updateProfile({ allNutrients: next })} />
          )
        }
      >
        <div className="space-y-2.5 pb-2">
          {/* Gone once the user knows it */}
          {profile.pinnedLogNutrients === undefined && (
            <p className="text-center text-[0.72rem] text-zinc-500">Hold a nutrient to pin it to the Log</p>
          )}

          <NutrientSections
            nutrients={rows}
            renderRow={({ key, label, unit }) => {
              const target = nutrientTarget(targets, key);
              return (
                <button
                  key={key}
                  type="button"
                  {...press(key)}
                  className="flex h-11 w-full items-center justify-between gap-3 px-4 text-left select-none active:bg-white/[0.04]"
                >
                  <span className="flex min-w-0 items-center gap-1.5 text-xs text-zinc-300">
                    <span className="truncate">{label}</span>
                    {pinned.includes(key) && (
                      <Pin aria-label="Pinned" className="animate-popover-in h-3 w-3 shrink-0 fill-current text-accent-soft" />
                    )}
                  </span>
                  <span className="tabular shrink-0 text-xs font-semibold text-white">
                    {preciseAmount(totals[key] ?? 0)}
                    {target && <span className="font-normal text-zinc-500"> / {target.toLocaleString()}</span>}
                    <span className="ml-0.5 font-normal text-zinc-500">{unit}</span>
                  </span>
                </button>
              );
            }}
          />
        </div>
      </BottomSheet>
      <NutrientBreakdownSheet nutrient={selected} dayLogs={dayLogs} onClose={() => setSelected(null)} />
    </>
  );
}
