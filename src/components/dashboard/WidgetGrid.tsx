import { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2, Plus, SlidersHorizontal, X } from 'lucide-react';
import { useStorePick } from '@/store/useAppStore';
import { haptics } from '@/core/haptics';
import {
  GRID_COLUMNS,
  type DashboardWidgetId,
  type WidgetLayoutItem,
} from '@/types/dashboard';
import { DEFAULT_HOME_NUTRIENTS, DEFAULT_NUTRITION_CARD_BARS } from '@/core/nutrientsCatalog';
import { NutrientPickerSheet } from './NutrientPickerSheet';
import { QuickActionsPickerSheet, TodaysLogOptionsSheet } from './WidgetOptionsSheets';
import { WIDGET_REGISTRY, type WidgetActionHandlers } from './registry';

interface WidgetGridProps {
  editing: boolean;
  handlers: WidgetActionHandlers;
}

function rectsOverlap(a: WidgetLayoutItem, b: WidgetLayoutItem): boolean {
  if (a.row !== b.row) return false;
  const aEnd = a.col + a.colSpan - 1;
  const bEnd = b.col + b.colSpan - 1;
  return !(aEnd < b.col || bEnd < a.col);
}

/** Resolve collisions cleanly and compact empty rows */
function resolveAndPack(
  items: WidgetLayoutItem[],
  priorityId?: DashboardWidgetId
): WidgetLayoutItem[] {
  const visible = items
    .filter((w) => w.visible)
    .map((w) => ({
      ...w,
      col: (w.colSpan === 2 ? 1 : w.col === 2 ? 2 : 1) as 1 | 2,
      row: Math.max(1, w.row),
      rowSpan: 1 as const,
    }));

  const placed: WidgetLayoutItem[] = [];
  const ordered = [
    ...visible.filter((w) => w.id === priorityId),
    ...visible
      .filter((w) => w.id !== priorityId)
      .sort((a, b) => a.row - b.row || a.col - b.col),
  ];

  for (const item of ordered) {
    const candidate = { ...item };
    while (placed.some((p) => rectsOverlap(candidate, p))) {
      candidate.row += 1;
    }
    placed.push(candidate);
  }

  // Compact completely empty rows so hiding/adding widgets never leaves stray gap rows
  const usedRows = Array.from(new Set(placed.map((p) => p.row))).sort((a, b) => a - b);
  const rowMap = new Map(usedRows.map((r, i) => [r, i + 1]));
  const compacted = placed.map((p) => ({ ...p, row: rowMap.get(p.row) ?? p.row }));

  const byId = new Map(compacted.map((p) => [p.id, p]));
  return items.map((orig) => byId.get(orig.id) ?? orig);
}

type DropTarget =
  | { type: 'widget'; id: DashboardWidgetId }
  | { type: 'slot'; row: number; col: 1 | 2 };

