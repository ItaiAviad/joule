import { useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { haptics } from '@/core/haptics';
import { NumberInput } from '@/components/ui/NumberInput';
import { Popover } from '@/components/ui/Popover';
import { FloatingSelect } from '@/components/ui/FloatingSelect';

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
}

export function ActivityControls({
  steps,
  workouts,
  onChangeSteps,
  onChangeWorkouts,
}: ActivityControlsProps) {
  const [presetsOpen, setPresetsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  return (
    <div className="grid grid-cols-2 gap-2">
      <div ref={rootRef} className="relative">
        <div
          className="glass-input flex items-center justify-between gap-1 rounded-xl px-3 py-2.5 focus-within:ring-2 focus-within:ring-accent/60"
        >
          <div className="min-w-0 flex-1">
            <div className="truncate text-[0.7rem] leading-4 font-medium text-zinc-400">Steps / day</div>
            <NumberInput
              whole
              maxLength={6}
              aria-label="Steps per day"
              value={steps}
              onChange={(v) => onChangeSteps(Number(v) || 0)}
              className="tabular block h-5 w-full bg-transparent p-0 text-sm leading-5 font-semibold text-white focus:outline-none"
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
          <Popover anchor={rootRef} onClose={() => setPresetsOpen(false)} className="grid grid-cols-3 gap-1 p-1.5">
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
                      ? 'glass-pill-violet'
                      : 'glass-btn text-zinc-200'
                  }`}
                >
                  {s === 0 ? '0' : `${s / 1000}k`}
                </button>
              );
            })}
          </Popover>
        )}
      </div>

      <FloatingSelect
        label="Workouts / wk"
        value={workouts}
        displayValue={String(workouts)}
        options={WORKOUT_OPTIONS}
        onChange={onChangeWorkouts}
      />
    </div>
  );
}
