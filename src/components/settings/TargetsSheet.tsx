import { Check } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';

interface TargetsSheetProps {
  open: boolean;
  onClose: () => void;
}

const FIELDS = [
  { key: 'calories', label: 'Calories', unit: 'kcal', color: 'text-[#FF8A3D]' },
  { key: 'protein', label: 'Protein', unit: 'g', color: 'text-[#38BDF8]' },
  { key: 'carbs', label: 'Carbs', unit: 'g', color: 'text-[#10E5A5]' },
  { key: 'fat', label: 'Fat', unit: 'g', color: 'text-[#FFB82E]' },
  { key: 'fiber', label: 'Fiber', unit: 'g', color: 'text-[#A78BFA]' },
] as const;

export function TargetsSheet({ open, onClose }: TargetsSheetProps) {
  const { targets, updateTargets } = useAppStore();

  return (
    <BottomSheet open={open} onClose={onClose} title="Daily Targets">
      <div className="space-y-4 pb-2">
        <div className="grid grid-cols-2 gap-2.5">
          {FIELDS.map((f) => (
            <div key={f.key} className={f.key === 'calories' ? 'col-span-2' : ''}>
              <label className={`text-[10px] font-semibold tracking-wider uppercase ${f.color}`}>
                {f.label}
              </label>
              <div className="relative mt-1">
                <input
                  type="number"
                  inputMode="numeric"
                  value={targets[f.key]}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) =>
                    void updateTargets({
                      ...targets,
                      [f.key]: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="tabular h-12 w-full rounded-xl bg-[#232736] pr-12 pl-3.5 text-sm font-semibold text-white focus:ring-2 focus:ring-[#7C6CF6]/60 focus:outline-none"
                />
                <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-xs text-zinc-500">
                  {f.unit}
                </span>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onClose();
          }}
          className="flex h-12 w-full items-center justify-center gap-1.5 rounded-2xl bg-[#7C6CF6] text-sm font-semibold text-white active:scale-[0.98]"
        >
          <Check className="h-4 w-4 stroke-[2.5]" />
          <span>Done</span>
        </button>
      </div>
    </BottomSheet>
  );
}
