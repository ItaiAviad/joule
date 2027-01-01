import { useEffect, useState, useId } from 'react';
import { Check } from 'lucide-react';
import { SubmitButton } from '@/components/ui/SubmitButton';
import { NumberField } from '@/components/ui/NumberField';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { TimeSlotPicker } from '@/components/ui/TimeSlotPicker';
import { estimateCaloriesFromMacros } from '@/core/nutrition';
import { currentTimeSlot } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { afterSheetExit } from '@/core/motion';
import type { FoodLogEntry } from '@/types/nutrition';
import { addLogs } from '@/store/logActions';
import { useStorePick } from '@/store/useAppStore';

interface QuickAddSheetProps {
  open: boolean;
  defaultHour?: number;
  onClose: () => void;
  onLogged?: () => void;
}

export function QuickAddSheet({ open, defaultHour, onClose, onLogged }: QuickAddSheetProps) {
  // Two copies of this sheet can be mounted, so a fixed id would submit the wrong form
  const formId = useId();
  const { selectedDate } = useStorePick('selectedDate');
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (computedKcal <= 0 && p <= 0 && c <= 0 && f <= 0) return;
    haptics.success();
    const now = new Date();
    const entry: FoodLogEntry = {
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
    };
    if (onLogged) onLogged();
    else onClose();
    afterSheetExit(() => {
      addLogs([entry]);
      setLabel('');
      setCalories('');
      setProtein('');
      setCarbs('');
      setFat('');
      setFiber('');
    });
  };

  const inputCls =
    'glass-input h-12 w-full rounded-xl px-3.5 text-sm text-white placeholder:text-zinc-500';

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      size="tall"
      keepMounted
      footer={
        <SubmitButton label="Log quick add" form={formId}>
          <Check className="h-4 w-4 stroke-[2.5]" />
          <span>Add {Math.round(computedKcal)} kcal</span>
        </SubmitButton>
      }
    >
      <form noValidate id={formId} onSubmit={handleSubmit} className="space-y-3">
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
          <NumberField
            label="Calories"
            unit="kcal"
            whole
            value={calories}
            onChange={setCalories}
            placeholder={computedKcal ? String(Math.round(computedKcal)) : undefined}
          />
          <NumberField label="Protein" unit="g" value={protein} onChange={setProtein} />
          <NumberField label="Carbs" unit="g" value={carbs} onChange={setCarbs} />
          <NumberField label="Fat" unit="g" value={fat} onChange={setFat} />
          <NumberField label="Fiber" unit="g" value={fiber} onChange={setFiber} />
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
