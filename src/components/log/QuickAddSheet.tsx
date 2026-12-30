import { useState } from 'react';
import { Check } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { estimateCaloriesFromMacros } from '@/core/nutrition';
import { currentTimeSlot, formatHour } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';

interface QuickAddSheetProps {
  open: boolean;
  defaultHour?: number;
  onClose: () => void;
}

export function QuickAddSheet({ open, defaultHour, onClose }: QuickAddSheetProps) {
  const { selectedDate, addFoodLog } = useAppStore();
  const [label, setLabel] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [fiber, setFiber] = useState('');
  const [hour, setHour] = useState(defaultHour ?? currentTimeSlot().hour);

  const p = Number(protein) || 0;
  const c = Number(carbs) || 0;
  const f = Number(fat) || 0;
  const computedKcal = calories ? Number(calories) : estimateCaloriesFromMacros(p, c, f);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (computedKcal <= 0 && p <= 0 && c <= 0 && f <= 0) return;
    haptics.success();
    const now = new Date();
    await addFoodLog({
      id: `quick_${Date.now()}`,
      date: selectedDate,
      hour,
      minute: now.getMinutes(),
      foodId: `quick:${Date.now()}`,
      foodName: label.trim() || 'Quick Add',
      source: 'quick',
      servingLabel: 'Quick',
      quantity: 1,
      grams: 0,
      nutrients: {
        calories: Math.round(computedKcal),
        protein: Math.round(p * 10) / 10,
        carbs: Math.round(c * 10) / 10,
        fat: Math.round(f * 10) / 10,
        fiber: Math.round((Number(fiber) || 0) * 10) / 10,
      },
      createdAt: now.toISOString(),
    });
    setLabel('');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setFiber('');
    onClose();
  };

  const inputCls =
    'tabular w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none';

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Quick Add Macros"
      subtitle="Log raw calories or macros without searching"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        <input
          dir="auto"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Label (optional, e.g. Restaurant lunch)"
          className={inputCls}
        />

        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            inputMode="numeric"
            value={calories}
            onChange={(e) => setCalories(e.target.value)}
            placeholder={computedKcal ? `Auto: ${computedKcal} kcal` : 'Calories (kcal)'}
            className={inputCls}
          />
          <input
            type="number"
            step="0.5"
            inputMode="decimal"
            value={protein}
            onChange={(e) => setProtein(e.target.value)}
            placeholder="Protein (g)"
            className={inputCls}
          />
          <input
            type="number"
            step="0.5"
            inputMode="decimal"
            value={carbs}
            onChange={(e) => setCarbs(e.target.value)}
            placeholder="Carbs (g)"
            className={inputCls}
          />
          <input
            type="number"
            step="0.5"
            inputMode="decimal"
            value={fat}
            onChange={(e) => setFat(e.target.value)}
            placeholder="Fat (g)"
            className={inputCls}
          />
          <input
            type="number"
            step="0.5"
            inputMode="decimal"
            value={fiber}
            onChange={(e) => setFiber(e.target.value)}
            placeholder="Fiber (g)"
            className={inputCls}
          />
          <select
            value={hour}
            onChange={(e) => setHour(Number(e.target.value))}
            className={inputCls}
          >
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h} className="bg-[#0B0D10]">
                {formatHour(h)}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3 text-sm font-semibold text-black transition duration-100 active:scale-[0.98]"
        >
          <Check className="h-4 w-4 stroke-[2.5]" />
          <span>Add {Math.round(computedKcal)} kcal</span>
        </button>
      </form>
    </BottomSheet>
  );
}
