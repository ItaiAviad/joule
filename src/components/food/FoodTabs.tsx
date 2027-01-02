import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { Segmented } from '@/components/ui/Segmented';
import { haptics } from '@/core/haptics';
import { useLongPress } from '@/hooks/useLongPress';

type Pane = 'frequent' | 'mine';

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
 * Swipeable Frequent / My Foods tabs. Both lists stay mounted and the active tab
 * lives here, so switching only toggles visibility and never re-renders a food row.
 */
export function FoodTabs({ frequent, mine, mineCount, onHold, panel, resetKey }: FoodTabsProps) {
  const [pane, setPane] = useState<Pane>('frequent');
  const swipeStart = useRef<{ x: number; y: number } | null>(null);

  const held = useRef(false);
  const press = useLongPress<null>(
    () => undefined,
    () => {
      held.current = true;
      onHold();
    }
  );
  const { onPointerDown, onClick: endPress, ...hold } = press(null);

  useEffect(() => setPane('frequent'), [resetKey]);

  const switchPane = (next: Pane) => {
    if (next === pane) return;
    haptics.tap();
    setPane(next);
  };

  const onTouchEnd = (e: TouchEvent) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    const t = e.changedTouches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    switchPane(dx < 0 ? 'mine' : 'frequent');
  };

  const tabs = [
    { id: 'frequent' as const, label: 'Frequent', count: 0, body: frequent, enter: 'animate-pane-in-right' },
    { id: 'mine' as const, label: 'My Foods', count: mineCount, body: mine, enter: 'animate-pane-in-left' },
  ];

  return (
    <div
      className="space-y-3"
      onTouchStart={(e) => {
        const t = e.touches[0];
        // Food rows own horizontal swipes (quick-log / edit); everything else switches tabs
        const onRow = (e.target as HTMLElement).closest('[data-no-tab-swipe="true"]');
        swipeStart.current = t && !onRow ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchEnd={onTouchEnd}
    >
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
        <Segmented label="Food list" options={tabs} value={pane} onChange={setPane} />
      </div>

      {panel}

      {/* The hidden list keeps its layout (no display: none), so showing it again is instant */}
      <div className="relative">
        {tabs.map(({ id, body, enter }) => (
          <div
            key={id}
            aria-hidden={pane !== id}
            className={
              pane === id
                ? `min-h-[40dvh] space-y-4 ${enter}`
                : 'pointer-events-none invisible absolute inset-x-0 top-0 h-0 space-y-4 overflow-hidden'
            }
          >
            {body}
          </div>
        ))}
      </div>
    </div>
  );
}
