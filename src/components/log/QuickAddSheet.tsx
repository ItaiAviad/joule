import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { TimeSlotPicker } from '@/components/ui/TimeSlotPicker';
import { estimateCaloriesFromMacros } from '@/core/nutrition';
import { currentTimeSlot } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';

interface QuickAddSheetProps {
  open: boolean;
  defaultHour?: number;
  onClose: () => void;
  onLogged?: () => void;
}

export function QuickAddSheet({ open, defaultHour, onClose, onLogged }: QuickAddSheetProps) {
  const { selectedDate, addFoodLog } = useAppStore();
  const [label, setLabel] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [fiber, setFiber] = useState('');
  const [logDate, setLogDate] = useState(selectedDate);
  const [hour, setHour] = useState(defaultHour ?? currentTimeSlot().hour);
  const [minute, setMinute] = useState(currentTimeSlot().minute);

  useEffect(() => {
    if (!open) return;
    const slot = currentTimeSlot();
    setLogDate(selectedDate);
    setHour(defaultHour ?? slot.hour);
    setMinute(defaultHour !== undefined && defaultHour !== slot.hour ? 0 : slot.minute);
  }, [open, selectedDate, defaultHour]);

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
      date: logDate || selectedDate,
      hour,
      minute,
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
    if (onLogged) {
      onLogged();
    } else {
      onClose();
    }
  };

  const inputCls =
    'glass-input tabular w-full rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-zinc-500';

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      size="tall"
      keepMounted
      title="Quick Add"
      headerRight={
        <button
          type="submit"
          form="quick-add-form"
          aria-label="Add quick macros"
          className="glass-accent-violet flex h-9 w-9 items-center justify-center rounded-xl text-white active:scale-95"
        >
          <Check className="h-4 w-4 stroke-[2.6]" />
        </button>
      }
      footer={
        <button
          type="submit"
          form="quick-add-form"
          className="glass-accent-violet flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-white active:scale-[0.98]"
        >
          <Check className="h-4 w-4 stroke-[2.5]" />
          <span>Add {Math.round(computedKcal)} kcal</span>
        </button>
      }
    >
      <form id="quick-add-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        <div className="relative">
          <input
            dir="auto"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Restaurant lunch"
            className={`${inputCls} pr-16`}
          />
          {!label && (
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[0.7rem] text-zinc-600">
              optional
            </span>
          )}
        </div>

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
        </div>

        <TimeSlotPicker
          date={logDate}
          onChangeDate={setLogDate}
          hour={hour}
          minute={minute}
          onChange={setHour}
          onChangeMinute={setMinute}
        />
      </form>
    </BottomSheet>
  );
}
