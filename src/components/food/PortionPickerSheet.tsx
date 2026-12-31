import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Pencil, Trash2 } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { displayAmount, scaleNutrients } from '@/core/nutrition';
import { fromGrams, MEASUREMENT_UNITS, toGrams, type MeasurementUnitId } from '@/core/units';
import { currentTimeSlot } from '@/core/dates';
import { portionLabel, resolveQuickPortion } from '@/core/portions';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FloatingSelect } from '@/components/ui/FloatingSelect';
import { TimeSlotPicker } from '@/components/ui/TimeSlotPicker';
import { selectInputSilently } from '@/components/ui/inputSelect';
import { NutrientDetailsDropdown } from '@/components/food/NutrientDetailsDropdown';
import type { FoodItem, FoodLogEntry } from '@/types/nutrition';

interface PortionPickerSheetProps {
  food: FoodItem | null;
  defaultHour?: number;
  initialGrams?: number;
  onBack?: () => void;
  onClose: () => void;
  onLogged?: () => void;
  onConfirmIngredient?: (grams: number) => void;
  onDeleteIngredient?: () => void;
  /** Shows an Edit button so any food (custom, barcode-bound, cached) can be corrected in place */
  onEditFood?: (food: FoodItem) => void;
}

type ActiveUnit =
  | { kind: 'standard'; id: MeasurementUnitId; label: string; gramsPerUnit: number }
  | { kind: 'serving'; id: string; label: string; gramsPerUnit: number };

