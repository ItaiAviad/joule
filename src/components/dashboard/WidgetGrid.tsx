import { useMemo, useState } from 'react';
import { EyeOff, Plus, RotateCcw } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { haptics } from '@/core/haptics';
import {
  DEFAULT_DASHBOARD_LAYOUT,
  GRID_COLUMNS,
  type DashboardWidgetId,
  type WidgetLayoutItem,
} from '@/types/dashboard';
import { WIDGET_REGISTRY, type WidgetActionHandlers } from './registry';

interface WidgetGridProps {
  editing: boolean;
  handlers: WidgetActionHandlers;
}

function rectsOverlap(a: WidgetLayoutItem, b: WidgetLayoutItem): boolean {
  const aColEnd = a.col + a.colSpan - 1;
  const bColEnd = b.col + b.colSpan - 1;
  const aRowEnd = a.row + a.rowSpan - 1;
  const bRowEnd = b.row + b.rowSpan - 1;
  return !(aColEnd < b.col || bColEnd < a.col || aRowEnd < b.row || bRowEnd < a.row);
}

/** Resolve any overlapping visible widgets by pushing colliding items cleanly downward */
function resolveCollisions(
  items: WidgetLayoutItem[],
  priorityId?: DashboardWidgetId
): WidgetLayoutItem[] {
  const visible = items
    .filter((w) => w.visible)
    .map((w) => ({
      ...w,
      col: Math.max(1, Math.min(GRID_COLUMNS - w.colSpan + 1, w.col)),
      row: Math.max(1, w.row),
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

  const byId = new Map(placed.map((p) => [p.id, p]));
  return items.map((orig) => byId.get(orig.id) ?? orig);
}

export function WidgetGrid({ editing, handlers }: WidgetGridProps) {
  const { dashboardLayout, updateDashboardLayout } = useAppStore();
  const [selectedId, setSelectedId] = useState<DashboardWidgetId | null>(null);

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
    const maxEnd = visibleItems.reduce((acc, w) => Math.max(acc, w.row + w.rowSpan - 1), 4);
    return editing ? maxEnd + 1 : maxEnd;
  }, [visibleItems, editing]);

  const placeAt = (widgetId: DashboardWidgetId, targetCol: number, targetRow: number) => {
    haptics.tap();
    const updated = dashboardLayout.map((w) => {
      if (w.id !== widgetId) return w;
      const clampedCol = Math.max(1, Math.min(GRID_COLUMNS - w.colSpan + 1, targetCol));
      return { ...w, col: clampedCol, row: Math.max(1, targetRow) };
    });
    void updateDashboardLayout(resolveCollisions(updated, widgetId));
  };

  const swapWidgets = (idA: DashboardWidgetId, idB: DashboardWidgetId) => {
    if (idA === idB) return;
    haptics.tap();
    const a = dashboardLayout.find((w) => w.id === idA);
    const b = dashboardLayout.find((w) => w.id === idB);
    if (!a || !b) return;
    const updated = dashboardLayout.map((w) => {
      if (w.id === idA) {
        return {
          ...w,
          col: Math.max(1, Math.min(GRID_COLUMNS - w.colSpan + 1, b.col)),
          row: b.row,
        };
      }
      if (w.id === idB) {
        return {
          ...w,
          col: Math.max(1, Math.min(GRID_COLUMNS - w.colSpan + 1, a.col)),
          row: a.row,
        };
      }
      return w;
    });
    void updateDashboardLayout(resolveCollisions(updated, idA));
    setSelectedId(null);
  };

  const resizeWidget = (id: DashboardWidgetId, colSpan: 1 | 2 | 4, rowSpan: 1 | 2) => {
    haptics.tap();
    const updated = dashboardLayout.map((w) => {
      if (w.id !== id) return w;
      const clampedCol = Math.max(1, Math.min(GRID_COLUMNS - colSpan + 1, w.col));
      return { ...w, col: clampedCol, colSpan, rowSpan };
    });
    void updateDashboardLayout(resolveCollisions(updated, id));
  };

  const toggleVisible = (id: DashboardWidgetId, visible: boolean) => {
    haptics.tap();
    const updated = dashboardLayout.map((w) => (w.id === id ? { ...w, visible } : w));
    void updateDashboardLayout(resolveCollisions(updated, visible ? id : undefined));
    if (!visible && selectedId === id) setSelectedId(null);
  };

  const selectedWidget = selectedId
    ? dashboardLayout.find((w) => w.id === selectedId && w.visible) ?? null
    : null;

  return (
    <div className="space-y-3">
      {editing && (
        <div className="flex items-center justify-between rounded-xl border border-[#5B8DEF]/30 bg-[#5B8DEF]/10 px-3 py-2 text-[11px] text-zinc-200">
          <span>
            {selectedWidget
              ? `Tap any grid cell to move "${WIDGET_REGISTRY[selectedWidget.id]?.title}" or tap another tile to swap`
              : 'Tap a tile to move/resize, or drag onto any cell'}
          </span>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              setSelectedId(null);
              void updateDashboardLayout(DEFAULT_DASHBOARD_LAYOUT);
            }}
            title="Reset default grid"
            className="ml-2 flex shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10px] font-medium text-zinc-200 hover:bg-white/15"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </div>
      )}

      {/* Selected widget compact size/hide toolbar */}
      {editing && selectedWidget && (
        <div className="surface-elevated flex items-center justify-between gap-2 rounded-xl px-3 py-2">
          <span className="truncate text-xs font-medium text-white">
            {WIDGET_REGISTRY[selectedWidget.id]?.title}
          </span>
          <div className="flex items-center gap-1">
            {WIDGET_REGISTRY[selectedWidget.id]?.allowedSizes.map((sz) => {
              const active =
                selectedWidget.colSpan === sz.colSpan &&
                selectedWidget.rowSpan === sz.rowSpan;
              return (
                <button
                  key={sz.label}
                  type="button"
                  onClick={() => resizeWidget(selectedWidget.id, sz.colSpan, sz.rowSpan)}
                  className={`tabular rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'bg-[#5B8DEF] text-white'
                      : 'bg-white/[0.06] text-zinc-400 hover:text-white'
                  }`}
                >
                  {sz.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => toggleVisible(selectedWidget.id, false)}
              aria-label="Hide tile"
              className="ml-1 flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500/25"
            >
              <EyeOff className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Spatial 4-Column CSS Grid */}
      <div
        className="grid gap-2.5"
        style={{
          gridTemplateColumns: `repeat(${GRID_COLUMNS}, minmax(0, 1fr))`,
          gridAutoRows: editing ? 'minmax(86px, auto)' : 'auto',
        }}
      >
        {/* Interactive empty cell slots visible in Edit Mode */}
        {editing &&
          Array.from({ length: totalRows * GRID_COLUMNS }, (_, idx) => {
            const row = Math.floor(idx / GRID_COLUMNS) + 1;
            const col = (idx % GRID_COLUMNS) + 1;
            return (
              <button
                key={`slot_${row}_${col}`}
                type="button"
                onClick={() => {
                  if (selectedWidget) {
                    placeAt(selectedWidget.id, col, row);
                  }
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const draggedId = e.dataTransfer.getData('text/plain') as DashboardWidgetId;
                  if (draggedId) placeAt(draggedId, col, row);
                }}
                style={{ gridColumn: `${col} / span 1`, gridRow: `${row} / span 1` }}
                className={`min-h-[86px] rounded-2xl border border-dashed transition duration-100 ${
                  selectedWidget
                    ? 'border-[#5B8DEF]/35 bg-[#5B8DEF]/[0.04] hover:border-[#5B8DEF]/70 hover:bg-[#5B8DEF]/15'
                    : 'border-white/[0.08] bg-white/[0.01]'
                }`}
              />
            );
          })}

        {/* Placed Widgets */}
        {visibleItems.map((item) => {
          const def = WIDGET_REGISTRY[item.id];
          if (!def) return null;
          const isSelected = editing && selectedId === item.id;
          const compact = item.colSpan <= 2 && item.rowSpan === 1;

          return (
            <div
              key={item.id}
              draggable={editing}
              onDragStart={(e) => {
                if (!editing) return;
                e.dataTransfer.setData('text/plain', item.id);
                setSelectedId(item.id);
              }}
              onDragOver={(e) => {
                if (editing) e.preventDefault();
              }}
              onDrop={(e) => {
                if (!editing) return;
                e.preventDefault();
                const draggedId = e.dataTransfer.getData('text/plain') as DashboardWidgetId;
                if (draggedId && draggedId !== item.id) {
                  swapWidgets(draggedId, item.id);
                }
              }}
              onClick={
                editing
                  ? (e) => {
                      e.stopPropagation();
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
                gridRow: `${item.row} / span ${item.rowSpan}`,
              }}
              className={`relative z-10 min-w-0 ${
                editing
                  ? `cursor-grab rounded-2xl transition duration-100 ${
                      isSelected
                        ? 'ring-2 ring-[#5B8DEF] ring-offset-2 ring-offset-black'
                        : 'ring-1 ring-white/15 hover:ring-white/30'
                    }`
                  : ''
              }`}
            >
              <div className={editing ? 'pointer-events-none h-full opacity-90' : 'h-full'}>
                {def.render(handlers, compact)}
              </div>
              {editing && (
                <div className="pointer-events-none absolute top-2 right-2 rounded-md bg-black/80 px-1.5 py-0.5 text-[9px] font-semibold text-zinc-300">
                  {item.colSpan}×{item.rowSpan}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Hidden widgets tray in Edit Mode */}
      {editing && hiddenItems.length > 0 && (
        <div className="space-y-2 pt-2">
          <div className="text-[11px] font-medium text-zinc-500">Hidden Tiles (tap to add)</div>
          <div className="flex flex-wrap gap-2">
            {hiddenItems.map((item) => {
              const def = WIDGET_REGISTRY[item.id];
              if (!def) return null;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleVisible(item.id, true)}
                  className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#111216] px-3 py-2 text-xs font-medium text-zinc-200 transition active:scale-95 hover:border-[#5B8DEF]/50"
                >
                  <Plus className="h-3.5 w-3.5 text-[#5B8DEF]" />
                  <span>{def.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
