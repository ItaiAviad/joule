import { useState, type ReactNode } from 'react';
import { ChevronRight, Clock, Flame, Plus, PlusCircle, Scale, ScanBarcode, Zap } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { haptics } from '@/core/haptics';
import {
  DEFAULT_HOME_NUTRIENTS,
  DEFAULT_NUTRITION_CARD_BARS,
  NUTRIENT_META_BY_KEY,
  type NutritionBarKey,
  type TrackableNutrientKey,
} from '@/core/nutrientsCatalog';
import { useAppStore } from '@/store/useAppStore';
import { sumLogEntries } from '@/core/nutrition';
import { computeSmartTdee, computeWeightTrend } from '@/core/tdee';
import { formatWeightValue } from '@/core/units';
import { MacroBar } from '@/components/ui/MacroBar';
import { RingGauge } from '@/components/ui/RingGauge';
import { Sparkline } from '@/components/ui/Sparkline';
import { DEFAULT_QUICK_ACTIONS, type QuickActionId } from './WidgetOptionsSheets';
import type { DashboardWidgetId, NavTabId } from '@/types/dashboard';

export interface WidgetActionHandlers {
  onOpenSearch: () => void;
  onOpenBarcode: () => void;
  onOpenQuickAdd: () => void;
  onOpenCustomFood: () => void;
  onOpenWeighIn: () => void;
  onOpenNutrients: (focusKey?: TrackableNutrientKey) => void;
  onNavigateTab: (tab: NavTabId) => void;
}

export interface WidgetDefinition {
  id: DashboardWidgetId;
  title: string;
  allowedSpans: (1 | 2)[];
  render: (handlers: WidgetActionHandlers, colSpan: 1 | 2) => ReactNode;
}

