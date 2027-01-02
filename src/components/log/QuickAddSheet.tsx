import { useEffect, useState, useId } from 'react';
import { Check } from 'lucide-react';
import { SubmitButton } from '@/components/ui/SubmitButton';
import { MacroFields } from '@/components/ui/MacroPreview';
import { NutrientFields } from '@/components/nutrients/NutrientFields';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { TimeSlotPicker } from '@/components/ui/TimeSlotPicker';
import { EMPTY_VALUES, profileOf, typedEnergy, type NutrientKey } from '@/core/nutrientForm';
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
  const [values, setValues] = useState(EMPTY_VALUES);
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

  const nutrients = profileOf(values);
  const canSave = Object.values(nutrients).some((n) => n > 0);
  const setValue = (key: NutrientKey, value: string) => setValues((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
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
      nutrients,
      createdAt: now.toISOString(),
    };
    if (onLogged) onLogged();
    else onClose();
    afterSheetExit(() => {
      addLogs([entry]);
      setLabel('');
      setValues(EMPTY_VALUES);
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
        <SubmitButton label="Log quick add" form={formId} disabled={!canSave}>
          <Check className="h-4 w-4 stroke-[2.5]" />
          <span>Add {nutrients.calories} kcal</span>
        </SubmitButton>
      }
    >
      <form noValidate id={formId} onSubmit={handleSubmit} className="space-y-3.5">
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

        <TimeSlotPicker
          date={logDate}
          onChangeDate={setLogDate}
          hour={hour}
          minute={minute}
          onChange={setHour}
          onChangeMinute={setMinute}
        />

        <MacroFields values={values} onChange={setValue} kcalHint={typedEnergy(values)} />
        <NutrientFields values={values} onChange={setValue} />
      </form>
    </BottomSheet>
  );
}
