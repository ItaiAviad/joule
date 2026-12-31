import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { haptics } from '@/core/haptics';
import { FloatingSelect } from '@/components/ui/FloatingSelect';
import { selectInputSilently } from '@/components/ui/inputSelect';

const STEP_PRESETS = [0, 2000, 4000, 6000, 8000, 10000, 12000, 15000, 20000];

const WORKOUT_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => ({
  value: n,
  label: String(n),
}));

interface ActivityControlsProps {
  steps: number;
  workouts: number;
  onChangeSteps: (steps: number) => void;
  onChangeWorkouts: (workouts: number) => void;
  accent?: 'energy' | 'violet';
}

export function ActivityControls({
  steps,
  workouts,
  onChangeSteps,
  onChangeWorkouts,
  accent = 'violet',
}: ActivityControlsProps) {
  const [presetsOpen, setPresetsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!presetsOpen) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setPresetsOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [presetsOpen]);

  const activePresetCls =
    accent === 'energy' ? 'bg-[#FB7299] text-black' : 'bg-[#7C6CF6] text-white';
  const focusRingCls =
    accent === 'energy'
      ? 'focus-within:ring-[#FB7299]/50'
      : 'focus-within:ring-[#7C6CF6]/60';

  return (
    <div className="grid grid-cols-2 gap-2">
      <div ref={rootRef} className="relative">
        <div
          className={`glass-input flex items-center justify-between gap-1 rounded-xl px-3 py-2.5 focus-within:ring-2 ${focusRingCls}`}
        >
          <div className="min-w-0 flex-1">
            <label className="block truncate text-[0.7rem] font-medium text-zinc-400">
              Steps / Day
            </label>
            <input
              type="number"
              min={0}
              step={500}
              inputMode="numeric"
              value={steps}
              onFocus={(e) => selectInputSilently(e.currentTarget)}
              onChange={(e) => onChangeSteps(Math.max(0, Number(e.target.value) || 0))}
              className="tabular w-full bg-transparent text-sm font-semibold text-white focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              setPresetsOpen((v) => !v);
            }}
            aria-label="Step presets"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.08] hover:text-white active:scale-95"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-150 ${
                presetsOpen ? 'rotate-180 text-white' : ''
              }`}
            />
          </button>
        </div>

        {presetsOpen && (
          <div className="absolute right-0 left-0 z-30 mt-1.5 grid grid-cols-3 gap-1 rounded-2xl bg-[#222636] p-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.65)]">
            {STEP_PRESETS.map((s) => {
              const active = steps === s;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onChangeSteps(s);
                    setPresetsOpen(false);
                  }}
                  className={`tabular rounded-xl py-2 text-xs font-semibold active:scale-95 ${
                    active
                      ? activePresetCls
                      : 'bg-white/[0.05] text-zinc-200 hover:bg-white/[0.12]'
                  }`}
                >
                  {s === 0 ? '0' : `${s / 1000}k`}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <FloatingSelect
        label="Workouts / Week"
        value={workouts}
        displayValue={String(workouts)}
        options={WORKOUT_OPTIONS}
        onChange={onChangeWorkouts}
      />
    </div>
  );
}
