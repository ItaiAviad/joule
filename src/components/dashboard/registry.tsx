import { useState, type ReactNode } from 'react';
import { ChevronRight, Clock, Flame, Plus, Scale, ScanBarcode, Zap } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { useAppStore } from '@/store/useAppStore';
import { sumLogEntries } from '@/core/nutrition';
import { computeAdaptiveTdee, computeFormulaTdee, computeWeightTrend } from '@/core/tdee';
import { MacroBar } from '@/components/ui/MacroBar';
import { RingGauge } from '@/components/ui/RingGauge';
import { Sparkline } from '@/components/ui/Sparkline';
import type { DashboardWidgetId, NavTabId } from '@/types/dashboard';

export interface WidgetActionHandlers {
  onOpenSearch: () => void;
  onOpenBarcode: () => void;
  onOpenQuickAdd: () => void;
  onOpenNutrients: () => void;
  onNavigateTab: (tab: NavTabId) => void;
}

export interface WidgetDefinition {
  id: DashboardWidgetId;
  title: string;
  description: string;
  allowedSizes: Array<{ colSpan: 1 | 2 | 4; rowSpan: 1 | 2; label: string }>;
  render: (handlers: WidgetActionHandlers, compact?: boolean) => ReactNode;
}

function CaloriesMacrosWidget({
  onOpenNutrients,
  compact,
}: {
  onOpenNutrients: () => void;
  compact?: boolean;
}) {
  const { foodLogs, selectedDate, targets } = useAppStore();
  const [showRemaining, setShowRemaining] = useState(true);

  const dayLogs = foodLogs.filter((l) => l.date === selectedDate);
  const totals = sumLogEntries(dayLogs);
  const remaining = targets.calories - totals.calories;
  const accents = APP_CONFIG.theme.accents;

  if (compact) {
    return (
      <button
        type="button"
        onClick={onOpenNutrients}
        className="surface-card flex h-full w-full items-center justify-between gap-2 rounded-2xl p-3 text-left transition duration-100 active:scale-[0.98]"
      >
        <div className="min-w-0">
          <span className="text-[11px] font-medium text-zinc-400">Calories</span>
          <div className="tabular mt-0.5 text-lg font-semibold text-white">
            {totals.calories.toLocaleString()}
          </div>
          <div className="tabular text-[10px] text-zinc-500">
            {remaining >= 0 ? `${remaining} left` : `${Math.abs(remaining)} over`}
          </div>
        </div>
        <RingGauge
          value={totals.calories}
          max={targets.calories}
          size={48}
          strokeWidth={5}
          color={accents.calories}
        />
      </button>
    );
  }

  const ringTop = showRemaining
    ? Math.abs(remaining).toLocaleString()
    : totals.calories.toLocaleString();
  const ringSub = showRemaining ? (remaining >= 0 ? 'left' : 'over') : 'consumed';

  return (
    <div className="surface-card flex h-full w-full flex-col justify-between rounded-2xl p-4">
      {/* Header row */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onOpenNutrients}
          className="flex items-center gap-1 text-[11px] font-semibold tracking-wide text-zinc-400 uppercase hover:text-zinc-200"
        >
          <span>Nutrition</span>
          <ChevronRight className="h-3.5 w-3.5 text-zinc-600" />
        </button>

        <button
          type="button"
          onClick={() => setShowRemaining((v) => !v)}
          className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-zinc-400 transition duration-100 hover:text-zinc-200"
        >
          {showRemaining ? 'Remaining' : 'Consumed'}
        </button>
      </div>

      {/* MacroFactor-style Ring + Macro Stack */}
      <div
        role="button"
        tabIndex={0}
        onClick={onOpenNutrients}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') onOpenNutrients();
        }}
        className="mt-3 flex cursor-pointer items-center gap-4"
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

        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex items-baseline justify-between border-b border-white/[0.06] pb-1.5">
            <span className="text-[11px] text-zinc-500">Target</span>
            <span className="tabular text-xs font-semibold text-zinc-200">
              {totals.calories.toLocaleString()}
              <span className="font-normal text-zinc-500">
                {' '}
                / {targets.calories.toLocaleString()} kcal
              </span>
            </span>
          </div>
          <MacroBar label="Protein" value={totals.protein} target={targets.protein} color={accents.protein} compact />
          <MacroBar label="Carbs" value={totals.carbs} target={targets.carbs} color={accents.carbs} compact />
          <MacroBar label="Fat" value={totals.fat} target={targets.fat} color={accents.fat} compact />
          <MacroBar label="Fiber" value={totals.fiber} target={targets.fiber} color={accents.fiber} compact />
        </div>
      </div>
    </div>
  );
}