export function WidgetGrid({ editing, handlers }: WidgetGridProps) {
  const { dashboardLayout, updateDashboardLayout, profile, updateProfile } = useStorePick('dashboardLayout', 'updateDashboardLayout', 'profile', 'updateProfile');
  const [selectedId, setSelectedId] = useState<DashboardWidgetId | null>(null);
  const [draggingId, setDraggingId] = useState<DashboardWidgetId | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoverTarget, setHoverTarget] = useState<DropTarget | null>(null);
  const [customizingWidget, setCustomizingWidget] = useState<DashboardWidgetId | null>(null);
  const quickActionsIsGrid = profile.quickActionsLayout === 'grid';

  const dragRef = useRef<{
    id: DashboardWidgetId;
    startX: number;
    startY: number;
    active: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const hoverTargetRef = useRef<DropTarget | null>(null);
  hoverTargetRef.current = hoverTarget;

  useEffect(() => {
    if (!editing) {
      setSelectedId(null);
      setDraggingId(null);
      setDragOffset({ x: 0, y: 0 });
      setHoverTarget(null);
      dragRef.current = null;
    }
  }, [editing]);

  const visibleItems = useMemo(
    () =>
      dashboardLayout
        .filter((w) => w.visible)
        .sort((a, b) => a.row - b.row || a.col - b.col),
    [dashboardLayout]
  );

  const hiddenItems = useMemo(
    () => dashboardLayout.filter((w) => !w.visible),
    [dashboardLayout]
  );

  const totalRows = useMemo(() => {
    const maxRow = visibleItems.reduce((acc, w) => Math.max(acc, w.row), 0);
    return editing ? maxRow + 1 : Math.max(1, maxRow);
  }, [visibleItems, editing]);

  const placeAt = (widgetId: DashboardWidgetId, targetCol: 1 | 2, targetRow: number) => {
    haptics.tap();
    const updated = dashboardLayout.map((w) => {
      if (w.id !== widgetId) return w;
      const col: 1 | 2 = w.colSpan === 2 ? 1 : targetCol;
      return { ...w, col, row: Math.max(1, targetRow) };
    });
    void updateDashboardLayout(resolveAndPack(updated, widgetId));
    setSelectedId(null);
  };

  const swapWidgets = (idA: DashboardWidgetId, idB: DashboardWidgetId) => {
    if (idA === idB) return;
    haptics.tap();
    const a = dashboardLayout.find((w) => w.id === idA);
    const b = dashboardLayout.find((w) => w.id === idB);
    if (!a || !b) return;
    const updated = dashboardLayout.map((w) => {
      if (w.id === idA) {
        return { ...w, col: (w.colSpan === 2 ? 1 : b.col) as 1 | 2, row: b.row };
      }
      if (w.id === idB) {
        return { ...w, col: (w.colSpan === 2 ? 1 : a.col) as 1 | 2, row: a.row };
      }
      return w;
    });
    void updateDashboardLayout(resolveAndPack(updated, idA));
    setSelectedId(null);
  };

  const toggleSpan = (id: DashboardWidgetId) => {
    const def = WIDGET_REGISTRY[id];
    if (!def || def.allowedSpans.length < 2) return;
    haptics.tap();
    const updated = dashboardLayout.map((w) => {
      if (w.id !== id) return w;
      const nextSpan: 1 | 2 = w.colSpan === 1 ? 2 : 1;
      return { ...w, colSpan: nextSpan, col: (nextSpan === 2 ? 1 : w.col) as 1 | 2 };
    });
    void updateDashboardLayout(resolveAndPack(updated, id));
  };

  const setVisible = (id: DashboardWidgetId, visible: boolean) => {
    haptics.tap();
    const target = dashboardLayout.find((w) => w.id === id);
    let nextRow = target?.row ?? 1;
    let nextCol: 1 | 2 = target?.col ?? 1;
    if (visible && target) {
      // Place into the first open slot in the current grid (or right below it)
      const currentVisible = dashboardLayout.filter((w) => w.visible && w.id !== id);
      const maxRow = currentVisible.reduce((acc, w) => Math.max(acc, w.row), 0);
      let found = false;
      for (let r = 1; r <= maxRow + 1 && !found; r++) {
        const cols: (1 | 2)[] = target.colSpan === 2 ? [1] : [1, 2];
        for (const c of cols) {
          const candidate: WidgetLayoutItem = { ...target, visible: true, row: r, col: c };
          if (!currentVisible.some((p) => rectsOverlap(candidate, p))) {
            nextRow = r;
            nextCol = c;
            found = true;
            break;
          }
        }
      }
    }
    const updated = dashboardLayout.map((w) =>
      w.id === id ? { ...w, visible, row: nextRow, col: nextCol } : w
    );
    void updateDashboardLayout(resolveAndPack(updated, visible ? id : undefined));
    if (!visible && selectedId === id) setSelectedId(null);
  };

  const startPointerDrag = (id: DashboardWidgetId, e: React.PointerEvent<HTMLDivElement>) => {
    if (!editing) return;
    if ((e.target as HTMLElement).closest('button')) return;

    dragRef.current = {
      id,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
    };

    const hitTest = (clientX: number, clientY: number): DropTarget | null => {
      const els = document.elementsFromPoint(clientX, clientY);
      for (const el of els) {
        const widgetEl = (el as HTMLElement).closest?.('[data-grid-widget]') as HTMLElement | null;
        if (widgetEl) {
          const targetId = widgetEl.dataset.gridWidget as DashboardWidgetId;
          if (targetId && targetId !== id) {
            return { type: 'widget', id: targetId };
          }
        }
      }
      for (const el of els) {
        const slotEl = (el as HTMLElement).closest?.('[data-grid-slot]') as HTMLElement | null;
        if (slotEl) {
          const row = Number(slotEl.dataset.gridRow);
          const col = Number(slotEl.dataset.gridCol) as 1 | 2;
          if (row >= 1 && (col === 1 || col === 2)) {
            return { type: 'slot', row, col };
          }
        }
      }
      return null;
    };

    const onMove = (ev: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;
      const dx = ev.clientX - cur.startX;
      const dy = ev.clientY - cur.startY;
      if (!cur.active) {
        if (Math.hypot(dx, dy) < 8) return;
        cur.active = true;
        setDraggingId(cur.id);
        setSelectedId(null);
        haptics.tap();
      }
      setDragOffset({ x: dx, y: dy });
      setHoverTarget(hitTest(ev.clientX, ev.clientY));
    };

    const onEnd = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);

      const cur = dragRef.current;
      dragRef.current = null;
      if (cur?.active) {
        suppressClickRef.current = true;
        const target = hoverTargetRef.current;
        if (target?.type === 'widget') {
          swapWidgets(cur.id, target.id);
        } else if (target?.type === 'slot') {
          placeAt(cur.id, target.col, target.row);
        }
      }
      setDraggingId(null);
      setDragOffset({ x: 0, y: 0 });
      setHoverTarget(null);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  };

  return (
    <div className="space-y-3">
      {/* 2-Column True-Square Widget Grid */}
      <div
        className="grid gap-2.5"
        style={{
          gridTemplateColumns: `repeat(${GRID_COLUMNS}, minmax(0, 1fr))`,
        }}
      >
        {/* True square empty drop slots in Edit Mode */}
        {editing &&
          Array.from({ length: totalRows * GRID_COLUMNS }, (_, idx) => {
            const row = Math.floor(idx / GRID_COLUMNS) + 1;
            const col = ((idx % GRID_COLUMNS) + 1) as 1 | 2;
            const isHoveredSlot =
              hoverTarget?.type === 'slot' &&
              hoverTarget.row === row &&
              hoverTarget.col === col;
            return (
              <button
                key={`slot_${row}_${col}`}
                type="button"
                data-grid-slot="true"
                data-grid-row={row}
                data-grid-col={col}
                onClick={() => {
                  if (selectedId) placeAt(selectedId, col, row);
                }}
                style={{ gridColumn: `${col} / span 1`, gridRow: `${row} / span 1` }}
                className={`aspect-square rounded-2xl border border-dashed transition-colors ${
                  isHoveredSlot
                    ? 'border-[#9384FF] bg-[#9384FF]/15'
                    : selectedId || draggingId
                      ? 'border-[#5B8DEF]/45 bg-[#5B8DEF]/[0.06] hover:border-[#5B8DEF] hover:bg-[#5B8DEF]/15'
                      : 'border-white/[0.08] bg-white/[0.015]'
                }`}
              />
            );
          })}

        {/* Placed Widgets */}
        {visibleItems.map((item) => {
          const def = WIDGET_REGISTRY[item.id];
          if (!def) return null;
          const isSelected = editing && selectedId === item.id;
          const isDragging = editing && draggingId === item.id;
          const isHoveredTarget =
            editing && hoverTarget?.type === 'widget' && hoverTarget.id === item.id;
          const canResize = def.allowedSpans.length > 1;
          const isSquare = item.colSpan === 1;

          return (
            <div
              key={item.id}
              data-grid-widget={item.id}
              onPointerDown={editing ? (e) => startPointerDrag(item.id, e) : undefined}
              onClick={
                editing
                  ? (e) => {
                      e.stopPropagation();
                      if (suppressClickRef.current) {
                        suppressClickRef.current = false;
                        return;
                      }
                      haptics.tap();
                      if (selectedId && selectedId !== item.id) {
                        swapWidgets(selectedId, item.id);
                      } else {
                        setSelectedId(isSelected ? null : item.id);
                      }
                    }
                  : undefined
              }
              style={{
                gridColumn: `${item.col} / span ${item.colSpan}`,
                gridRow: `${item.row} / span 1`,
                transform: isDragging
                  ? `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) scale(1.03)`
                  : undefined,
                boxShadow: isDragging ? '0 18px 40px rgba(0, 0, 0, 0.5)' : undefined,
              }}
              className={`relative min-w-0 select-none ${
                isDragging ? 'z-40 pointer-events-none' : 'z-10'
              } ${
                isSquare
                  ? 'aspect-square'
                  : item.id === 'quick_actions'
                    ? quickActionsIsGrid
                      ? 'aspect-[2/1]'
                      : 'self-start'
                    : ''
              } ${
                editing
                  ? `touch-none cursor-grab rounded-2xl active:cursor-grabbing ${
                      isDragging
                        ? ''
                        : `transition-transform duration-150 ${isSelected ? 'scale-[0.97]' : ''}`
                    }`
                  : ''
              }`}
            >
              <div className={editing ? 'pointer-events-none h-full opacity-90' : 'h-full'}>
                {def.render(handlers, item.colSpan)}
              </div>
              {(isSelected || isHoveredTarget) && !isDragging && (
                <div className="pointer-events-none absolute inset-0 z-15 rounded-2xl border-2 border-[#9384FF]/90 bg-[#9384FF]/[0.06]" />
              )}

              {/* Clean direct corner controls in Edit Mode (no jumping toolbars) */}
              {editing && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setVisible(item.id, false);
                    }}
                    aria-label={`Hide ${def.title}`}
                    className="glass-btn absolute -top-2 -left-2 z-20 flex h-8 w-8 items-center justify-center rounded-xl text-zinc-200 active:scale-95 hover:bg-rose-500 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>

                  {(item.id === 'calories_macros' ||
                    item.id === 'micronutrients' ||
                    item.id === 'quick_actions' ||
                    item.id === 'recent_log') && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        haptics.tap();
                        setCustomizingWidget(item.id);
                      }}
                      aria-label={`Customize ${def.title}`}
                      title={`Customize ${def.title}`}
                      className="glass-btn absolute -top-2 -right-2 z-20 flex h-8 w-8 items-center justify-center rounded-xl text-zinc-200 active:scale-95 hover:text-white"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {canResize && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSpan(item.id);
                      }}
                      aria-label={`Resize ${def.title}`}
                      className="glass-btn absolute right-2 bottom-2 z-20 flex h-8 items-center gap-1 rounded-xl px-2.5 text-[0.76rem] font-semibold text-zinc-200 backdrop-blur-md active:scale-95 hover:text-white"
                    >
                      {item.colSpan === 1 ? (
                        <Maximize2 className="h-3 w-3" />
                      ) : (
                        <Minimize2 className="h-3 w-3" />
                      )}
                      <span className="tabular">{item.colSpan}×1</span>
                    </button>
                  )}

                  {item.id === 'quick_actions' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        haptics.tap();
                        void updateProfile({
                          quickActionsLayout: quickActionsIsGrid ? 'row' : 'grid',
                        });
                      }}
                      aria-label="Resize Quick Actions"
                      className="glass-btn absolute right-2 bottom-2 z-20 flex h-8 items-center gap-1 rounded-xl px-2.5 text-[0.76rem] font-semibold text-zinc-200 backdrop-blur-md active:scale-95 hover:text-white"
                    >
                      {quickActionsIsGrid ? (
                        <Minimize2 className="h-3 w-3" />
                      ) : (
                        <Maximize2 className="h-3 w-3" />
                      )}
                      <span className="tabular">{quickActionsIsGrid ? '2×2' : '2×1'}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Hidden tiles tray */}
      {editing && hiddenItems.length > 0 && (
        <div className="space-y-2 pt-1">
          <div className="px-0.5 section-label">
            Hidden
          </div>
          <div className="flex flex-wrap gap-2">
            {hiddenItems.map((item) => {
              const def = WIDGET_REGISTRY[item.id];
              if (!def) return null;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setVisible(item.id, true)}
                  className="glass-btn flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-200 active:scale-95 hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5 text-accent-soft" />
                  <span>{def.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <NutrientPickerSheet
        open={customizingWidget === 'calories_macros'}
        onClose={() => setCustomizingWidget(null)}
        selected={profile.nutritionCardNutrients ?? DEFAULT_NUTRITION_CARD_BARS}
        defaults={DEFAULT_NUTRITION_CARD_BARS}
        onChange={(next) => void updateProfile({ nutritionCardNutrients: next })}
        max={4}
        macros
      />
      <NutrientPickerSheet
        open={customizingWidget === 'micronutrients'}
        onClose={() => setCustomizingWidget(null)}
        selected={profile.pinnedHomeNutrients ?? DEFAULT_HOME_NUTRIENTS}
        defaults={DEFAULT_HOME_NUTRIENTS}
        onChange={(next) => void updateProfile({ pinnedHomeNutrients: next })}
      />
      <QuickActionsPickerSheet
        open={customizingWidget === 'quick_actions'}
        onClose={() => setCustomizingWidget(null)}
      />
      <TodaysLogOptionsSheet
        open={customizingWidget === 'recent_log'}
        onClose={() => setCustomizingWidget(null)}
      />
    </div>
  );
}
