import type { ReactNode } from 'react';
import { Reveal } from '@/components/ui/Reveal';
import { Segmented } from '@/components/ui/Segmented';
import type { FoodOrder } from '@/types/biometric';
import { PANE_GAP, usePaneSwipe } from '@/hooks/usePaneSwipe';

export const FOOD_ORDERS: { id: FoodOrder; label: string }[] = [
  { id: 'frequent', label: 'Frequent' },
  { id: 'recent', label: 'Recent' },
];

interface FoodTabsProps {
  /** Names the first list */
  order: FoodOrder;
  frequent: ReactNode;
  mine: ReactNode;
  mineCount: number;
  /** Press and hold on the tabs */
  onHold: () => void;
  /** Content between the tabs and the list, such as open preferences */
  panel?: ReactNode;
  /** Changing it returns to the first tab */
  resetKey?: number;
}

/**
 * Frequent (or Recent) / My Foods, side by side and swiped like the pages. Both lists stay mounted and the
 * active tab lives here, so a switch never re-renders a food row.
 */
export function FoodTabs({ order, frequent, mine, mineCount, onHold, panel, resetKey }: FoodTabsProps) {
  const { rootRef, trackRef, pane, target, slideTo } = usePaneSwipe(resetKey);
  const tabs = [
    { id: 0 as const, label: FOOD_ORDERS.find((o) => o.id === order)!.label, count: 0, body: frequent, place: { left: -PANE_GAP, transform: 'translateX(-100%)' } },
    { id: 1 as const, label: 'My Foods', count: mineCount, body: mine, place: { left: `calc(100% + ${PANE_GAP}px)` } },
  ];

  return (
    // The browser scrolls up and down here; sideways belongs to the panes
    <div ref={rootRef} className="relative space-y-3" style={{ touchAction: 'pan-y' }}>
      {/* Held: the preferences of the lists */}
      <Segmented label="Food list" options={tabs} value={target} onChange={slideTo} onHold={onHold} />

      <Reveal open={Boolean(panel)}>{panel}</Reveal>

      {/* Cut at the edges of the sheet. The hidden list keeps its layout (no display: none), so it shows at once.
          Flow root: a margin inside a list must not move the list when it comes into place. */}
      <div className="-mx-3.5 px-3.5 will-change-transform" style={{ overflowX: 'clip' }}>
        <div ref={trackRef} className="relative">
          {tabs.map(({ id, body, place }) => (
            <div
              key={id}
              aria-hidden={pane !== id}
              style={pane === id ? undefined : place}
              className={
                pane === id
                  ? 'flow-root min-h-[60dvh] space-y-4'
                  : 'pointer-events-none invisible absolute top-0 h-0 w-full space-y-4 overflow-hidden data-shown:visible data-shown:h-auto data-shown:overflow-visible'
              }
            >
              {body}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