function WeightTrendWidget({ onClick }: { onClick: () => void }) {
  const { weightEntries } = useAppStore();
  const trend = computeWeightTrend(weightEntries);
  const latest = trend[trend.length - 1];
  const recent = trend.slice(-14);

  return (
    <button
      type="button"
      onClick={onClick}
      className="surface-card flex h-full w-full flex-col justify-between rounded-2xl p-3.5 text-left transition duration-100 active:scale-[0.98]"
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">
          Weight
        </span>
        <Scale className="h-3.5 w-3.5 text-sky-400" />
      </div>

      <div className="mt-1.5">
        <div className="tabular text-xl font-semibold tracking-tight text-white">
          {latest ? latest.trendKg.toFixed(1) : '—'}
          <span className="ml-1 text-[11px] font-normal text-zinc-500">kg</span>
        </div>
        <p className="tabular text-[10px] text-zinc-500">
          {latest ? `Scale ${latest.scaleKg.toFixed(1)} kg` : 'Tap to weigh in'}
        </p>
      </div>

      <div className="mt-2">
        <Sparkline
          values={recent.map((p) => p.trendKg)}
          secondaryValues={recent.map((p) => p.scaleKg)}
          stroke={APP_CONFIG.theme.accents.weightTrend}
          secondaryStroke={APP_CONFIG.theme.accents.weightScale}
          height={32}
        />
      </div>
    </button>
  );
}

function TdeeSummaryWidget({ onClick }: { onClick: () => void }) {
  const { profile, weightEntries, foodLogs } = useAppStore();
  const trend = computeWeightTrend(weightEntries);
  const latestKg = trend[trend.length - 1]?.scaleKg;
  const formula = computeFormulaTdee(profile, latestKg);
  const adaptive = computeAdaptiveTdee(weightEntries, foodLogs);

  const primaryKcal = adaptive.estimatedTdee ?? formula?.total ?? null;
  const sourceLabel = adaptive.estimatedTdee
    ? `Observed · ${adaptive.windowDays}d`
    : formula
      ? `Formula · ${formula.formulaUsed === 'katch' ? 'Katch' : 'Mifflin'}`
      : 'Open Body';

  return (
    <button
      type="button"
      onClick={onClick}
      className="surface-card flex h-full w-full flex-col justify-between rounded-2xl p-3.5 text-left transition duration-100 active:scale-[0.98]"
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">
          Expenditure
        </span>
        <Flame className="h-3.5 w-3.5 text-rose-400" />
      </div>

      <div className="mt-1.5">
        <div className="tabular text-xl font-semibold tracking-tight text-white">
          {primaryKcal ? primaryKcal.toLocaleString() : '—'}
          <span className="ml-1 text-[11px] font-normal text-zinc-500">kcal</span>
        </div>
        <p className="truncate text-[10px] text-zinc-500">{sourceLabel}</p>
      </div>

      <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-1.5 text-[10px] text-zinc-400">
        <span className="tabular">{formula ? `BMR ${formula.bmr}` : 'Inspect TDEE'}</span>
        <ChevronRight className="h-3 w-3 text-zinc-600" />
      </div>
    </button>
  );
}

function QuickActionsWidget({
  onOpenBarcode,
  onOpenSearch,
  onOpenQuickAdd,
}: {
  onOpenBarcode: () => void;
  onOpenSearch: () => void;
  onOpenQuickAdd: () => void;
}) {
  return (
    <div className="surface-card grid h-full grid-cols-3 divide-x divide-white/[0.06] rounded-2xl">
      <button
        type="button"
        onClick={onOpenBarcode}
        className="flex flex-col items-center justify-center gap-1 py-3 text-[11px] font-medium text-zinc-200 transition duration-100 active:bg-white/[0.04]"
      >
        <ScanBarcode className="h-4 w-4 text-white" />
        <span>Scan</span>
      </button>
      <button
        type="button"
        onClick={onOpenSearch}
        className="flex flex-col items-center justify-center gap-1 py-3 text-[11px] font-medium text-zinc-200 transition duration-100 active:bg-white/[0.04]"
      >
        <Plus className="h-4 w-4 text-[#5B8DEF]" />
        <span>Search</span>
      </button>
      <button
        type="button"
        onClick={onOpenQuickAdd}
        className="flex flex-col items-center justify-center gap-1 py-3 text-[11px] font-medium text-zinc-200 transition duration-100 active:bg-white/[0.04]"
      >
        <Zap className="h-4 w-4 text-amber-400" />
        <span>Quick Add</span>
      </button>
    </div>
  );
}

