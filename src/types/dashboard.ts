export type DashboardWidgetId =
  | 'calories_macros'
  | 'weight_trend'
  | 'tdee_summary'
  | 'quick_actions'
  | 'recent_log'
  | 'micronutrients';

export type NavTabId = 'dashboard' | 'log' | 'nutrients' | 'body' | 'recipes' | 'settings';

/**
 * Spatial 4-column dashboard grid item.
 * col is 1-based (1..4), row is 1-based (1..N).
 */
export interface WidgetLayoutItem {
  id: DashboardWidgetId;
  visible: boolean;
  col: number;       // 1..4
  row: number;       // 1..N
  colSpan: 1 | 2 | 4;
  rowSpan: 1 | 2;
  /** Legacy compatibility field */
  span?: 1 | 2;
}

export const GRID_COLUMNS = 4;

export const DEFAULT_DASHBOARD_LAYOUT: WidgetLayoutItem[] = [
  { id: 'calories_macros', visible: true, col: 1, row: 1, colSpan: 4, rowSpan: 2 },
  { id: 'weight_trend', visible: true, col: 1, row: 3, colSpan: 2, rowSpan: 1 },
  { id: 'tdee_summary', visible: true, col: 3, row: 3, colSpan: 2, rowSpan: 1 },
  { id: 'quick_actions', visible: true, col: 1, row: 4, colSpan: 4, rowSpan: 1 },
  { id: 'recent_log', visible: false, col: 1, row: 5, colSpan: 4, rowSpan: 1 },
  { id: 'micronutrients', visible: false, col: 1, row: 6, colSpan: 4, rowSpan: 1 },
];

/**
 * Default pinned bottom navigation tabs (excluding the center + FAB and More/Settings).
 * User can toggle any tab (e.g. Recipes) in/out of the bottom bar.
 */
export const DEFAULT_PINNED_TABS: NavTabId[] = ['dashboard', 'log', 'body', 'settings'];

/** Normalize legacy or partial layouts into valid 4-column spatial items */
export function normalizeDashboardLayout(raw?: WidgetLayoutItem[]): WidgetLayoutItem[] {
  if (!raw || raw.length === 0) return DEFAULT_DASHBOARD_LAYOUT;
  const byId = new Map(raw.map((item) => [item.id, item]));
  let nextRow = 1;

  return DEFAULT_DASHBOARD_LAYOUT.map((def) => {
    const existing = byId.get(def.id);
    if (!existing) return { ...def };
    const colSpan: 1 | 2 | 4 =
      existing.colSpan === 1 || existing.colSpan === 2 || existing.colSpan === 4
        ? existing.colSpan
        : existing.span === 1
          ? 2
          : def.colSpan;
    const rowSpan: 1 | 2 = existing.rowSpan === 2 ? 2 : existing.rowSpan === 1 ? 1 : def.rowSpan;
    const col =
      typeof existing.col === 'number' && existing.col >= 1 && existing.col + colSpan - 1 <= GRID_COLUMNS
        ? existing.col
        : def.col;
    const row = typeof existing.row === 'number' && existing.row >= 1 ? existing.row : nextRow++;
    return {
      id: def.id,
      visible: existing.visible,
      col,
      row,
      colSpan,
      rowSpan,
    };
  });
}