function CaloriesMacrosWidget({
  onOpenNutrients,
  colSpan,
}: {
  onOpenNutrients: () => void;
  colSpan: 1 | 2;
}) {
  const { foodLogs, selectedDate, targets, profile } = useAppStore();
  const [showRemaining, setShowRemaining] = useState(true);

  const dayLogs = foodLogs.filter((l) => l.date === selectedDate);
  const totals = sumLogEntries(dayLogs);
  const remaining = targets.calories - totals.calories;
  const accents = APP_CONFIG.theme.accents;
  const selectedBars: NutritionBarKey[] =
    profile.nutritionCardNutrients ?? DEFAULT_NUTRITION_CARD_BARS;

  const resolveBarSpec = (key: NutritionBarKey) => {
    if (key === 'protein') {
      return { label: 'Protein', value: totals.protein, target: targets.protein, unit: 'g', color: accents.protein };
    }
    if (key === 'carbs') {
      return { label: 'Carbs', value: totals.carbs, target: targets.carbs, unit: 'g', color: accents.carbs };
    }
    if (key === 'fat') {
      return { label: 'Fat', value: totals.fat, target: targets.fat, unit: 'g', color: accents.fat };
    }
    if (key === 'fiber') {
      return { label: 'Fiber', value: totals.fiber, target: targets.fiber, unit: 'g', color: accents.fiber };
    }
    const meta = NUTRIENT_META_BY_KEY[key];
    return {
      label: meta.shortLabel,
      value: Number(totals[key] ?? 0),
      target: undefined,
      unit: meta.unit,
      color: accents.fiber,
    };
  };

  const ringTop = showRemaining
    ? Math.abs(remaining).toLocaleString()
    : totals.calories.toLocaleString();
  const ringSub = showRemaining ? (remaining >= 0 ? 'left' : 'over') : 'eaten';

  // 1×1 Square Nutrition tile (entire card clickable except inner ring toggle)
  if (colSpan === 1) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          haptics.tap();
          onOpenNutrients();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenNutrients();
          }
        }}
        className="card-nutrition flex h-full w-full cursor-pointer flex-col justify-between rounded-2xl p-4 text-left active:scale-[0.99]"
      >
        <div className="flex w-full items-center justify-between">
          <span className="text-[0.76rem] font-semibold tracking-wide text-[#7DD3FC] uppercase">
            Nutrition
          </span>
          <ChevronRight className="h-3.5 w-3.5 text-[#7DD3FC]/60" />
        </div>

        <div className="flex flex-1 items-center justify-center py-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              haptics.tap();
              setShowRemaining((v) => !v);
            }}
            aria-label="Toggle remaining or consumed calories"
            className="rounded-full active:scale-95"
          >
            <RingGauge
              value={totals.calories}
              max={targets.calories}
              size={86}
              strokeWidth={7}
              color={accents.calories}
              centerTop={ringTop}
              centerBottom={ringSub}
            />
          </button>
        </div>

        <div className="tabular flex items-center justify-between border-t border-white/[0.06] pt-2 text-[0.7rem] font-medium text-zinc-400">
          <span style={{ color: accents.protein }}>P {Math.round(totals.protein)}</span>
          <span style={{ color: accents.carbs }}>C {Math.round(totals.carbs)}</span>
          <span style={{ color: accents.fat }}>F {Math.round(totals.fat)}</span>
        </div>
      </div>
    );
  }

  // 2×1 Wide Nutrition hero tile (entire card clickable except inner ring toggle)
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => {
        haptics.tap();
        onOpenNutrients();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenNutrients();
        }
      }}
      className="card-nutrition flex h-full w-full cursor-pointer flex-col justify-between rounded-2xl p-4 text-left active:scale-[0.99]"
    >
      <div className="flex w-full items-center justify-between">
        <span className="text-[0.76rem] font-semibold tracking-wide text-[#7DD3FC] uppercase">
          Nutrition
        </span>
        <ChevronRight className="h-3.5 w-3.5 text-[#7DD3FC]/60" />
      </div>

      <div className="mt-3 flex items-center gap-4">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            haptics.tap();
            setShowRemaining((v) => !v);
          }}
          aria-label="Toggle remaining or consumed calories"
          className="shrink-0 rounded-full active:scale-95"
        >
          <RingGauge
            value={totals.calories}
            max={targets.calories}
            size={104}
            strokeWidth={8}
            color={accents.calories}
            centerTop={ringTop}
            centerBottom={ringSub}
          />
        </button>

        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex items-baseline justify-between border-b border-white/[0.06] pb-1.5">
            <span className="text-[0.76rem] text-zinc-400">Target</span>
            <span className="tabular text-xs font-semibold text-zinc-200">
              {totals.calories.toLocaleString()}
              <span className="font-normal text-zinc-400">
                {' '}
                / {targets.calories.toLocaleString()} kcal
              </span>
            </span>
          </div>
          {selectedBars.map((key) => {
            const spec = resolveBarSpec(key);
            return (
              <MacroBar
                key={key}
                label={spec.label}
                value={spec.value}
                target={spec.target}
                unit={spec.unit}
                color={spec.color}
                compact
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

function WeightTrendWidget({ onClick }: { onClick: () => void }) {
  const { profile, weightEntries } = useAppStore();
  const unit = profile.weightUnit ?? 'kg';
  const trend = computeWeightTrend(weightEntries);
  const latest = trend[trend.length - 1];
  const recent = trend.slice(-14);

  return (
    <button
      type="button"
      onClick={onClick}
      className="card-weight flex h-full w-full flex-col justify-between rounded-2xl p-4 text-left active:scale-[0.98]"
    >
      <div className="flex items-center justify-between">
        <span className="text-[0.76rem] font-semibold tracking-wide text-[#DDD6FE] uppercase">
          Weight
        </span>
        <Scale className="h-4 w-4 text-[#C4B5FD]" />
      </div>

      <div>
        <div className="tabular text-2xl font-semibold tracking-tight text-white">
          {latest ? formatWeightValue(latest.trendKg, unit) : '—'}
          <span className="ml-1 text-xs font-normal text-zinc-500">{unit}</span>
        </div>
        <p className="tabular mt-0.5 text-[0.76rem] text-zinc-500">
          {latest ? `Scale ${formatWeightValue(latest.scaleKg, unit)} ${unit}` : 'No entries'}
        </p>
      </div>

      <Sparkline
        values={recent.map((p) => p.trendKg)}
        secondaryValues={recent.map((p) => p.scaleKg)}
        stroke={APP_CONFIG.theme.accents.weightTrend}
        secondaryStroke={APP_CONFIG.theme.accents.weightScale}
        height={38}
      />
    </button>
  );
}

function TdeeSummaryWidget({ onClick }: { onClick: () => void }) {
  const { profile, weightEntries, foodLogs } = useAppStore();
  const smart = computeSmartTdee(profile, weightEntries, foodLogs);

  const primaryKcal = smart?.tdee ?? null;
  const sourceLabel = smart
    ? smart.mode === 'observed'
      ? `${smart.adaptive.windowDays}d trend`
      : smart.mode === 'blended'
        ? `${smart.adaptive.loggedCalorieDays}d logged`
        : null
    : 'No weight';

  return (
    <button
      type="button"
      onClick={onClick}
      className="card-expenditure flex h-full w-full flex-col justify-between rounded-2xl p-4 text-left active:scale-[0.98]"
    >
      <div className="flex items-center justify-between">
        <span className="text-[0.76rem] font-semibold tracking-wide text-[#FED7AA] uppercase">
          Expenditure
        </span>
        <Flame className="h-4 w-4 text-[#FF9457]" />
      </div>

      <div>
        <div className="tabular text-2xl font-semibold tracking-tight text-white">
          {primaryKcal ? primaryKcal.toLocaleString() : '—'}
          <span className="ml-1 text-xs font-normal text-zinc-500">kcal</span>
        </div>
        {sourceLabel && (
          <p className="mt-0.5 truncate text-[0.76rem] text-zinc-500">{sourceLabel}</p>
        )}
      </div>

      {smart ? (
        <div className="space-y-1.5">
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div style={{ width: `${(smart.breakdown.bmr / smart.breakdown.total) * 100}%` }} className="bg-[#7C6CF6]" />
            <div style={{ width: `${(smart.breakdown.neat / smart.breakdown.total) * 100}%` }} className="bg-[#2DD4BF]" />
            <div style={{ width: `${(smart.breakdown.eat / smart.breakdown.total) * 100}%` }} className="bg-[#FF8A3D]" />
            <div style={{ width: `${(smart.breakdown.tef / smart.breakdown.total) * 100}%` }} className="bg-[#FBBF24]" />
          </div>
          <div className="tabular flex items-center justify-between text-[0.7rem] text-zinc-500">
            <span>BMR {smart.breakdown.bmr}</span>
            <span>NEAT {smart.breakdown.neat}</span>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between border-t border-white/[0.06] pt-2 text-[0.76rem] text-zinc-500">
          <span>Open Body</span>
          <ChevronRight className="h-3.5 w-3.5 text-zinc-600" />
        </div>
      )}
    </button>
  );
}

function QuickActionsWidget({
  onOpenBarcode,
  onOpenSearch,
  onOpenQuickAdd,
  onOpenCustomFood,
  onOpenWeighIn,
}: {
  onOpenBarcode: () => void;
  onOpenSearch: () => void;
  onOpenQuickAdd: () => void;
  onOpenCustomFood: () => void;
  onOpenWeighIn: () => void;
}) {
  const { profile } = useAppStore();
  const actions: QuickActionId[] = profile.pinnedQuickActions?.length
    ? profile.pinnedQuickActions
    : DEFAULT_QUICK_ACTIONS;
  const layout = profile.quickActionsLayout ?? 'row';
  const isTall = layout === 'grid';

  const map: Record<
    QuickActionId,
    { label: string; icon: typeof ScanBarcode; bg: string; iconCls: string; onClick: () => void }
  > = {
    barcode: {
      label: 'Scan',
      icon: ScanBarcode,
      bg: 'bg-[#201E30] hover:bg-[#27243A]',
      iconCls: 'text-[#C4B5FD]',
      onClick: onOpenBarcode,
    },
    search: {
      label: 'Search',
      icon: Plus,
      bg: 'bg-[#19232F] hover:bg-[#1F2C3B]',
      iconCls: 'text-[#7DD3FC]',
      onClick: onOpenSearch,
    },
    quick_add: {
      label: 'Quick Add',
      icon: Zap,
      bg: 'bg-[#252119] hover:bg-[#2E291F]',
      iconCls: 'text-[#FCD34D]',
      onClick: onOpenQuickAdd,
    },
    custom_food: {
      label: 'New Food',
      icon: PlusCircle,
      bg: 'bg-[#19232F] hover:bg-[#1F2C3B]',
      iconCls: 'text-[#38BDF8]',
      onClick: onOpenCustomFood,
    },
    weigh_in: {
      label: 'Weigh-in',
      icon: Scale,
      bg: 'bg-[#1F1C2E] hover:bg-[#262238]',
      iconCls: 'text-[#A78BFA]',
      onClick: onOpenWeighIn,
    },
  };

  const colsCls =
    isTall && actions.length >= 2
      ? 'grid-cols-2'
      : actions.length === 1
        ? 'grid-cols-1'
        : actions.length === 2
          ? 'grid-cols-2'
          : actions.length === 4
            ? 'grid-cols-4'
            : 'grid-cols-3';

  return (
    <div
      className={`grid gap-2.5 ${colsCls} ${
        isTall ? 'h-full auto-rows-fr' : 'h-[82px]'
      }`}
    >
      {actions.map((id, idx) => {
        const cfg = map[id];
        if (!cfg) return null;
        const Icon = cfg.icon;
        const spanTwo = isTall && actions.length === 3 && idx === 2;
        const largeTile = isTall && actions.length <= 2;
        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              haptics.tap();
              cfg.onClick();
            }}
            className={`flex h-full flex-col items-center justify-center gap-1.5 rounded-2xl font-semibold text-white shadow-[0_8px_20px_rgba(0,0,0,0.3)] active:scale-95 ${
              largeTile ? 'text-[0.84rem]' : 'text-xs'
            } ${cfg.bg} ${spanTwo ? 'col-span-2' : ''}`}
          >
            <Icon className={`${largeTile ? 'h-6 w-6' : 'h-5 w-5'} ${cfg.iconCls}`} />
            <span className="truncate">{cfg.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function RecentLogWidget({ onClick }: { onClick: () => void }) {
  const { foodLogs, selectedDate, profile } = useAppStore();
  const accents = APP_CONFIG.theme.accents;
  const limit = profile.todaysLogLimit ?? 3;
  const showMacros = profile.todaysLogShowMacros ?? false;
  const allDayLogs = foodLogs.filter((l) => l.date === selectedDate);
  const dayLogs = limit > 0 ? allDayLogs.slice(0, limit) : allDayLogs;

  return (
    <button
      type="button"
      onClick={onClick}
      className="surface-card flex h-full w-full flex-col justify-between rounded-2xl p-4 text-left active:scale-[0.99]"
    >
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[0.76rem] font-semibold tracking-wide text-zinc-400 uppercase">
          <Clock className="h-3.5 w-3.5 text-zinc-500" />
          Today&apos;s Log
        </span>
        <ChevronRight className="h-3.5 w-3.5 text-zinc-600" />
      </div>
      {dayLogs.length === 0 ? (
        <p className="mt-2 text-xs text-zinc-500">No food logged</p>
      ) : (
        <div className="mt-2 divide-y divide-white/[0.05]">
          {dayLogs.map((e) => (
            <div key={e.id} className="py-1.5">
              <div className="flex items-center justify-between text-xs">
                <span dir="auto" className="truncate text-zinc-200">
                  {e.foodName}
                </span>
                <span className="tabular ml-2 shrink-0 text-zinc-400">{e.nutrients.calories}</span>
              </div>
              {showMacros && (
                <div className="tabular mt-0.5 flex items-center gap-2 text-[0.7rem] text-zinc-400">
                  <span>
                    <span style={{ color: `${accents.protein}b3` }} className="mr-0.5">
                      P
                    </span>
                    {e.nutrients.protein}
                  </span>
                  <span>
                    <span style={{ color: `${accents.carbs}b3` }} className="mr-0.5">
                      C
                    </span>
                    {e.nutrients.carbs}
                  </span>
                  <span>
                    <span style={{ color: `${accents.fat}b3` }} className="mr-0.5">
                      F
                    </span>
                    {e.nutrients.fat}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </button>
  );
}

function MicronutrientsWidget({
  onOpenNutrients,
}: {
  onOpenNutrients: (focusKey?: TrackableNutrientKey) => void;
}) {
  const { foodLogs, selectedDate, profile } = useAppStore();
  const totals = sumLogEntries(foodLogs.filter((l) => l.date === selectedDate));

  const keys = profile.pinnedHomeNutrients ?? DEFAULT_HOME_NUTRIENTS;

  const items = keys
    .map((key) => NUTRIENT_META_BY_KEY[key])
    .filter(Boolean)
    .map((meta) => ({
      key: meta.key,
      label: meta.shortLabel,
      val: `${totals[meta.key] ?? 0}${meta.unit}`,
    }));

  const gridCols =
    items.length <= 2 ? 'grid-cols-2' : items.length === 3 ? 'grid-cols-3' : 'grid-cols-4';

  return (
    <div className="surface-card flex h-full w-full flex-col justify-between rounded-2xl p-4">
      <button
        type="button"
        onClick={() => onOpenNutrients()}
        className="flex w-full items-center justify-between text-left"
      >
        <span className="text-[0.76rem] font-semibold tracking-wide text-zinc-400 uppercase">
          Nutrients
        </span>
        <ChevronRight className="h-3.5 w-3.5 text-zinc-600" />
      </button>

      {items.length === 0 ? (
        <p className="mt-2.5 text-xs text-zinc-500">No pinned nutrients</p>
      ) : (
        <div className={`mt-2.5 grid w-full ${gridCols} gap-1.5`}>
          {items.map((it) => (
            <button
              key={it.key}
              type="button"
              onClick={() => {
                haptics.tap();
                onOpenNutrients(it.key);
              }}
              className="rounded-xl bg-white/[0.04] px-2 py-2 text-left active:scale-95 hover:bg-white/[0.08]"
            >
              <div className="truncate text-[0.65rem] text-zinc-400">{it.label}</div>
              <div className="tabular truncate text-xs font-semibold text-white">{it.val}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export const WIDGET_REGISTRY: Record<DashboardWidgetId, WidgetDefinition> = {
  calories_macros: {
    id: 'calories_macros',
    title: 'Nutrition',
    allowedSpans: [2, 1],
    render: (h, span) => (
      <CaloriesMacrosWidget onOpenNutrients={h.onOpenNutrients} colSpan={span} />
    ),
  },
  weight_trend: {
    id: 'weight_trend',
    title: 'Weight',
    allowedSpans: [1, 2],
    render: (h) => <WeightTrendWidget onClick={() => h.onNavigateTab('body')} />,
  },
  tdee_summary: {
    id: 'tdee_summary',
    title: 'Expenditure',
    allowedSpans: [1, 2],
    render: (h) => <TdeeSummaryWidget onClick={() => h.onNavigateTab('body')} />,
  },
  quick_actions: {
    id: 'quick_actions',
    title: 'Quick Actions',
    allowedSpans: [2],
    render: (h) => (
      <QuickActionsWidget
        onOpenBarcode={h.onOpenBarcode}
        onOpenSearch={h.onOpenSearch}
        onOpenQuickAdd={h.onOpenQuickAdd}
        onOpenCustomFood={h.onOpenCustomFood}
        onOpenWeighIn={h.onOpenWeighIn}
      />
    ),
  },
  recent_log: {
    id: 'recent_log',
    title: "Today's Log",
    allowedSpans: [2, 1],
    render: (h) => <RecentLogWidget onClick={() => h.onNavigateTab('log')} />,
  },
  micronutrients: {
    id: 'micronutrients',
    title: 'Nutrients',
    allowedSpans: [2],
    render: (h) => <MicronutrientsWidget onOpenNutrients={h.onOpenNutrients} />,
  },
};
