export type DashboardWidgetId =
  | 'calories_macros'
  | 'weight_trend'
  | 'tdee_summary'
  | 'quick_actions'
  | 'recent_log'
  | 'micronutrients';

export type NavTabId = 'dashboard' | 'log' | 'nutrients' | 'body' | 'recipes' | 'settings';

/**
 * 2-column square-unit dashboard grid (iOS / MacroFactor widget geometry):
 * - 1×1 = true square tile
 * - 2×1 = full-width horizontal tile (2 squares wide)
 * col is 1-based (1..2), row is 1-based (1..N).
 */
export interface WidgetLayoutItem {
  id: DashboardWidgetId;
  visible: boolean;
  col: 1 | 2;
  row: number;
  colSpan: 1 | 2;
  rowSpan: 1;
}

export const GRID_COLUMNS = 2;

export const DEFAULT_DASHBOARD_LAYOUT: WidgetLayoutItem[] = [
  { id: 'calories_macros', visible: true, col: 1, row: 1, colSpan: 2, rowSpan: 1 },
  { id: 'weight_trend', visible: true, col: 1, row: 2, colSpan: 1, rowSpan: 1 },
  { id: 'tdee_summary', visible: true, col: 2, row: 2, colSpan: 1, rowSpan: 1 },
  { id: 'quick_actions', visible: true, col: 1, row: 3, colSpan: 2, rowSpan: 1 },
  { id: 'recent_log', visible: false, col: 1, row: 4, colSpan: 2, rowSpan: 1 },
  { id: 'micronutrients', visible: false, col: 1, row: 5, colSpan: 2, rowSpan: 1 },
];

export const DEFAULT_PINNED_TABS: NavTabId[] = ['dashboard', 'log', 'body', 'settings'];

/** Normalize legacy or partial layouts into valid 2-column square-unit items */
export function normalizeDashboardLayout(raw?: unknown[]): WidgetLayoutItem[] {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_DASHBOARD_LAYOUT;

  const byId = new Map<string, Record<string, unknown>>();
  for (const item of raw) {
    if (item && typeof item === 'object' && 'id' in item) {
      byId.set(String((item as { id: unknown }).id), item as Record<string, unknown>);
    }
  }

  return DEFAULT_DASHBOARD_LAYOUT.map((def) => {
    const ex = byId.get(def.id);
    if (!ex) return { ...def };

    // Map legacy 4-col colSpan (4 -> 2, 2 -> 1, 1 -> 1) cleanly
    const rawSpan = Number(ex.colSpan ?? ex.span ?? def.colSpan);
    const colSpan: 1 | 2 = rawSpan >= 3 || rawSpan === 2 && def.colSpan === 2 && Number(ex.colSpan) !== 2
      ? 2
      : rawSpan === 2
        ? (Number(ex.colSpan) === 2 && Number(ex.col) === 3 ? 1 : def.colSpan)
        : 1;

    const rawCol = Number(ex.col ?? def.col);
    const col: 1 | 2 = colSpan === 2 ? 1 : rawCol >= 2 ? 2 : 1;
    const row = Math.max(1, Number(ex.row ?? def.row) || def.row);

    return {
      id: def.id,
      visible: typeof ex.visible === 'boolean' ? ex.visible : def.visible,
      col,
      row,
      colSpan,
      rowSpan: 1,
    };
  });
}
