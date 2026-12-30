import { useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, Sliders } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { sumLogEntries } from '@/core/nutrition';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { MacroBar } from '@/components/ui/MacroBar';
import { RingGauge } from '@/components/ui/RingGauge';

interface NutrientsViewProps {
  onBack: () => void;
  onEditTargets: () => void;
}

export function NutrientsView({ onBack, onEditTargets }: NutrientsViewProps) {
  const { foodLogs, selectedDate, targets } = useAppStore();
  const [showAllMicros, setShowAllMicros] = useState(false);

  const dayLogs = foodLogs.filter((l) => l.date === selectedDate);
  const totals = sumLogEntries(dayLogs);
  const remaining = targets.calories - totals.calories;
  const accents = APP_CONFIG.theme.accents;

  const macroKcal = totals.protein * 4 + totals.carbs * 4 + totals.fat * 9;
  const pPct = macroKcal > 0 ? Math.round(((totals.protein * 4) / macroKcal) * 100) : 0;
  const cPct = macroKcal > 0 ? Math.round(((totals.carbs * 4) / macroKcal) * 100) : 0;
  const fPct = macroKcal > 0 ? Math.round(((totals.fat * 9) / macroKcal) * 100) : 0;

  const micros = [
    { label: 'Sugar', value: totals.sugar ?? 0, unit: 'g', primary: true },
    { label: 'Saturated Fat', value: totals.saturatedFat ?? 0, unit: 'g', primary: true },
    { label: 'Sodium', value: totals.sodium ?? 0, unit: 'mg', primary: true },
    { label: 'Caffeine', value: totals.caffeine ?? 0, unit: 'mg', primary: true },
    { label: 'Potassium', value: totals.potassium ?? 0, unit: 'mg', primary: false },
    { label: 'Calcium', value: totals.calcium ?? 0, unit: 'mg', primary: false },
    { label: 'Iron', value: totals.iron ?? 0, unit: 'mg', primary: false },
    { label: 'Vitamin C', value: totals.vitaminC ?? 0, unit: 'mg', primary: false },
  ];

  const visibleMicros = showAllMicros
    ? micros
    : micros.filter((m) => m.primary || m.value > 0);

  return (
    <div className="space-y-4">
      {/* Native full-page sub-header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onBack();
            }}
            aria-label="Back"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-[#161820] text-zinc-300 transition duration-100 active:scale-95 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-sm font-semibold text-white">Macros &amp; Nutrients</h1>
            <p className="tabular text-[11px] text-zinc-500">
              {selectedDate} · {dayLogs.length} items
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onEditTargets();
          }}
          className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#161820] px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition duration-100 active:scale-95 hover:text-white"
        >
          <Sliders className="h-3.5 w-3.5" />
          <span>Targets</span>
        </button>
      </div>

      {/* Energy & Macro Breakdown Card */}
      <div className="surface-card space-y-4 rounded-2xl p-4">
        <div className="flex items-center gap-4">
          <RingGauge
            value={totals.calories}
            max={targets.calories}
            size={92}
            strokeWidth={7}
            color={accents.calories}
            centerTop={totals.calories.toLocaleString()}
            centerBottom="kcal"
          />
          <div className="flex-1 space-y-1.5">
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-zinc-400">Target</span>
              <span className="tabular text-sm font-semibold text-white">
                {targets.calories.toLocaleString()} kcal
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-zinc-400">
                {remaining >= 0 ? 'Remaining' : 'Over'}
              </span>
              <span
                className={`tabular text-sm font-semibold ${
                  remaining >= 0 ? 'text-zinc-200' : 'text-rose-400'
                }`}
              >
                {Math.abs(remaining).toLocaleString()} kcal
              </span>
            </div>
            <div className="flex items-baseline justify-between pt-0.5">
              <span className="text-xs text-zinc-400">Split</span>
              <span className="tabular text-xs font-medium text-zinc-300">
                {pPct}% P · {cPct}% C · {fPct}% F
              </span>
            </div>
          </div>
        </div>

        {/* Macro proportion bar */}
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
          {macroKcal > 0 && (
            <>
              <div style={{ width: `${pPct}%`, backgroundColor: accents.protein }} />
              <div style={{ width: `${cPct}%`, backgroundColor: accents.carbs }} />
              <div style={{ width: `${fPct}%`, backgroundColor: accents.fat }} />
            </>
          )}
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          <MacroBar label="Protein" value={totals.protein} target={targets.protein} color={accents.protein} />
          <MacroBar label="Carbs" value={totals.carbs} target={targets.carbs} color={accents.carbs} />
          <MacroBar label="Fat" value={totals.fat} target={targets.fat} color={accents.fat} />
          <MacroBar label="Fiber" value={totals.fiber} target={targets.fiber} color={accents.fiber} />
        </div>
      </div>

      {/* Secondary Nutrients */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
            Nutrients
          </span>
          <button
            type="button"
            onClick={() => setShowAllMicros((v) => !v)}
            className="flex items-center gap-1 text-[11px] font-medium text-[#5B8DEF]"
          >
            <span>{showAllMicros ? 'Less' : 'Show all'}</span>
            {showAllMicros ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          {visibleMicros.map((m) => (
            <div key={m.label} className="flex items-center justify-between px-4 py-3">
              <span className="text-xs font-medium text-zinc-300">{m.label}</span>
              <span className="tabular text-xs font-semibold text-white">
                {m.value}
                <span className="ml-0.5 font-normal text-zinc-500">{m.unit}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
