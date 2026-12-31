import { useEffect, useRef, useState } from 'react';
import { Copy, Trash2 } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { displayAmount, scaleNutrients } from '@/core/nutrition';
import { entryPer100g, entryPortion, makePortion, portionUnits, resolveQuickPortion, type PortionUnit } from '@/core/portions';
import { fromGrams } from '@/core/units';
import { afterSheetExit } from '@/core/motion';
import { haptics } from '@/core/haptics';
import { foodOfEntry } from '@/providers/registry';
import { copyLogs, deleteLogs } from '@/store/logActions';
import { useAppStore } from '@/store/useAppStore';
import { LabeledInput } from '@/components/ui/LabeledInput';
import { SubmitButton } from '@/components/ui/SubmitButton';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FooterIconButton } from '@/components/ui/FooterIconButton';
import { TimeSlotPicker } from '@/components/ui/TimeSlotPicker';
import { PortionField } from '@/components/food/PortionField';
import { NutrientDetailsDropdown } from '@/components/food/NutrientDetailsDropdown';
import type { FoodLogEntry, NutrientProfile } from '@/types/nutrition';

interface EditLogEntrySheetProps {
  entry: FoodLogEntry | null;
  onClose: () => void;
}

/** The units of the food behind an entry, plus the entry's own serving if the food lost it. */
function entryUnits(entry: FoodLogEntry): { units: PortionUnit[]; unit: PortionUnit; amount: number } {
  const food = foodOfEntry(entry, useAppStore.getState());
  const units = portionUnits(food);
  const logged = entryPortion(entry);
  if (!logged) return { units, unit: units[0]!, amount: entry.grams };
  const portion = resolveQuickPortion(food, logged);
  const unit = units.find((u) => u.key === portion.unitKey) ?? units[0]!;
  // A serving that was resized since keeps the weight that was logged
  const amount = Math.abs(portion.grams - entry.grams) < 0.2 ? portion.amount : fromGrams(entry.grams, unit.gramsPerUnit);
  return { units, unit, amount };
}