function RecentLogWidget({ onClick }: { onClick: () => void }) {
  const { foodLogs, selectedDate } = useAppStore();
  const dayLogs = foodLogs.filter((l) => l.date === selectedDate).slice(0, 3);

  return (
    <button
      type="button"
      onClick={onClick}
      className="surface-card flex h-full w-full flex-col justify-between rounded-2xl p-3.5 text-left transition duration-100 active:scale-[0.99]"
    >
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">
          <Clock className="h-3.5 w-3.5 text-zinc-500" />
          Today&apos;s Log
        </span>
        <ChevronRight className="h-3.5 w-3.5 text-zinc-600" />
      </div>
      {dayLogs.length === 0 ? (
        <p className="mt-2 text-xs text-zinc-500">Nothing logged yet — tap to open timeline</p>
      ) : (
        <div className="mt-2 divide-y divide-white/[0.05]">
          {dayLogs.map((e) => (
            <div key={e.id} className="flex items-center justify-between py-1 text-xs">
              <span dir="auto" className="truncate text-zinc-200">
                {e.foodName}
              </span>
              <span className="tabular ml-2 shrink-0 text-zinc-400">{e.nutrients.calories}</span>
            </div>
          ))}
        </div>
      )}
    </button>
  );
}

function MicronutrientsWidget({ onClick }: { onClick: () => void }) {
  const { foodLogs, selectedDate } = useAppStore();
  const totals = sumLogEntries(foodLogs.filter((l) => l.date === selectedDate));

  const items = [
    { label: 'Sugar', val: `${totals.sugar ?? 0}g` },
    { label: 'Sat Fat', val: `${totals.saturatedFat ?? 0}g` },
    { label: 'Sodium', val: `${totals.sodium ?? 0}mg` },
    { label: 'Caffeine', val: `${totals.caffeine ?? 0}mg` },
  ];

  return (
    <button
      type="button"
      onClick={onClick}
      className="surface-card flex h-full w-full flex-col justify-between rounded-2xl p-3.5 text-left transition duration-100 active:scale-[0.99]"
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">
          Nutrients
        </span>
        <ChevronRight className="h-3.5 w-3.5 text-zinc-600" />
      </div>
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {items.map((it) => (
          <div key={it.label} className="rounded-lg bg-white/[0.03] px-2 py-1.5">
            <div className="text-[9px] text-zinc-500">{it.label}</div>
            <div className="tabular text-[11px] font-semibold text-zinc-200">{it.val}</div>
          </div>
        ))}
      </div>
    </button>
  );
}

export const WIDGET_REGISTRY: Record<DashboardWidgetId, WidgetDefinition> = {
  calories_macros: {
    id: 'calories_macros',
    title: 'Nutrition',
    description: 'Calorie ring, P/C/F, Fiber + tap for all nutrients',
    allowedSizes: [
      { colSpan: 4, rowSpan: 2, label: '4×2' },
      { colSpan: 4, rowSpan: 1, label: '4×1' },
      { colSpan: 2, rowSpan: 1, label: '2×1' },
    ],
    render: (h, compact) => (
      <CaloriesMacrosWidget onOpenNutrients={h.onOpenNutrients} compact={compact} />
    ),
  },
  weight_trend: {
    id: 'weight_trend',
    title: 'Weight',
    description: 'Scale vs. EWMA trend sparkline',
    allowedSizes: [
      { colSpan: 2, rowSpan: 1, label: '2×1' },
      { colSpan: 4, rowSpan: 1, label: '4×1' },
    ],
    render: (h) => <WeightTrendWidget onClick={() => h.onNavigateTab('body')} />,
  },
  tdee_summary: {
    id: 'tdee_summary',
    title: 'Expenditure',
    description: 'Adaptive & Formula TDEE',
    allowedSizes: [
      { colSpan: 2, rowSpan: 1, label: '2×1' },
      { colSpan: 4, rowSpan: 1, label: '4×1' },
    ],
    render: (h) => <TdeeSummaryWidget onClick={() => h.onNavigateTab('body')} />,
  },
  quick_actions: {
    id: 'quick_actions',
    title: 'Quick Actions',
    description: 'Barcode, Search, Quick Add',
    allowedSizes: [{ colSpan: 4, rowSpan: 1, label: '4×1' }],
    render: (h) => (
      <QuickActionsWidget
        onOpenBarcode={h.onOpenBarcode}
        onOpenSearch={h.onOpenSearch}
        onOpenQuickAdd={h.onOpenQuickAdd}
      />
    ),
  },
  recent_log: {
    id: 'recent_log',
    title: "Today's Log",
    description: 'Latest logged foods snapshot',
    allowedSizes: [
      { colSpan: 4, rowSpan: 1, label: '4×1' },
      { colSpan: 2, rowSpan: 1, label: '2×1' },
    ],
    render: (h) => <RecentLogWidget onClick={() => h.onNavigateTab('log')} />,
  },
  micronutrients: {
    id: 'micronutrients',
    title: 'Nutrients',
    description: 'Sugar, Sat Fat, Sodium, Caffeine',
    allowedSizes: [{ colSpan: 4, rowSpan: 1, label: '4×1' }],
    render: (h) => <MicronutrientsWidget onClick={h.onOpenNutrients} />,
  },
};
