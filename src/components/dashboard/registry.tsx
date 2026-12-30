import type { ReactNode } from 'react';
import { Flame, Scale, ScanBarcode, Plus, Zap, SlidersHorizontal } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { useAppStore } from '@/store/useAppStore';
import { sumLogEntries } from '@/core/nutrition';
import { computeAdaptiveTdee, computeFormulaTdee, computeWeightTrend } from '@/core/tdee';
import { MacroBar } from '@/components/ui/MacroBar';
import { Sparkline } from '@/components/ui/Sparkline';
import type { DashboardWidgetId } from '@/types/dashboard';

export interface WidgetActionHandlers {
  onOpenSearch: () => void;
  onOpenBarcode: () => void;
  onOpenQuickAdd: () => void;
  onNavigateTab: (tab: 'dashboard' | 'log' | 'recipes' | 'body' | 'settings') => void;
}

export interface WidgetDefinition {
  id: DashboardWidgetId;
  title: string;
  description: string;
  render: (handlers: WidgetActionHandlers) => ReactNode;
}

function CaloriesMacrosWidget({ onOpenSearch }: { onOpenSearch: () => void }) {
  const { foodLogs, selectedDate, targets } = useAppStore();
  const dayLogs = foodLogs.filter((l) => l.date === selectedDate);
  const totals = sumLogEntries(dayLogs);
  const remaining = targets.calories - totals.calories;
  const pct = Math.min(100, Math.round((totals.calories / Math.max(1, targets.calories)) * 100));
  const accents = APP_CONFIG.theme.accents;

  return (
    <div className="surface-card rounded-3xl p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
            Energy Intake
          </p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="tabular text-4xl font-semibold tracking-tight text-white">
              {totals.calories.toLocaleString()}
            </span>
            <span className="tabular text-sm text-zinc-500">
              / {targets.calories.toLocaleString()} kcal
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSearch}
          className="flex flex-col items-end rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-right transition active:scale-95"
        >
          <span className="text-[10px] font-medium tracking-wider text-zinc-500 uppercase">
            {remaining >= 0 ? 'Remaining' : 'Over'}
          </span>
          <span
            className={`tabular text-base font-semibold ${
              remaining >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {Math.abs(remaining).toLocaleString()}
          </span>
        </button>
      </div>

      {/* Main calorie progress rail */}
      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
        <div
          className="h-full rounded-full transition-[width] duration-300 ease-out"
          style={{
            width: `${pct}%`,
            backgroundColor: remaining < 0 ? '#F43F5E' : accents.calories,
          }}
        />
      </div>

      {/* Macros + Fiber */}
      <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3.5">
        <MacroBar label="Protein" value={totals.protein} target={targets.protein} color={accents.protein} />
        <MacroBar label="Carbs" value={totals.carbs} target={targets.carbs} color={accents.carbs} />
        <MacroBar label="Fat" value={totals.fat} target={targets.fat} color={accents.fat} />
        <MacroBar label="Fiber" value={totals.fiber} target={targets.fiber} color={accents.fiber} />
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
      className="surface-card flex h-full w-full flex-col justify-between rounded-3xl p-4 text-left transition active:scale-[0.98]"
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
          Trend Weight
        </span>
        <Scale className="h-4 w-4 text-teal-400" />
      </div>

      <div className="mt-2">
        <div className="tabular text-2xl font-semibold tracking-tight text-white">
          {latest ? `${latest.trendKg.toFixed(1)}` : '—'}
          <span className="ml-1 text-xs font-normal text-zinc-500">kg</span>
        </div>
        <p className="tabular mt-0.5 text-[11px] text-zinc-400">
          {latest ? `Scale ${latest.scaleKg.toFixed(1)} kg` : 'Tap to log weight'}
        </p>
      </div>

      <div className="mt-3">
        <Sparkline
          values={recent.map((p) => p.trendKg)}
          secondaryValues={recent.map((p) => p.scaleKg)}
          stroke={APP_CONFIG.theme.accents.weightTrend}
          secondaryStroke={APP_CONFIG.theme.accents.weightScale}
          height={42}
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
    ? `Observed (${adaptive.windowDays}d)`
    : formula
      ? `Formula (${formula.formulaUsed === 'katch' ? 'Katch' : 'Mifflin'})`
      : 'Add weight in Body';

  return (
    <button
      type="button"
      onClick={onClick}
      className="surface-card flex h-full w-full flex-col justify-between rounded-3xl p-4 text-left transition active:scale-[0.98]"
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
          Expenditure
        </span>
        <Flame className="h-4 w-4 text-violet-400" />
      </div>

      <div className="mt-2">
        <div className="tabular text-2xl font-semibold tracking-tight text-white">
          {primaryKcal ? primaryKcal.toLocaleString() : '—'}
          <span className="ml-1 text-xs font-normal text-zinc-500">kcal</span>
        </div>
        <p className="mt-0.5 truncate text-[11px] text-zinc-400">{sourceLabel}</p>
      </div>

      <div className="mt-3 flex items-center justify-between rounded-xl bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-zinc-400">
        <span>{formula ? `BMR ${formula.bmr}` : 'TDEE Breakdown'}</span>
        <span className="text-violet-400">Inspect →</span>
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
    <div className="grid grid-cols-3 gap-2.5">
      <button
        type="button"
        onClick={onOpenBarcode}
        className="surface-card flex flex-col items-center justify-center gap-1.5 rounded-2xl py-3.5 text-xs font-medium text-zinc-200 transition active:scale-95 hover:border-white/20"
      >
        <ScanBarcode className="h-5 w-5 text-emerald-400" />
        <span>Scan 729</span>
      </button>
      <button
        type="button"
        onClick={onOpenSearch}
        className="surface-card flex flex-col items-center justify-center gap-1.5 rounded-2xl py-3.5 text-xs font-medium text-zinc-200 transition active:scale-95 hover:border-white/20"
      >
        <Plus className="h-5 w-5 text-sky-400" />
        <span>Log Food</span>
      </button>
      <button
        type="button"
        onClick={onOpenQuickAdd}
        className="surface-card flex flex-col items-center justify-center gap-1.5 rounded-2xl py-3.5 text-xs font-medium text-zinc-200 transition active:scale-95 hover:border-white/20"
      >
        <Zap className="h-5 w-5 text-amber-400" />
        <span>Quick Macros</span>
      </button>
    </div>
  );
}

function MicronutrientsWidget() {
  const { foodLogs, selectedDate } = useAppStore();
  const totals = sumLogEntries(foodLogs.filter((l) => l.date === selectedDate));

  const items = [
    { label: 'Sugar', val: `${totals.sugar ?? 0}g` },
    { label: 'Sat Fat', val: `${totals.saturatedFat ?? 0}g` },
    { label: 'Sodium', val: `${totals.sodium ?? 0}mg` },
    { label: 'Potassium', val: `${totals.potassium ?? 0}mg` },
    { label: 'Calcium', val: `${totals.calcium ?? 0}mg` },
    { label: 'Caffeine', val: `${totals.caffeine ?? 0}mg` },
  ];

  return (
    <div className="surface-card rounded-3xl p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
          Micronutrients
        </span>
        <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-500" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {items.map((it) => (
          <div key={it.label} className="rounded-xl bg-white/[0.03] px-2.5 py-2">
            <div className="text-[10px] text-zinc-500">{it.label}</div>
            <div className="tabular mt-0.5 text-xs font-semibold text-zinc-200">{it.val}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export const WIDGET_REGISTRY: Record<DashboardWidgetId, WidgetDefinition> = {
  calories_macros: {
    id: 'calories_macros',
    title: 'Calories & Macros',
    description: 'Energy intake, Protein, Carbs, Fat, and Fiber',
    render: (h) => <CaloriesMacrosWidget onOpenSearch={h.onOpenSearch} />,
  },
  weight_trend: {
    id: 'weight_trend',
    title: 'Weight Trend',
    description: 'EWMA trend vs. daily scale weight sparkline',
    render: (h) => <WeightTrendWidget onClick={() => h.onNavigateTab('body')} />,
  },
  tdee_summary: {
    id: 'tdee_summary',
    title: 'TDEE Expenditure',
    description: 'Adaptive observed & formula TDEE summary',
    render: (h) => <TdeeSummaryWidget onClick={() => h.onNavigateTab('body')} />,
  },
  quick_actions: {
    id: 'quick_actions',
    title: 'Quick Actions',
    description: '1-tap Barcode, Food Search, and Quick Macros',
    render: (h) => (
      <QuickActionsWidget
        onOpenBarcode={h.onOpenBarcode}
        onOpenSearch={h.onOpenSearch}
        onOpenQuickAdd={h.onOpenQuickAdd}
      />
    ),
  },
  micronutrients: {
    id: 'micronutrients',
    title: 'Micronutrients',
    description: 'Sugar, Sat Fat, Sodium, Potassium, Calcium, Caffeine',
    render: () => <MicronutrientsWidget />,
  },
};
