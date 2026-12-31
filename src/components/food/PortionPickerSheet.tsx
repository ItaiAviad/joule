import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { scaleNutrients } from '@/core/nutrition';
import { fromGrams, MEASUREMENT_UNITS, toGrams, UNIT_BY_ID, type MeasurementUnitId } from '@/core/units';
import { currentTimeSlot } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FloatingSelect } from '@/components/ui/FloatingSelect';
import { TimeSlotPicker } from '@/components/ui/TimeSlotPicker';
import { AmountPresetsButton } from '@/components/food/AmountPresetsButton';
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
}: PortionPickerSheetProps) {
  const { selectedDate, foodLogs, addFoodLog, cacheFood, profile, updateProfile } = useAppStore();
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
    if (initialGrams !== undefined && initialGrams > 0) {
      setAmount(String(initialGrams));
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

  // Per-item saved gram presets (when in g) or smart presets for active unit
  const savedItemPresets = profile.foodGramPresets?.[activeFood.id] ?? [];
  const itemServingGrams = activeFood.servings.map((s) => Math.round(s.grams)).filter((g) => g > 0);
  const baseFallbacks = profile.customGramPresets?.length
    ? profile.customGramPresets
    : APP_CONFIG.defaults.gramPresets;

  const presetsForUnit: readonly number[] =
    activeUnit.kind === 'standard' && activeUnit.id === 'g'
      ? Array.from(
          new Set(
            savedItemPresets.length > 0
              ? [...savedItemPresets, ...itemServingGrams, ...baseFallbacks]
              : [...itemServingGrams, ...baseFallbacks]
          )
        ).sort((a, b) => a - b)
      : activeUnit.kind === 'standard'
        ? UNIT_BY_ID[activeUnit.id].presets
        : APP_CONFIG.defaults.servingPresets;

  const roundedCurrentGrams = Math.round(numericGrams);
  const canPinCurrentGrams =
    activeUnit.kind === 'standard' &&
    activeUnit.id === 'g' &&
    roundedCurrentGrams > 0 &&
    !savedItemPresets.includes(roundedCurrentGrams);

  const pinItemPreset = async (g: number) => {
    haptics.tap();
    const nextForFood = Array.from(new Set([...savedItemPresets, g])).sort((a, b) => a - b);
    await updateProfile({
      foodGramPresets: {
        ...(profile.foodGramPresets ?? {}),
        [activeFood.id]: nextForFood,
      },
    });
  };

  const removeItemPreset = async (g: number) => {
    haptics.tap();
    const nextForFood = savedItemPresets.filter((x) => x !== g);
    const nextMap = { ...(profile.foodGramPresets ?? {}) };
    if (nextForFood.length === 0) {
      delete nextMap[activeFood.id];
    } else {
      nextMap[activeFood.id] = nextForFood;
    }
    await updateProfile({ foodGramPresets: nextMap });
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
    const label =
      activeUnit.kind === 'standard'
        ? activeUnit.id === 'g' || activeUnit.id === 'ml'
          ? `${numericAmount}${activeUnit.label}`
          : `${numericAmount} ${activeUnit.label}`
        : numericAmount === 1
          ? activeUnit.label
          : `${numericAmount} × ${activeUnit.label}`;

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
    onLogged?.();
  };

  return (
    <BottomSheet
      open={Boolean(food)}
      onClose={onClose}
      onBack={onBack}
      size="medium"
      expandable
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
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400 active:scale-95 hover:bg-rose-500/25"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        ) : undefined
      }
    >
      <div className="space-y-3.5">
        {/* Live macro preview */}
        <div className="grid grid-cols-5 gap-1.5 text-center">
          {[
            { val: `${preview.calories}`, label: 'kcal', bg: 'rgba(255,122,47,0.12)', bar: APP_CONFIG.theme.accents.calories },
            { val: `${preview.protein}g`, label: 'P', bg: 'rgba(56,189,248,0.12)', bar: APP_CONFIG.theme.accents.protein },
            { val: `${preview.carbs}g`, label: 'C', bg: 'rgba(16,229,165,0.12)', bar: APP_CONFIG.theme.accents.carbs },
            { val: `${preview.fat}g`, label: 'F', bg: 'rgba(255,184,46,0.12)', bar: APP_CONFIG.theme.accents.fat },
            { val: `${preview.fiber}g`, label: 'Fib', bg: 'rgba(178,124,255,0.12)', bar: APP_CONFIG.theme.accents.fiber },
          ].map((m) => (
            <div
              key={m.label}
              style={{ backgroundColor: m.bg }}
              className="overflow-hidden rounded-xl pt-2 pb-1.5"
            >
              <div className="tabular text-sm font-semibold text-white">{m.val}</div>
              <div className="text-[0.7rem] font-medium text-zinc-400">{m.label}</div>
              <div className="mx-2 mt-1.5 h-0.5 rounded-full" style={{ backgroundColor: m.bar }} />
            </div>
          ))}
        </div>

        {/* All label nutrients collapsible dropdown */}
        <NutrientDetailsDropdown nutrients={preview} />

        {/* Amount input (with inline ≈grams + tiny presets dropdown) + compact unit dropdown */}
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              type="number"
              step="any"
              inputMode="decimal"
              value={amount}
              onFocus={(e) => {
                const el = e.currentTarget;
                el.select();
                requestAnimationFrame(() => el.select());
              }}
              onChange={(e) => setAmount(e.target.value)}
              className="tabular h-12 w-full rounded-xl bg-white/[0.07] pr-24 pl-3.5 text-lg font-semibold text-white focus:bg-white/[0.1] focus:outline-none"
            />
            <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1.5">
              {!(activeUnit.kind === 'standard' && activeUnit.id === 'g') && (
                <span className="tabular pointer-events-none text-[0.76rem] text-zinc-500">
                  ≈{Math.round(numericGrams)}g
                </span>
              )}
              <AmountPresetsButton
                presets={presetsForUnit}
                unitSuffix={activeUnit.kind === 'standard' ? activeUnit.label : '×'}
                currentAmount={Number(amount)}
                onSelect={(val) => setAmount(String(val))}
                savedPresets={
                  activeUnit.kind === 'standard' && activeUnit.id === 'g' ? savedItemPresets : []
                }
                pinGramsValue={canPinCurrentGrams ? roundedCurrentGrams : undefined}
                onPinGrams={(g) => void pinItemPreset(g)}
                onRemoveSaved={(g) => void removeItemPreset(g)}
              />
            </div>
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

        <button
          type="button"
          onClick={() => void handleLog()}
          disabled={numericGrams <= 0}
          aria-label={onConfirmIngredient ? 'Confirm ingredient' : 'Log food'}
          className="flex h-12 w-full items-center justify-center rounded-xl bg-[#7C6CF6] text-white active:scale-[0.98] disabled:opacity-40"
        >
          <Check className="h-5 w-5 stroke-[2.6]" />
        </button>
      </div>
    </BottomSheet>
  );
}
