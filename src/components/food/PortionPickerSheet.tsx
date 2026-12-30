import { useEffect, useMemo, useRef, useState } from 'react';
import { BookmarkPlus, Check, X } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { scaleNutrients } from '@/core/nutrition';
import { fromGrams, MEASUREMENT_UNITS, toGrams, UNIT_BY_ID, type MeasurementUnitId } from '@/core/units';
import { currentTimeSlot } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FloatingSelect } from '@/components/ui/FloatingSelect';
import { TimeSlotPicker } from '@/components/ui/TimeSlotPicker';
import { NutrientDetailsDropdown } from '@/components/food/NutrientDetailsDropdown';
import type { FoodItem, FoodLogEntry } from '@/types/nutrition';

interface PortionPickerSheetProps {
  food: FoodItem | null;
  defaultHour?: number;
  onClose: () => void;
  onLogged: () => void;
}

type ActiveUnit =
  | { kind: 'standard'; id: MeasurementUnitId; label: string; gramsPerUnit: number }
  | { kind: 'serving'; id: string; label: string; gramsPerUnit: number };

export function PortionPickerSheet({
  food,
  defaultHour,
  onClose,
  onLogged,
}: PortionPickerSheetProps) {
  const { selectedDate, foodLogs, addFoodLog, cacheFood, profile, updateProfile } = useAppStore();
  const lastFoodRef = useRef<FoodItem | null>(null);
  if (food) lastFoodRef.current = food;
  const activeFood = food ?? lastFoodRef.current;

  const [unitKey, setUnitKey] = useState<string>('std:g');
  const [amount, setAmount] = useState<string>('100');
  const [hour, setHour] = useState<number>(defaultHour ?? currentTimeSlot().hour);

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
    if (lastLogForFood) {
      setAmount(String(lastLogForFood.grams));
    } else if (defServing && defServing.grams > 0) {
      setAmount(String(Math.round(defServing.grams)));
    } else {
      setAmount('100');
    }
    setHour(defaultHour ?? currentTimeSlot().hour);
  }, [food, defaultHour, lastLogForFood]);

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
    const now = new Date();
    const label =
      activeUnit.kind === 'standard'
        ? `${numericAmount} ${activeUnit.label}`
        : `${numericAmount} × ${activeUnit.label}`;

    const entry: FoodLogEntry = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date: selectedDate,
      hour,
      minute: defaultHour !== undefined ? 0 : now.getMinutes(),
      foodId: activeFood.id,
      foodName: activeFood.name,
      foodNameHe: activeFood.nameHe,
      brand: activeFood.brand,
      barcode: activeFood.barcode,
      source: activeFood.source,
      servingLabel: label,
      quantity: numericAmount,
      grams: Math.round(numericGrams * 10) / 10,
      nutrients: preview,
      createdAt: now.toISOString(),
    };
    await addFoodLog(entry);
    await cacheFood(activeFood);
    onLogged();
  };

  return (
    <BottomSheet
      open={Boolean(food)}
      onClose={onClose}
      title={activeFood.name}
      subtitle={[activeFood.nameHe, activeFood.brand].filter(Boolean).join(' · ')}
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
              <div className="text-[10px] font-medium text-zinc-400">{m.label}</div>
              <div className="mx-2 mt-1.5 h-0.5 rounded-full" style={{ backgroundColor: m.bar }} />
            </div>
          ))}
        </div>

        {/* All label nutrients collapsible dropdown */}
        <NutrientDetailsDropdown nutrients={preview} />

        {/* Amount input + compact unit dropdown */}
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <input
              type="number"
              step="any"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="tabular h-12 min-w-0 flex-1 rounded-xl bg-white/[0.07] px-3.5 text-lg font-semibold text-white focus:bg-white/[0.1] focus:outline-none"
            />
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
            {canPinCurrentGrams && (
              <button
                type="button"
                onClick={() => void pinItemPreset(roundedCurrentGrams)}
                title={`Pin ${roundedCurrentGrams}g preset`}
                className="flex h-12 shrink-0 items-center justify-center rounded-xl bg-white/[0.07] px-3 text-zinc-300 active:scale-95 hover:bg-white/[0.12] hover:text-white"
              >
                <BookmarkPlus className="h-4 w-4" />
              </button>
            )}
          </div>
          {!(activeUnit.kind === 'standard' && activeUnit.id === 'g') && (
            <div className="tabular text-right text-[11px] text-zinc-500">
              ≈ {Math.round(numericGrams)}g
            </div>
          )}
        </div>

        {/* Quick amount preset chips (25g / 50g / 100g / etc.) */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {presetsForUnit.map((val) => {
            const isG = activeUnit.kind === 'standard' && activeUnit.id === 'g';
            const isPinned = isG && savedItemPresets.includes(val);
            const isSelected = Number(amount) === val;
            return (
              <div
                key={val}
                className={`flex shrink-0 items-center rounded-xl ${
                  isSelected
                    ? 'bg-[#7C6CF6] text-white'
                    : isPinned
                      ? 'bg-white/[0.11] text-zinc-100'
                      : 'bg-white/[0.06] text-zinc-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setAmount(String(val));
                  }}
                  className="tabular px-3 py-2 text-xs font-medium active:scale-95"
                >
                  {val}
                  {activeUnit.kind === 'standard' ? activeUnit.label : '×'}
                </button>
                {isPinned && (
                  <button
                    type="button"
                    onClick={() => void removeItemPreset(val)}
                    aria-label={`Remove ${val}g preset`}
                    className="pr-2 text-zinc-400 hover:text-rose-400"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <TimeSlotPicker hour={hour} onChange={setHour} />

        <button
          type="button"
          onClick={() => void handleLog()}
          disabled={numericGrams <= 0}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#7C6CF6] text-sm font-semibold text-white active:scale-[0.98] disabled:opacity-40"
        >
          <Check className="h-4 w-4 stroke-[2.5]" />
          <span>Log {preview.calories} kcal</span>
        </button>
      </div>
    </BottomSheet>
  );
}
