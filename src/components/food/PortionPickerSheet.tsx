import { useEffect, useMemo, useRef, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { displayAmount, scaleNutrients } from '@/core/nutrition';
import { currentTimeSlot } from '@/core/dates';
import { afterSheetExit } from '@/core/motion';
import { buildLogEntry, lastPortionsByFood, makePortion, portionUnits, resolveQuickPortion } from '@/core/portions';
import { haptics } from '@/core/haptics';
import { useAppStore, useStorePick } from '@/store/useAppStore';
import { SubmitButton } from '@/components/ui/SubmitButton';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FooterIconButton } from '@/components/ui/FooterIconButton';
import { TimeSlotPicker } from '@/components/ui/TimeSlotPicker';
import { PortionField } from '@/components/food/PortionField';
import { NutrientDetailsDropdown } from '@/components/food/NutrientDetailsDropdown';
import type { FoodItem, LastPortion } from '@/types/nutrition';

interface PortionPickerSheetProps {
  food: FoodItem | null;
  defaultHour?: number;
  /** Opens with this amount and unit instead of the last logged one */
  initialPortion?: LastPortion;
  onBack?: () => void;
  onClose: () => void;
  onLogged?: () => void;
  onConfirmIngredient?: (portion: LastPortion) => void;
  onDeleteIngredient?: () => void;
  /** Shows an Edit button so any food (custom, barcode-bound, cached) can be corrected in place */
  onEditFood?: (food: FoodItem) => void;
}

export function PortionPickerSheet({
  food,
  defaultHour,
  initialPortion,
  onBack,
  onClose,
  onLogged,
  onConfirmIngredient,
  onDeleteIngredient,
  onEditFood,
}: PortionPickerSheetProps) {
  const { selectedDate, addFoodLog, cacheFood, rememberPortion } = useStorePick(
    'selectedDate',
    'addFoodLog',
    'cacheFood',
    'rememberPortion'
  );
  const lastFoodRef = useRef<FoodItem | null>(null);
  if (food) lastFoodRef.current = food;
  const activeFood = food ?? lastFoodRef.current;

  const [unitKey, setUnitKey] = useState<string>('std:g');
  const [amount, setAmount] = useState<string>('100');
  const [logDate, setLogDate] = useState<string>(selectedDate);
  const [hour, setHour] = useState<number>(defaultHour ?? currentTimeSlot().hour);
  const [minute, setMinute] = useState<number>(currentTimeSlot().minute);

  const unitOptions = useMemo(() => portionUnits(activeFood), [activeFood]);

  useEffect(() => {
    if (!food) return;
    // Read once per opening: a new log must not reset the amount while the sheet is open
    const { foodLogs, lastPortions } = useAppStore.getState();
    const portion = resolveQuickPortion(
      food,
      initialPortion ?? lastPortionsByFood(foodLogs, lastPortions)[food.id]
    );
    setUnitKey(portion.unitKey);
    setAmount(String(portion.amount));
    const slot = currentTimeSlot();
    setLogDate(selectedDate);
    setHour(defaultHour ?? slot.hour);
    setMinute(defaultHour !== undefined && defaultHour !== slot.hour ? 0 : slot.minute);
  }, [food, defaultHour, selectedDate]);

  if (!activeFood) {
    return <BottomSheet open={false} onClose={onClose}>{null}</BottomSheet>;
  }

  const activeUnit = unitOptions.find((u) => u.key === unitKey) ?? unitOptions[0]!;
  const portion = makePortion(Math.max(0, Number(amount) || 0), activeUnit);
  const preview = scaleNutrients(activeFood.per100g, portion.grams);

  const handleLog = () => {
    if (portion.grams <= 0) return;
    haptics.success();
    if (onConfirmIngredient) {
      onConfirmIngredient(portion);
      afterSheetExit(() => void cacheFood(activeFood));
      return;
    }
    const entry = buildLogEntry(activeFood, portion, { date: logDate || selectedDate, hour, minute });
    onLogged?.();
    afterSheetExit(() => {
      void addFoodLog(entry);
      void cacheFood(activeFood);
      void rememberPortion(activeFood.id, portion);
    });
  };

  return (
    <BottomSheet
      open={Boolean(food)}
      onClose={onClose}
      onBack={onBack}
      size="tall"
      keepMounted
      title={activeFood.name}
      subtitle={[activeFood.nameHe, activeFood.brand].filter(Boolean).join(' · ')}
      footer={
        <div className="flex gap-2.5">
          {onDeleteIngredient && (
            <FooterIconButton
              icon={<Trash2 />}
              label="Remove ingredient"
              tone="rose"
              onClick={() => {
                haptics.delete();
                onDeleteIngredient();
              }}
            />
          )}
          <SubmitButton
            label={onConfirmIngredient ? 'Confirm ingredient' : 'Log food'}
            onClick={handleLog}
            disabled={portion.grams <= 0}
          />
          {!onDeleteIngredient && onEditFood && !activeFood.isRecipe && activeFood.source !== 'recipe' && (
            <FooterIconButton
              icon={<Pencil />}
              label="Edit food"
              onClick={() => {
                haptics.tap();
                onEditFood(activeFood);
              }}
            />
          )}
        </div>
      }
    >
      <div className="space-y-3.5">
        {/* Live macro preview */}
        <div className="grid grid-cols-5 gap-1.5 text-center">
          {[
            { val: `${preview.calories}`, label: 'kcal', cls: 'glass-tile-sky', bar: APP_CONFIG.theme.accents.calories },
            { val: `${displayAmount(preview.protein)}g`, label: 'P', cls: 'glass-tile-coral', bar: APP_CONFIG.theme.accents.protein },
            { val: `${displayAmount(preview.carbs)}g`, label: 'C', cls: 'glass-tile-emerald', bar: APP_CONFIG.theme.accents.carbs },
            { val: `${displayAmount(preview.fat)}g`, label: 'F', cls: 'glass-tile-amber', bar: APP_CONFIG.theme.accents.fat },
            { val: `${displayAmount(preview.fiber)}g`, label: 'Fib', cls: 'glass-tile-violet', bar: APP_CONFIG.theme.accents.fiber },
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

        <PortionField
          units={unitOptions}
          unit={activeUnit}
          amount={amount}
          onChange={(nextAmount, nextUnit) => {
            setAmount(nextAmount);
            setUnitKey(nextUnit.key);
          }}
        />

        {!onConfirmIngredient && (
          <TimeSlotPicker
            date={logDate}
            onChangeDate={setLogDate}
            hour={hour}
            minute={minute}
            onChange={setHour}
            onChangeMinute={setMinute}
          />
        )}
      </div>
    </BottomSheet>
  );
}
