import { useRef, type ReactNode } from 'react';
import { Segmented } from '@/components/ui/Segmented';
import { useLongPress } from '@/hooks/useLongPress';
import { PANE_GAP, usePaneSwipe } from '@/hooks/usePaneSwipe';

interface FoodTabsProps {
  frequent: ReactNode;
  mine: ReactNode;
  mineCount: number;
  /** Press and hold on the tabs */
  onHold: () => void;
  /** Content between the tabs and the list, such as open preferences */
  panel?: ReactNode;
  /** Changing it returns to the Frequent tab */
  resetKey?: number;
}

/**
 * Frequent / My Foods, side by side and swiped like the pages. Both lists stay mounted and the
 * active tab lives here, so a switch never re-renders a food row.
 */
export function FoodTabs({ frequent, mine, mineCount, onHold, panel, resetKey }: FoodTabsProps) {
  const { rootRef, trackRef, pane, target, slideTo } = usePaneSwipe(resetKey);
  const held = useRef(false);
  const press = useLongPress<null>(
    () => undefined,
    () => {
      held.current = true;
      onHold();
    }
  );
  const { onPointerDown, onClick: endPress, ...hold } = press(null);

  const tabs = [
    { id: 0 as const, label: 'Frequent', count: 0, body: frequent, place: { left: -PANE_GAP, transform: 'translateX(-100%)' } },
    { id: 1 as const, label: 'My Foods', count: mineCount, body: mine, place: { left: `calc(100% + ${PANE_GAP}px)` } },
  ];

  return (
    // The browser scrolls up and down here; sideways belongs to the panes
    <div ref={rootRef} className="space-y-3" style={{ touchAction: 'pan-y' }}>
      {/* Held: the preferences of the lists. The tab under the finger stays as it is. */}
      <div
        {...hold}
        onPointerDown={(e) => {
          held.current = false;
          onPointerDown(e);
        }}
        onClickCapture={(e) => {
          endPress();
          if (held.current) e.stopPropagation();
          held.current = false;
        }}
      >
        <Segmented label="Food list" options={tabs} value={target} onChange={slideTo} />
      </div>

      {panel}

      {/* Cut at the edges of the sheet. The hidden list keeps its layout (no display: none), so it shows at once. */}
      <div className="-mx-4 px-4" style={{ overflowX: 'clip' }}>
        <div ref={trackRef} className="relative">
          {tabs.map(({ id, body, place }) => (
            <div
              key={id}
              aria-hidden={pane !== id}
              style={pane === id ? undefined : place}
              className={
                pane === id
                  ? 'min-h-[60dvh] space-y-4'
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
