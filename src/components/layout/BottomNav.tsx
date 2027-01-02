import { useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Check,
  Clock,
  Menu,
  Plus,
  RotateCcw,
  X,
  type LucideIcon,
} from 'lucide-react';
import { FloatingSelect } from '@/components/ui/FloatingSelect';
import { Switch } from '@/components/ui/ToggleRow';
import { haptics } from '@/core/haptics';
import { endPress } from '@/components/ui/tapRescue';
import { useStorePick } from '@/store/useAppStore';
import { DEFAULT_PLUS_ACTIONS, type PlusButtonAction } from '@/types/biometric';
import { NAV_TABS, resolveNavTabs, type NavTabId } from '@/types/navigation';

export type AppTab = NavTabId;

const PLUS_OPTIONS: { value: PlusButtonAction; label: string }[] = [
  { value: 'log_food', label: 'Add food' },
  { value: 'barcode', label: 'Barcode' },
  { value: 'weigh_in', label: 'Weigh-in' },
  { value: 'quick_add', label: 'Quick add' },
  { value: 'none', label: 'Off' },
];

const PLUS_GESTURES = [
  { id: 'tap', label: 'Tap' },
  { id: 'swipeUp', label: 'Swipe up' },
  { id: 'longPress', label: 'Hold' },
] as const;

interface BottomNavProps {
  activeTab: AppTab;
  editing?: boolean;
  onSelectTab: (tab: AppTab) => void;
  onPlusAction: (action: PlusButtonAction) => void;
  onDoneEditing?: () => void;
}

const TAB_META: Record<NavTabId, { label: string; icon: LucideIcon; locked?: boolean }> = {
  log: { label: 'Log', icon: Clock },
  body: { label: 'Body', icon: Activity },
  recipes: { label: 'Recipes', icon: BookOpen },
  settings: { label: 'More', icon: Menu, locked: true },
};