export function EditLogEntrySheet({ entry, onClose }: EditLogEntrySheetProps) {
  // Keep last entry mounted during BottomSheet exit animation so AnimatePresence runs smoothly
  const lastEntryRef = useRef<FoodLogEntry | null>(null);
  if (entry) lastEntryRef.current = entry;
  const activeEntry = entry ?? lastEntryRef.current;

  const [units, setUnits] = useState<PortionUnit[]>(() => portionUnits());
  const [unitKey, setUnitKey] = useState('std:g');
  const [amount, setAmount] = useState('100');
  const [hour, setHour] = useState(12);
  const [minute, setMinute] = useState(0);
  const [date, setDate] = useState('');
  // Direct macro inputs for quick-add (0g) entries
  const [qCal, setQCal] = useState('');
  const [qP, setQP] = useState('');
  const [qC, setQC] = useState('');
  const [qF, setQF] = useState('');
  const [qFib, setQFib] = useState('');

  useEffect(() => {
    if (!entry) return;
    const start = entryUnits(entry);
    setUnits(start.units);
    setUnitKey(start.unit.key);
    setAmount(String(start.amount));
    setHour(entry.hour);
    setMinute(entry.minute ?? 0);
    setDate(entry.date);
    setQCal(String(entry.nutrients.calories));
    setQP(String(entry.nutrients.protein));
    setQC(String(entry.nutrients.carbs));
    setQF(String(entry.nutrients.fat));
    setQFib(String(entry.nutrients.fiber));
  }, [entry]);

  if (!activeEntry) {
    return <BottomSheet open={false} onClose={onClose}>{null}</BottomSheet>;
  }

  const isQuick = activeEntry.source === 'quick' || activeEntry.grams <= 0;
  const activeUnit = units.find((u) => u.key === unitKey) ?? units[0]!;
  const portion = makePortion(Math.max(0, Number(amount) || 0), activeUnit);

  const preview: NutrientProfile = isQuick
    ? {
        calories: Math.round(Number(qCal) || 0),
        protein: Math.round((Number(qP) || 0) * 10) / 10,
        carbs: Math.round((Number(qC) || 0) * 10) / 10,
        fat: Math.round((Number(qF) || 0) * 10) / 10,
        fiber: Math.round((Number(qFib) || 0) * 10) / 10,
      }
    : scaleNutrients(entryPer100g(activeEntry), portion.grams);

  const handleSave = () => {
    if (!isQuick && portion.grams <= 0) return;
    haptics.success();
    const measured = portion.grams !== activeEntry.grams || portion.label !== activeEntry.servingLabel;
    const updated: FoodLogEntry = {
      ...activeEntry,
      date: date || activeEntry.date,
      hour,
      minute,
      ...(isQuick
        ? { nutrients: preview }
        : measured && {
            grams: portion.grams,
            servingLabel: portion.label,
            quantity: portion.amount,
            unitKey: portion.unitKey,
            nutrients: preview,
          }),
    };
    onClose();
    afterSheetExit(() => {
      const { addFoodLog, rememberPortion } = useAppStore.getState();
      void addFoodLog(updated);
      // A corrected amount becomes the one offered next time
      if (!isQuick && measured) void rememberPortion(updated.foodId, portion);
    });
  };

  const handleDuplicate = () => {
    haptics.success();
    onClose();
    afterSheetExit(() => copyLogs([activeEntry], date || activeEntry.date, hour));
  };

  const handleDelete = () => {
    haptics.delete();
    onClose();
    afterSheetExit(() => deleteLogs([activeEntry]));
  };

  const accents = APP_CONFIG.theme.accents;

  return (
    <BottomSheet
      open={Boolean(entry)}
      onClose={onClose}
      size="tall"
      keepMounted
      title={activeEntry.foodName}
      subtitle={[activeEntry.foodNameHe, activeEntry.brand].filter(Boolean).join(' · ')}
      footer={
        <div className="flex gap-2.5">
          <FooterIconButton icon={<Trash2 />} label="Delete entry" tone="rose" onClick={handleDelete} />
          <SubmitButton label="Save entry" onClick={handleSave} />
          <FooterIconButton icon={<Copy />} label="Duplicate entry" onClick={handleDuplicate} />
        </div>
      }
    >
      <div className="space-y-3.5">
        {/* Live macro breakdown */}
        <div className="grid grid-cols-5 gap-1.5 text-center">
          {[
            { val: `${preview.calories}`, label: 'kcal', cls: 'glass-tile-sky', bar: accents.calories },
            { val: `${displayAmount(preview.protein)}g`, label: 'P', cls: 'glass-tile-coral', bar: accents.protein },
            { val: `${displayAmount(preview.carbs)}g`, label: 'C', cls: 'glass-tile-emerald', bar: accents.carbs },
            { val: `${displayAmount(preview.fat)}g`, label: 'F', cls: 'glass-tile-amber', bar: accents.fat },
            { val: `${displayAmount(preview.fiber)}g`, label: 'Fib', cls: 'glass-tile-violet', bar: accents.fiber },
          ].map((m) => (
            <div
              key={m.label}
              className={`${m.cls} overflow-hidden rounded-xl pt-2 pb-1.5`}
            >
              <div className="tabular text-sm font-semibold text-white">{m.val}</div>
              <div className="text-[0.7rem] font-medium text-zinc-300/80">{m.label}</div>
              <div className="mx-2 mt-1.5 h-0.5 rounded-full" style={{ backgroundColor: m.bar }} />
            </div>
          ))}
        </div>

        {/* All label nutrients collapsible dropdown */}
        <NutrientDetailsDropdown nutrients={preview} />

        {/* Portion editor OR direct quick-add macro editor */}
        {isQuick ? (
          <div className="grid grid-cols-2 gap-2">
            <LabeledInput label="Calories" value={qCal} onChange={setQCal} />
            <LabeledInput label="Protein (g)" step="0.5" value={qP} onChange={setQP} />
            <LabeledInput label="Carbs (g)" step="0.5" value={qC} onChange={setQC} />
            <LabeledInput label="Fat (g)" step="0.5" value={qF} onChange={setQF} />
            <LabeledInput label="Fiber (g)" step="0.5" value={qFib} onChange={setQFib} />
          </div>
        ) : (
          <PortionField
            units={units}
            unit={activeUnit}
            amount={amount}
            onChange={(nextAmount, nextUnit) => {
              setAmount(nextAmount);
              setUnitKey(nextUnit.key);
            }}
          />
        )}

        {/* Compact inline Date + Time row */}
        <TimeSlotPicker
          date={date}
          onChangeDate={setDate}
          hour={hour}
          minute={minute}
          onChange={setHour}
          onChangeMinute={setMinute}
        />
      </div>
    </BottomSheet>
  );
}