export function PortionPickerSheet({
  food,
  defaultHour,
  initialGrams,
  onBack,
  onClose,
  onLogged,
  onConfirmIngredient,
  onDeleteIngredient,
  onEditFood,
}: PortionPickerSheetProps) {
  const { selectedDate, foodLogs, lastPortions, addFoodLog, cacheFood, rememberPortion } =
    useAppStore();
  const lastPortionsRef = useRef(lastPortions);
  lastPortionsRef.current = lastPortions;
  const lastFoodRef = useRef<FoodItem | null>(null);
  if (food) lastFoodRef.current = food;
  const activeFood = food ?? lastFoodRef.current;

  const [unitKey, setUnitKey] = useState<string>('std:g');
  const [amount, setAmount] = useState<string>('100');
  const [logDate, setLogDate] = useState<string>(selectedDate);
  const [hour, setHour] = useState<number>(defaultHour ?? currentTimeSlot().hour);
  const [minute, setMinute] = useState<number>(currentTimeSlot().minute);

  const lastLogForFood = useMemo(() => {
    if (!food) return undefined;
    return foodLogs.find((l) => l.foodId === food.id && l.grams > 0);
  }, [food, foodLogs]);

  // Combine food-specific servings (excluding plain 100g) + all standard units (g, oz, lb, ml, tbsp, tsp, cup)
  const unitOptions = useMemo<ActiveUnit[]>(() => {
    if (!activeFood) return [];
    const customServings: ActiveUnit[] = activeFood.servings
      .filter((s) => s.label.toLowerCase() !== '100g' && s.label.toLowerCase() !== '100ml')
      .map((s) => ({
        kind: 'serving',
        id: s.id,
        label: s.label,
        gramsPerUnit: s.grams,
      }));
    const stdUnits: ActiveUnit[] = MEASUREMENT_UNITS.map((u) => ({
      kind: 'standard',
      id: u.id,
      label: u.label,
      gramsPerUnit: u.gramsPerUnit,
    }));
    return [stdUnits[0]!, ...customServings, ...stdUnits.slice(1)];
  }, [activeFood]);

  useEffect(() => {
    if (!food) return;
    const defServing = food.servings.find(
      (s) => s.isDefault && s.label.toLowerCase() !== '100g' && s.label.toLowerCase() !== '100ml'
    );
    setUnitKey('std:g');
    const remembered = lastPortionsRef.current[food.id];
    if (initialGrams !== undefined && initialGrams > 0) {
      setAmount(String(initialGrams));
    } else if (remembered && !onConfirmIngredient) {
      // Reopen with the exact amount AND unit this food was last logged with
      const portion = resolveQuickPortion(food, remembered);
      setUnitKey(portion.unitKey);
      setAmount(String(portion.amount));
    } else if (lastLogForFood) {
      setAmount(String(lastLogForFood.grams));
    } else if (defServing && defServing.grams > 0) {
      setAmount(String(Math.round(defServing.grams)));
    } else {
      setAmount('100');
    }
    const slot = currentTimeSlot();
    setLogDate(selectedDate);
    setHour(defaultHour ?? slot.hour);
    setMinute(defaultHour !== undefined && defaultHour !== slot.hour ? 0 : slot.minute);
  }, [food, defaultHour, lastLogForFood, selectedDate]);

  if (!activeFood) {
    return <BottomSheet open={false} onClose={onClose}>{null}</BottomSheet>;
  }

  const activeUnit: ActiveUnit =
    unitOptions.find((u) => `${u.kind === 'standard' ? 'std' : 'srv'}:${u.id}` === unitKey) ??
    unitOptions[0]!;

  const numericAmount = Math.max(0, Number(amount) || 0);
  const numericGrams = toGrams(numericAmount, activeUnit.gramsPerUnit);
  const preview = scaleNutrients(activeFood.per100g, numericGrams);

  const switchUnit = (next: ActiveUnit) => {
    haptics.tap();
    const nextKey = `${next.kind === 'standard' ? 'std' : 'srv'}:${next.id}`;
    if (nextKey === unitKey) return;
    // Auto-convert current gram mass into the newly chosen unit!
    const converted = numericGrams > 0 ? fromGrams(numericGrams, next.gramsPerUnit) : 1;
    setUnitKey(nextKey);
    setAmount(String(converted));
  };

  const handleLog = async () => {
    if (numericGrams <= 0) return;
    haptics.success();
    const roundedGrams = Math.round(numericGrams * 10) / 10;
    if (onConfirmIngredient) {
      await cacheFood(activeFood);
      onConfirmIngredient(roundedGrams);
      return;
    }
    const now = new Date();
    const label = portionLabel(
      numericAmount,
      activeUnit.kind === 'standard'
        ? { kind: 'standard', id: activeUnit.id, label: activeUnit.label }
        : { kind: 'serving', label: activeUnit.label }
    );

    const entry: FoodLogEntry = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date: logDate || selectedDate,
      hour,
      minute,
      foodId: activeFood.id,
      foodName: activeFood.name,
      foodNameHe: activeFood.nameHe,
      brand: activeFood.brand,
      barcode: activeFood.barcode,
      source: activeFood.source,
      servingLabel: label,
      quantity: numericAmount,
      grams: roundedGrams,
      nutrients: preview,
      createdAt: now.toISOString(),
    };
    await addFoodLog(entry);
    await cacheFood(activeFood);
    await rememberPortion(activeFood.id, {
      amount: numericAmount,
      unitKey: `${activeUnit.kind === 'standard' ? 'std' : 'srv'}:${activeUnit.id}`,
      label,
      grams: roundedGrams,
    });
    onLogged?.();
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
      headerRight={
        onDeleteIngredient ? (
          <button
            type="button"
            onClick={() => {
              haptics.delete();
              onDeleteIngredient();
            }}
            aria-label="Remove ingredient"
            className="glass-btn-rose flex h-9 w-9 items-center justify-center rounded-xl text-rose-300 active:scale-95 hover:text-rose-200"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        ) : onEditFood && !activeFood.isRecipe && activeFood.source !== 'recipe' ? (
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onEditFood(activeFood);
            }}
            aria-label="Edit food"
            title="Edit food"
            className="glass-btn flex h-9 w-9 items-center justify-center rounded-xl text-zinc-200 active:scale-95 hover:text-white"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        ) : undefined
      }
      footer={
        <button
          type="button"
          onClick={() => void handleLog()}
          disabled={numericGrams <= 0}
          aria-label={onConfirmIngredient ? 'Confirm ingredient' : 'Log food'}
          className="glass-accent-violet flex h-12 w-full items-center justify-center rounded-2xl text-white active:scale-[0.98] disabled:opacity-40"
        >
          <Check className="h-5 w-5 stroke-[2.6]" />
        </button>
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

        {/* Amount input (with inline ≈grams) + compact unit dropdown */}
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              type="number"
              step="any"
              inputMode="decimal"
              value={amount}
              onFocus={(e) => selectInputSilently(e.currentTarget)}
              onChange={(e) => setAmount(e.target.value)}
              className={`glass-input tabular h-12 w-full rounded-xl pl-3.5 text-lg font-semibold text-white ${
                activeUnit.kind === 'standard' && activeUnit.id === 'g' ? 'pr-3.5' : 'pr-16'
              }`}
            />
            {!(activeUnit.kind === 'standard' && activeUnit.id === 'g') && (
              <span className="tabular pointer-events-none absolute inset-y-0 right-3 flex items-center text-[0.76rem] text-zinc-500">
                ≈{Math.round(numericGrams)}g
              </span>
            )}
          </div>

          <div className="min-w-[84px] max-w-[155px] shrink-0">
            <FloatingSelect
              compact
              align="right"
              value={unitKey}
              options={unitOptions.map((u) => ({
                value: `${u.kind === 'standard' ? 'std' : 'srv'}:${u.id}`,
                label: u.label,
              }))}
              onChange={(nextKey) => {
                const found = unitOptions.find(
                  (u) => `${u.kind === 'standard' ? 'std' : 'srv'}:${u.id}` === nextKey
                );
                if (found) switchUnit(found);
              }}
            />
          </div>
        </div>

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