export function BottomNav({
  activeTab,
  editing = false,
  onSelectTab,
  onPlusAction,
  onDoneEditing,
}: BottomNavProps) {
  const { profile, updateProfile } = useStorePick('profile', 'updateProfile');
  const [draggingId, setDraggingId] = useState<NavTabId | null>(null);
  const [selectedId, setSelectedId] = useState<NavTabId | null>(null);
  const [plusLift, setPlusLift] = useState(0);
  const dragStartX = useRef(0);
  const didDrag = useRef(false);
  const tabRefs = useRef<Partial<Record<NavTabId, HTMLElement | null>>>({});
  const plusGesture = useRef<{
    startY: number;
    timer: number | null;
    handled: boolean;
  } | null>(null);
  const suppressPlusClick = useRef(false);

  const plusActions = profile.plusActions ?? DEFAULT_PLUS_ACTIONS;

  const firePlus = (action: PlusButtonAction) => {
    if (action === 'none') return;
    // Tap, swipe and hold answer the same way
    haptics.pick();
    onPlusAction(action);
  };

  const onPlusDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    suppressPlusClick.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    const timer =
      plusActions.longPress !== 'none'
        ? window.setTimeout(() => {
            if (!plusGesture.current || plusGesture.current.handled) return;
            plusGesture.current.handled = true;
            suppressPlusClick.current = true;
            setPlusLift(0);
            endPress();
            firePlus(plusActions.longPress);
          }, 450)
        : null;
    plusGesture.current = { startY: e.clientY, timer, handled: false };
  };

  const onPlusMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const g = plusGesture.current;
    if (!g || g.handled) return;
    const dy = e.clientY - g.startY;
    if (dy < -6) {
      if (g.timer) {
        window.clearTimeout(g.timer);
        g.timer = null;
      }
      setPlusLift(Math.min(18, Math.abs(dy) * 0.45));
    }
    if (dy <= -28) {
      g.handled = true;
      suppressPlusClick.current = true;
      setPlusLift(0);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      endPress();
      firePlus(plusActions.swipeUp);
    }
  };

  const onPlusUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const g = plusGesture.current;
    plusGesture.current = null;
    setPlusLift(0);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (g?.timer) window.clearTimeout(g.timer);
  };

  const onPlusClick = () => {
    if (suppressPlusClick.current) {
      suppressPlusClick.current = false;
      return;
    }
    firePlus(plusActions.tap);
  };

  const onPlusCancel = () => {
    const g = plusGesture.current;
    plusGesture.current = null;
    setPlusLift(0);
    if (g?.timer) window.clearTimeout(g.timer);
  };

  const pinned = resolveNavTabs(profile.pinnedNavTabs);
  const hidden = NAV_TABS.filter((id) => !pinned.includes(id));
  const showLabels = profile.showNavLabels === true;

  // Split symmetrically around the center + FAB
  const splitIdx = Math.ceil(pinned.length / 2);
  const leftTabs = pinned.slice(0, splitIdx);
  const rightTabs = pinned.slice(splitIdx);

  const reorder = (fromId: NavTabId, toId: NavTabId) => {
    if (fromId === toId) return;
    const fromIdx = pinned.indexOf(fromId);
    const toIdx = pinned.indexOf(toId);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...pinned];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved!);
    haptics.tap();
    void updateProfile({ pinnedNavTabs: next });
  };

  const hideTab = (id: NavTabId) => {
    if (TAB_META[id].locked) return;
    haptics.tap();
    if (selectedId === id) setSelectedId(null);
    void updateProfile({ pinnedNavTabs: pinned.filter((t) => t !== id) });
  };

  const addTab = (id: NavTabId) => {
    if (pinned.includes(id)) return;
    haptics.tap();
    const next = [...pinned];
    const settingsIdx = next.indexOf('settings');
    if (settingsIdx === next.length - 1 && settingsIdx > 0) {
      next.splice(settingsIdx, 0, id);
    } else {
      next.splice(Math.min(1, next.length), 0, id);
    }
    void updateProfile({ pinnedNavTabs: next });
  };

  const handlePointerDown = (id: NavTabId, e: React.PointerEvent<HTMLDivElement>) => {
    if (!editing) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartX.current = e.clientX;
    didDrag.current = false;
    setDraggingId(id);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!editing || !draggingId) return;
    if (Math.abs(e.clientX - dragStartX.current) > 8) {
      didDrag.current = true;
    }
    if (!didDrag.current) return;

    for (const candidate of pinned) {
      if (candidate === draggingId) continue;
      const el = tabRefs.current[candidate];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (e.clientX >= rect.left && e.clientX <= rect.right) {
        reorder(draggingId, candidate);
        dragStartX.current = e.clientX;
        break;
      }
    }
  };

  const handlePointerEnd = (id: NavTabId) => {
    if (!editing) return;
    if (!didDrag.current) {
      haptics.tap();
      if (selectedId && selectedId !== id) {
        reorder(selectedId, id);
        setSelectedId(null);
      } else {
        setSelectedId(selectedId === id ? null : id);
      }
    }
    setDraggingId(null);
  };

  const renderBtn = (id: NavTabId) => {
    const meta = TAB_META[id];
    const Icon = meta.icon;
    const isUnpinnedActive = !pinned.includes(activeTab) && id === 'settings';
    const active = !editing && (activeTab === id || isUnpinnedActive);
    const isDragging = editing && draggingId === id;
    const isSelected = editing && selectedId === id;

    if (editing) {
      return (
        <div
          key={id}
          ref={(el) => {
            tabRefs.current[id] = el;
          }}
          onPointerDown={(e) => handlePointerDown(id, e)}
          onPointerMove={handlePointerMove}
          onPointerUp={() => handlePointerEnd(id)}
          onPointerCancel={() => setDraggingId(null)}
          className={`relative flex h-11 cursor-grab touch-none select-none flex-col items-center justify-center gap-0.5 rounded-xl text-[0.64rem] leading-none font-medium ${
            isDragging
              ? 'glass-tile-violet scale-105 text-white'
              : isSelected
                ? 'glass-tile-violet text-white'
                : 'glass-tile text-zinc-200'
          }`}
        >
          {!meta.locked && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                hideTab(id);
              }}
              aria-label={`Hide ${meta.label}`}
              className="glass-btn absolute -top-1.5 -right-1 z-10 flex h-5 w-5 items-center justify-center rounded-full text-zinc-200 hover:bg-rose-500 hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          )}
          <Icon
            className={`${showLabels ? 'h-[19px] w-[19px]' : 'h-[21px] w-[21px]'} text-accent-soft`}
          />
          {showLabels && <span className="whitespace-nowrap">{meta.label}</span>}
        </div>
      );
    }

    return (
      <button
        key={id}
        type="button"
        aria-label={meta.label}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          haptics.tap();
          onSelectTab(id);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            haptics.tap();
            onSelectTab(id);
          }
        }}
        className={`flex h-11 flex-col items-center justify-center gap-0.5 text-[0.64rem] leading-none font-medium active:scale-95 ${
          active ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
        }`}
      >
        <Icon
          className={`${showLabels ? 'h-[19px] w-[19px]' : 'h-[21px] w-[21px]'} ${
            active ? 'text-accent-soft' : ''
          }`}
        />
        {showLabels && <span className="whitespace-nowrap">{meta.label}</span>}
      </button>
    );
  };

  return (
    <nav className="pointer-events-none fixed right-0 bottom-0 left-0 z-40 px-3 pb-[calc(0.75rem+var(--safe-bottom))]">
      <div className="relative mx-auto max-w-2xl">
        {/* Floating direct-edit tray anchored above the dock (zero dock reflow) */}
        {editing && (
          <div className="glass-floating glass-solid animate-popover-in pointer-events-auto absolute right-0 bottom-full left-0 mb-6 space-y-3 rounded-2xl p-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  void updateProfile({ showNavLabels: !showLabels });
                }}
                role="switch"
                aria-checked={showLabels}
                className="flex h-8 items-center gap-2 text-[0.76rem] leading-none font-semibold text-zinc-200"
              >
                <span>Labels</span>
                <Switch checked={showLabels} />
              </button>

              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  setSelectedId(null);
                  void updateProfile({ pinnedNavTabs: undefined, showNavLabels: undefined, plusActions: undefined });
                }}
                className="glass-btn flex h-8 shrink-0 items-center gap-1 rounded-xl px-2.5 text-[0.76rem] font-medium text-zinc-300 active:scale-95 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </div>

            {hidden.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="section-label mr-1">Hidden</span>
                {hidden.map((id) => {
                  const meta = TAB_META[id];
                  const Icon = meta.icon;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => addTab(id)}
                      className="glass-btn flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-zinc-200 active:scale-95 hover:text-white"
                    >
                      <Plus className="h-3 w-3 text-accent-soft" />
                      <Icon className="h-3.5 w-3.5 text-zinc-400" />
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="section-label">Plus button</div>
              <div className="glass-tile divide-y divide-white/[0.07] overflow-hidden rounded-xl">
                {PLUS_GESTURES.map(({ id, label }) => (
                  <FloatingSelect
                    key={id}
                    row
                    label={label}
                    align="right"
                    value={plusActions[id]}
                    options={PLUS_OPTIONS}
                    onChange={(action) => void updateProfile({ plusActions: { ...plusActions, [id]: action } })}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Slim Borderless Floating iOS Glass Dock with slightly overflowing center + FAB */}
        <div className="glass-floating pointer-events-auto grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center rounded-[24px] px-2 py-1">
          <div className="grid auto-cols-[minmax(min-content,1fr)] grid-flow-col items-center gap-1">
            {leftTabs.map(renderBtn)}
          </div>

          {/* Elevated center + action (Tap / Swipe Up / Long Press) */}
          <div className="px-2.5">
            {editing ? (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  setSelectedId(null);
                  onDoneEditing?.();
                }}
                aria-label="Done editing navigation"
                className="glass-accent-violet -mt-4 flex h-[52px] w-[52px] items-center justify-center rounded-full text-white ring-4 ring-[#161A25] active:scale-92"
              >
                <Check className="h-6 w-6 stroke-[2.5]" />
              </button>
            ) : (
              <button
                type="button"
                onPointerDown={onPlusDown}
                onPointerMove={onPlusMove}
                onPointerUp={onPlusUp}
                onPointerCancel={onPlusCancel}
                onClick={onPlusClick}
                style={{
                  touchAction: 'none',
                  transform: plusLift > 0 ? `translate3d(0, -${plusLift}px, 0) scale(1.04)` : undefined,
                }}
                aria-label="Quick action"
                className="glass-fab -mt-5 flex h-[58px] w-[58px] items-center justify-center rounded-full text-white ring-4 ring-[#161A25] transition-transform duration-100 active:scale-92"
              >
                <Plus className="h-6.5 w-6.5 stroke-[2.5]" />
              </button>
            )}
          </div>

          <div className="grid auto-cols-[minmax(min-content,1fr)] grid-flow-col items-center gap-1">
            {rightTabs.map(renderBtn)}
          </div>
        </div>
      </div>
    </nav>
  );
}
