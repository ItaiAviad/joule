import { useMemo, useState } from 'react';
import { Pin } from 'lucide-react';
import { NutrientBreakdownSheet } from '@/components/nutrients/NutrientBreakdownSheet';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { NUTRIENT_ROW, NutrientLine, NutrientSections } from '@/components/nutrients/NutrientSections';
import { ShowAllButton } from '@/components/ui/ShowAllButton';
import {
  TRACKABLE_NUTRIENTS,
  nutrientTarget,
  type TrackableNutrientKey,
} from '@/core/nutrientsCatalog';
import { totalAmount, sumLogEntries } from '@/core/nutrition';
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
            renderRow={(nutrient) => {
              const { key } = nutrient;
              const target = nutrientTarget(targets, key);
              return (
                <button
                  key={key}
                  type="button"
                  {...press(key)}
                  className={`${NUTRIENT_ROW} select-none active:bg-white/[0.04]`}
                >
                  <NutrientLine
                    nutrient={nutrient}
                    badge={
                      pinned.includes(key) && (
                        <Pin aria-label="Pinned" className="animate-popover-in h-3 w-3 shrink-0 fill-current text-accent-soft" />
                      )
                    }
                  >
                    {totalAmount(totals[key] ?? 0)}
                    {target && (
                      <span className="font-normal whitespace-pre text-zinc-500"> / {target.toLocaleString()}</span>
                    )}
                  </NutrientLine>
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
