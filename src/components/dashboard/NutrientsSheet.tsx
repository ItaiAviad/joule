import { useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Sliders } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { sumLogEntries } from '@/core/nutrition';
import { useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { MacroBar } from '@/components/ui/MacroBar';

interface NutrientsSheetProps {
  open: boolean;
  onClose: () => void;
  onLogFood: () => void;
  onEditTargets: () => void;
}

export function NutrientsSheet({
  open,
  onClose,
  onLogFood,
  onEditTargets,
}: NutrientsSheetProps) {
  const { foodLogs, selectedDate, targets } = useAppStore();
  const [showAllMicros, setShowAllMicros] = useState(false);

  const dayLogs = foodLogs.filter((l) => l.date === selectedDate);
  const totals = sumLogEntries(dayLogs);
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
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Macros & Nutrients"
      subtitle={`${selectedDate} · ${dayLogs.length} logged items`}
      headerRight={
        <button
          type="button"
          onClick={() => {
            onClose();
            onEditTargets();
          }}
          className="flex items-center gap-1 rounded-lg bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:text-white"
        >
          <Sliders className="h-3 w-3" />
          <span>Targets</span>
        </button>
      }
    >
      <div className="space-y-4">
        {/* Macro Split Bar */}
        <div className="surface-elevated space-y-3 rounded-2xl p-4">
          <div className="flex items-baseline justify-between">
            <div>
              <div className="tabular text-2xl font-semibold text-white">
                {totals.calories.toLocaleString()}
                <span className="ml-1.5 text-xs font-normal text-zinc-500">
                  / {targets.calories.toLocaleString()} kcal
                </span>
              </div>
            </div>
            <span className="tabular text-xs font-medium text-zinc-400">
              {pPct}% P · {cPct}% C · {fPct}% F
            </span>
          </div>

          <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
            {macroKcal > 0 && (
              <>
                <div style={{ width: `${pPct}%`, backgroundColor: accents.protein }} />
                <div style={{ width: `${cPct}%`, backgroundColor: accents.carbs }} />
                <div style={{ width: `${fPct}%`, backgroundColor: accents.fat }} />
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-3 pt-1">
            <MacroBar label="Protein" value={totals.protein} target={targets.protein} color={accents.protein} />
            <MacroBar label="Carbs" value={totals.carbs} target={targets.carbs} color={accents.carbs} />
            <MacroBar label="Fat" value={totals.fat} target={targets.fat} color={accents.fat} />
            <MacroBar label="Fiber" value={totals.fiber} target={targets.fiber} color={accents.fiber} />
          </div>
        </div>

        {/* Secondary Nutrients (collapsible to keep less-used ones out of the way) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
              Secondary Nutrients
            </span>
            <button
              type="button"
              onClick={() => setShowAllMicros((v) => !v)}
              className="flex items-center gap-1 text-[11px] font-medium text-[#5B8DEF]"
            >
              <span>{showAllMicros ? 'Hide unused' : 'Show all'}</span>
              {showAllMicros ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {visibleMicros.map((m) => (
              <div
                key={m.label}
                className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5"
              >
                <span className="text-xs text-zinc-400">{m.label}</span>
                <span className="tabular text-xs font-semibold text-zinc-100">
                  {m.value}
                  <span className="ml-0.5 font-normal text-zinc-500">{m.unit}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            onLogFood();
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white py-3 text-sm font-semibold text-black transition duration-100 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          <span>Log Food</span>
        </button>
      </div>
    </BottomSheet>
  );
}
