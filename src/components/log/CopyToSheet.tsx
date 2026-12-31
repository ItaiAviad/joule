import { useEffect, useRef, useState } from 'react';
import { currentTimeSlot } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { DatePickerRow } from '@/components/ui/DatePickerRow';
import { SubmitButton } from '@/components/ui/SubmitButton';
import { TimeSlotPicker } from '@/components/ui/TimeSlotPicker';
import { ToggleRow } from '@/components/ui/ToggleRow';
import type { FoodLogEntry } from '@/types/nutrition';

interface CopyToSheetProps {
  /** Foods to copy; the sheet is open while this is set */
  entries: FoodLogEntry[] | null;
  onClose: () => void;
  onCopy: (entries: FoodLogEntry[], date: string, hour?: number) => void;
}

/** Choose the day and hour that the selected foods are copied to. */
export function CopyToSheet({ entries, onClose, onCopy }: CopyToSheetProps) {
  const [date, setDate] = useState('');
  const [hour, setHour] = useState(12);
  const [keepHours, setKeepHours] = useState(false);
  const lastRef = useRef<FoodLogEntry[]>([]);
  if (entries) lastRef.current = entries;
  const manyHours = new Set(lastRef.current.map((e) => e.hour)).size > 1;

  useEffect(() => {
    if (!entries?.[0]) return;
    setDate(entries[0].date);
    setHour(currentTimeSlot().hour);
    setKeepHours(false);
  }, [entries]);

  return (
    <BottomSheet
      open={Boolean(entries)}
      onClose={onClose}
      size="tall"
      footer={
        <SubmitButton
          label="Copy"
          onClick={() => {
            haptics.success();
            onCopy(lastRef.current, date, keepHours ? undefined : hour);
          }}
        />
      }
    >
      <div className="space-y-3">
        {keepHours ? (
          <DatePickerRow value={date} onChange={setDate} />
        ) : (
          <TimeSlotPicker date={date} onChangeDate={setDate} hour={hour} onChange={setHour} />
        )}
        {manyHours && (
          <div className="surface-card rounded-2xl">
            <ToggleRow label="Keep each food's hour" checked={keepHours} onChange={setKeepHours} />
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
