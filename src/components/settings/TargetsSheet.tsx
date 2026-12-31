import { Check } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { selectInputSilently } from '@/components/ui/inputSelect';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';

interface TargetsSheetProps {
  open: boolean;
  onClose: () => void;
}

const MACRO_FIELDS = [
  { key: 'protein', label: 'Protein', unit: 'g', color: 'text-[#38BDF8]' },
  { key: 'carbs', label: 'Carbs', unit: 'g', color: 'text-[#10E5A5]' },
  { key: 'fat', label: 'Fat', unit: 'g', color: 'text-[#FFB82E]' },
] as const;

function calcMacroCalories(protein: number, carbs: number, fat: number): number {
  return Math.round(protein * 4 + carbs * 4 + fat * 9);
}

export function TargetsSheet({ open, onClose }: TargetsSheetProps) {
  const { targets, updateTargets } = useAppStore();
  const autoKcal = calcMacroCalories(targets.protein, targets.carbs, targets.fat);
  const isManualKcal = targets.calories !== autoKcal;
  const hasFiber = targets.fiber != null && targets.fiber > 0;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      size="tall"
      title="Daily Targets"
      keepMounted
      headerRight={
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onClose();
          }}
          aria-label="Done"
          className="glass-accent-violet flex h-9 w-9 items-center justify-center rounded-xl text-white active:scale-95"
        >
          <Check className="h-4 w-4 stroke-[2.6]" />
        </button>
      }
      footer={
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onClose();
          }}
          aria-label="Done"
          className="glass-accent-violet flex h-12 w-full items-center justify-center rounded-2xl text-white active:scale-[0.98]"
        >
          <Check className="h-5 w-5 stroke-[2.6]" />
        </button>
      }
    >
      <div className="space-y-4 pb-2">
        <div className="grid grid-cols-2 gap-2.5">
          {/* Calories: auto-calculated from P/C/F (still manually overridable) */}
          <div className="col-span-2">
            <div className="flex items-center justify-between">
              <label className="text-[0.7rem] font-semibold tracking-wider text-[#FF8A3D] uppercase">
                Calories
              </label>
              <button
                type="button"
                tabIndex={isManualKcal ? 0 : -1}
                aria-hidden={!isManualKcal}
                onClick={() => {
                  if (!isManualKcal) return;
                  haptics.tap();
                  void updateTargets({ ...targets, calories: autoKcal });
                }}
                className={`tabular rounded-md px-1.5 py-0.5 text-[0.7rem] font-semibold text-[#FF8A3D] transition-opacity hover:bg-[#FF8A3D]/15 ${
                  isManualKcal ? 'opacity-100' : 'pointer-events-none opacity-0'
                }`}
              >
                = {autoKcal}
              </button>
            </div>
            <div className="relative mt-1">
              <input
                type="number"
                inputMode="numeric"
                value={targets.calories}
                onFocus={(e) => selectInputSilently(e.currentTarget)}
                onChange={(e) =>
                  void updateTargets({
                    ...targets,
                    calories: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="glass-input tabular h-12 w-full rounded-xl pr-12 pl-3.5 text-sm font-semibold text-white"
              />
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-xs text-zinc-500">
                kcal
              </span>
            </div>
          </div>

          {/* Protein / Carbs / Fat — editing any auto-recalculates Calories */}
          {MACRO_FIELDS.map((f) => (
            <div key={f.key}>
              <label className={`text-[0.7rem] font-semibold tracking-wider uppercase ${f.color}`}>
                {f.label}
              </label>
              <div className="relative mt-1">
                <input
                  type="number"
                  inputMode="numeric"
                  value={targets[f.key]}
                  onFocus={(e) => selectInputSilently(e.currentTarget)}
                  onChange={(e) => {
                    const nextVal = Math.max(0, Number(e.target.value) || 0);
                    const next = { ...targets, [f.key]: nextVal };
                    next.calories = calcMacroCalories(next.protein, next.carbs, next.fat);
                    void updateTargets(next);
                  }}
                  className="glass-input tabular h-12 w-full rounded-xl pr-10 pl-3.5 text-sm font-semibold text-white"
                />
                <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-xs text-zinc-500">
                  {f.unit}
                </span>
              </div>
            </div>
          ))}

          {/* Fiber — optional */}
          <div>
            <label className="text-[0.7rem] font-semibold tracking-wider text-[#A78BFA] uppercase">
              Fiber
            </label>
            <div className="relative mt-1">
              <input
                type="number"
                inputMode="numeric"
                placeholder="optional"
                value={hasFiber ? targets.fiber : ''}
                onFocus={(e) => selectInputSilently(e.currentTarget)}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (!raw) {
                    void updateTargets({ ...targets, fiber: undefined });
                    return;
                  }
                  const n = Math.max(0, Number(raw) || 0);
                  void updateTargets({ ...targets, fiber: n > 0 ? n : undefined });
                }}
                className="glass-input tabular h-12 w-full rounded-xl pr-10 pl-3.5 text-sm font-semibold text-white placeholder:font-normal placeholder:text-zinc-600"
              />
              {hasFiber && (
                <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-xs text-zinc-500">
                  g
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
