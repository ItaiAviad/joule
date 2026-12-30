export type DashboardWidgetId =
  | 'calories_macros'
  | 'weight_trend'
  | 'tdee_summary'
  | 'quick_actions'
  | 'micronutrients';

export interface WidgetLayoutItem {
  id: DashboardWidgetId;
  visible: boolean;
  /** 1 = half-width tile, 2 = full-width tile */
  span: 1 | 2;
}

export const DEFAULT_DASHBOARD_LAYOUT: WidgetLayoutItem[] = [
  { id: 'calories_macros', visible: true, span: 2 },
  { id: 'weight_trend', visible: true, span: 1 },
  { id: 'tdee_summary', visible: true, span: 1 },
  { id: 'quick_actions', visible: true, span: 2 },
  { id: 'micronutrients', visible: false, span: 2 },
];
