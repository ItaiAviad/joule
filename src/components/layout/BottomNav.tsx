import { useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Check,
  Clock,
  LayoutDashboard,
  Menu,
  PieChart,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { DEFAULT_PLUS_ACTIONS, type PlusButtonAction } from '@/types/biometric';
import { DEFAULT_PINNED_TABS, type NavTabId } from '@/types/dashboard';

export type AppTab = NavTabId;

interface BottomNavProps {
  activeTab: AppTab;
  editing?: boolean;
  onSelectTab: (tab: AppTab) => void;
  onPlusAction: (action: PlusButtonAction) => void;
  onDoneEditing?: () => void;
}

const ALL_TAB_IDS: NavTabId[] = ['dashboard', 'log', 'nutrients', 'body', 'recipes', 'settings'];

const TAB_META: Record<NavTabId, { label: string; icon: typeof LayoutDashboard; locked?: boolean }> = {
  dashboard: { label: 'Home', icon: LayoutDashboard, locked: true },
  log: { label: 'Log', icon: Clock },
  nutrients: { label: 'Nutrients', icon: PieChart },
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
  const { profile, updateProfile } = useAppStore();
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
    haptics.tap();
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

  // Respect user's exact pinned tab order (ensuring dashboard & settings remain present)
  const base = profile.pinnedNavTabs?.length ? [...profile.pinnedNavTabs] : [...DEFAULT_PINNED_TABS];
  if (!base.includes('dashboard')) base.unshift('dashboard');
  if (!base.includes('settings')) base.push('settings');
  const pinned: NavTabId[] = Array.from(new Set<NavTabId>(base));
  const hidden = ALL_TAB_IDS.filter((id) => !pinned.includes(id));
  const showLabels = profile.showNavLabels !== false;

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
          className={`relative flex h-11 flex-1 cursor-grab touch-none select-none flex-col items-center justify-center gap-0.5 rounded-xl text-[0.7rem] leading-none font-medium ${
            isDragging
              ? 'scale-105 bg-[#7C6CF6]/25 text-white ring-1 ring-[#7C6CF6]'
              : isSelected
                ? 'bg-[#7C6CF6]/20 text-white ring-1 ring-[#7C6CF6]'
                : 'bg-white/[0.04] text-zinc-200 ring-1 ring-white/[0.08]'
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
              className="absolute -top-1.5 -right-1 z-10 flex h-5 w-5 items-center justify-center rounded-full border border-white/20 bg-[#242836] text-zinc-200 hover:bg-rose-500 hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          )}
          <Icon
            className={`${showLabels ? 'h-[19px] w-[19px]' : 'h-[21px] w-[21px]'} text-[#A78BFA]`}
          />
          {showLabels && <span className="truncate">{meta.label}</span>}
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
        className={`flex h-11 flex-1 flex-col items-center justify-center gap-0.5 text-[0.7rem] leading-none font-medium active:scale-95 ${
          active ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
        }`}
      >
        <Icon
          className={`${showLabels ? 'h-[19px] w-[19px]' : 'h-[21px] w-[21px]'} ${
            active ? 'text-[#9D7BFF]' : ''
          }`}
        />
        {showLabels && <span>{meta.label}</span>}
      </button>
    );
  };

  return (
    <nav className="pointer-events-none fixed right-0 bottom-0 left-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="relative mx-auto max-w-2xl">
        {/* Floating direct-edit tray anchored above the dock (zero dock reflow) */}
        {editing && (
          <div className="pointer-events-auto absolute right-0 bottom-full left-0 mb-2 rounded-2xl bg-[#2B3144] px-3 py-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.55)]">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  void updateProfile({ showNavLabels: !showLabels });
                }}
                className={`flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-[0.76rem] leading-none font-semibold active:scale-95 ${
                  showLabels
                    ? 'bg-[#7C6CF6]/25 text-white'
                    : 'bg-[#262B3C] text-zinc-400 hover:text-white'
                }`}
              >
                <span>Labels</span>
                <span className="inline-block w-5 text-center opacity-75">
                  {showLabels ? 'On' : 'Off'}
                </span>
              </button>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setSelectedId(null);
                    void updateProfile({ pinnedNavTabs: DEFAULT_PINNED_TABS, showNavLabels: true });
                  }}
                  className="flex h-8 items-center gap-1 rounded-xl bg-[#262B3C] px-2.5 text-[0.76rem] font-medium text-zinc-300 active:scale-95 hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setSelectedId(null);
                    onDoneEditing?.();
                  }}
                  className="h-8 rounded-xl bg-[#7C6CF6] px-3 text-[0.76rem] font-semibold text-white active:scale-95"
                >
                  Done
                </button>
              </div>
            </div>

            {hidden.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[0.7rem] font-semibold tracking-wider text-zinc-500 uppercase">
                  Hidden
                </span>
                {hidden.map((id) => {
                  const meta = TAB_META[id];
                  const Icon = meta.icon;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => addTab(id)}
                      className="flex h-8 items-center gap-1.5 rounded-xl bg-[#262B3C] px-2.5 text-xs font-medium text-zinc-200 active:scale-95 hover:bg-[#30364B]"
                    >
                      <Plus className="h-3 w-3 text-[#A78BFA]" />
                      <Icon className="h-3.5 w-3.5 text-zinc-400" />
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Slim Borderless Floating iOS Glass Dock with slightly overflowing center + FAB */}
        <div className="pointer-events-auto grid grid-cols-[1fr_auto_1fr] items-center rounded-[24px] bg-[#252B3D]/80 px-2 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_14px_38px_rgba(0,0,0,0.65)] backdrop-blur-2xl backdrop-saturate-150">
          <div className="flex items-center justify-around gap-1.5">
            {leftTabs.map(renderBtn)}
          </div>

          {/* Elevated center + action (Tap / Swipe Up / Long Press) */}
          <div className="px-2">
            {editing ? (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  setSelectedId(null);
                  onDoneEditing?.();
                }}
                aria-label="Done editing navigation"
                className="-mt-4 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#7C6CF6] text-white shadow-[0_8px_22px_rgba(124,108,246,0.55)] ring-4 ring-[#161A25] active:scale-92"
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
                className="-mt-4 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-white text-[#161A25] shadow-[0_10px_24px_rgba(0,0,0,0.55)] ring-4 ring-[#161A25] transition-transform duration-100 active:scale-92"
              >
                <Plus className="h-6 w-6 stroke-[2.5]" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-around gap-1.5">
            {rightTabs.map(renderBtn)}
          </div>
        </div>
      </div>
    </nav>
  );
}
