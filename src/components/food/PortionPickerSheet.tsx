import { useEffect, useMemo, useState } from 'react';
import { BookmarkPlus, Check, X } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { scaleNutrients } from '@/core/nutrition';
import { currentTimeSlot } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { TimeSlotPicker } from '@/components/ui/TimeSlotPicker';
import type { FoodItem, FoodLogEntry } from '@/types/nutrition';

interface PortionPickerSheetProps {
  food: FoodItem | null;
  defaultHour?: number;
  onClose: () => void;
  onLogged: () => void;
}

export function PortionPickerSheet({
  food,
  defaultHour,
  onClose,
  onLogged,
}: PortionPickerSheetProps) {
  const { selectedDate, foodLogs, addFoodLog, cacheFood, profile, updateProfile } = useAppStore();
  const [mode, setMode] = useState<'grams' | 'serving'>('grams');
  const [grams, setGrams] = useState<string>('100');
  const [servingId, setServingId] = useState<string>('');
  const [quantity, setQuantity] = useState<string>('1');
  const [hour, setHour] = useState<number>(defaultHour ?? currentTimeSlot().hour);

  // Remember the most recent logged grams for this specific food
  const lastLogForFood = useMemo(() => {
    if (!food) return undefined;
    return foodLogs.find((l) => l.foodId === food.id && l.grams > 0);
  }, [food, foodLogs]);

  useEffect(() => {
    if (!food) return;
    const def = food.servings.find((s) => s.isDefault) ?? food.servings[0];

    if (lastLogForFood) {
      setMode('grams');
      setGrams(String(lastLogForFood.grams));
      setServingId(def?.id ?? '100g');
      setQuantity('1');
    } else if (def && def.grams !== 100) {
      setMode('serving');
      setServingId(def.id);
      setQuantity('1');
      setGrams(String(def.grams));
    } else {
      setMode('grams');
      setServingId(def?.id ?? '100g');
      setQuantity('1');
      setGrams('100');
    }
    setHour(defaultHour ?? currentTimeSlot().hour);
  }, [food, defaultHour, lastLogForFood]);

  if (!food) return null;

  const activeServing =
    food.servings.find((s) => s.id === servingId) ??
    food.servings[0] ?? { id: '100g', label: '100g', grams: 100 };

  const numericGrams =
    mode === 'grams'
      ? Math.max(0, Number(grams) || 0)
      : Math.max(0, (Number(quantity) || 0) * activeServing.grams);

  const preview = scaleNutrients(food.per100g, numericGrams);

  // Per-item saved gram presets + item's own serving weights + global fallback
  const savedItemPresets = profile.foodGramPresets?.[food.id] ?? [];
  const itemServingGrams = food.servings.map((s) => Math.round(s.grams)).filter((g) => g > 0);
  const baseFallbacks = profile.customGramPresets?.length
    ? profile.customGramPresets
    : APP_CONFIG.defaults.gramPresets;

  const effectivePresets = Array.from(
    new Set(
      savedItemPresets.length > 0
        ? [...savedItemPresets, ...itemServingGrams]
        : [...itemServingGrams, ...baseFallbacks.slice(0, 4)]
    )
  ).sort((a, b) => a - b);

  const roundedCurrentGrams = Math.round(numericGrams);
  const canPinCurrentGrams =
    mode === 'grams' &&
    roundedCurrentGrams > 0 &&
    !savedItemPresets.includes(roundedCurrentGrams);

  const pinItemPreset = async (g: number) => {
    haptics.tap();
    const nextForFood = Array.from(new Set([...savedItemPresets, g])).sort((a, b) => a - b);
    await updateProfile({
      foodGramPresets: {
        ...(profile.foodGramPresets ?? {}),
        [food.id]: nextForFood,
      },
    });
  };

  const removeItemPreset = async (g: number) => {
    haptics.tap();
    const nextForFood = savedItemPresets.filter((x) => x !== g);
    const nextMap = { ...(profile.foodGramPresets ?? {}) };
    if (nextForFood.length === 0) {
      delete nextMap[food.id];
    } else {
      nextMap[food.id] = nextForFood;
    }
    await updateProfile({ foodGramPresets: nextMap });
  };

  const handleLog = async () => {
    if (numericGrams <= 0) return;
    haptics.success();
    const now = new Date();
    const entry: FoodLogEntry = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date: selectedDate,
      hour,
      minute: defaultHour !== undefined ? 0 : now.getMinutes(),
      foodId: food.id,
      foodName: food.name,
      foodNameHe: food.nameHe,
      brand: food.brand,
      barcode: food.barcode,
      source: food.source,
      servingLabel: mode === 'grams' ? `${Math.round(numericGrams)}g` : activeServing.label,
      quantity: mode === 'grams' ? 1 : Number(quantity) || 1,
      grams: Math.round(numericGrams * 10) / 10,
      nutrients: preview,
      createdAt: now.toISOString(),
    };
    await addFoodLog(entry);
    await cacheFood(food);
    onLogged();
  };

  return (
    <BottomSheet
      open={Boolean(food)}
      onClose={onClose}
      title={food.name}
      subtitle={[food.nameHe, food.brand].filter(Boolean).join(' · ')}
    >
      <div className="space-y-3.5">
        {/* Live macro preview: crisp white numbers inside subtly tinted macro pills */}
        <div className="grid grid-cols-5 gap-1.5 text-center">
          {[
            { val: `${preview.calories}`, label: 'kcal', bg: 'rgba(255,138,61,0.12)', bar: APP_CONFIG.theme.accents.calories },
            { val: `${preview.protein}g`, label: 'P', bg: 'rgba(244,93,123,0.12)', bar: APP_CONFIG.theme.accents.protein },
            { val: `${preview.carbs}g`, label: 'C', bg: 'rgba(45,212,191,0.12)', bar: APP_CONFIG.theme.accents.carbs },
            { val: `${preview.fat}g`, label: 'F', bg: 'rgba(251,191,36,0.12)', bar: APP_CONFIG.theme.accents.fat },
            { val: `${preview.fiber}g`, label: 'Fib', bg: 'rgba(129,140,248,0.12)', bar: APP_CONFIG.theme.accents.fiber },
          ].map((m) => (
            <div
              key={m.label}
              style={{ backgroundColor: m.bg }}
              className="overflow-hidden rounded-xl border border-white/[0.07] pt-2 pb-1.5"
            >
              <div className="tabular text-sm font-semibold text-white">{m.val}</div>
              <div className="text-[10px] font-medium text-zinc-400">{m.label}</div>
              <div className="mx-2 mt-1.5 h-0.5 rounded-full" style={{ backgroundColor: m.bar }} />
            </div>
          ))}
        </div>

        {/* Mode toggle: Grams vs Servings */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white/[0.04] p-1">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              setMode('grams');
              setGrams(String(Math.round(numericGrams) || 100));
            }}
            className={`rounded-lg py-1.5 text-xs font-medium transition ${
              mode === 'grams' ? 'bg-white/15 text-white' : 'text-zinc-400'
            }`}
          >
            Grams
          </button>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              setMode('serving');
            }}
            className={`rounded-lg py-1.5 text-xs font-medium transition ${
              mode === 'serving' ? 'bg-white/15 text-white' : 'text-zinc-400'
            }`}
          >
            Servings
          </button>
        </div>

        {mode === 'grams' ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <input
                type="number"
                inputMode="decimal"
                value={grams}
                onChange={(e) => setGrams(e.target.value)}
                className="tabular flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-lg font-semibold text-white focus:border-[#5B8DEF] focus:outline-none"
              />
              {canPinCurrentGrams && (
                <button
                  type="button"
                  onClick={() => void pinItemPreset(roundedCurrentGrams)}
                  title="Save preset for this food"
                  className="flex items-center gap-1 rounded-xl border border-[#5B8DEF]/40 bg-[#5B8DEF]/15 px-3 py-2.5 text-xs font-semibold text-white transition duration-100 active:scale-95"
                >
                  <BookmarkPlus className="h-3.5 w-3.5 text-[#5B8DEF]" />
                  <span className="tabular">{roundedCurrentGrams}g</span>
                </button>
              )}
            </div>

            {/* Per-item gram preset chips */}
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {effectivePresets.map((g) => {
                const isPinned = savedItemPresets.includes(g);
                const isSelected = Number(grams) === g;
                return (
                  <div
                    key={g}
                    className={`flex shrink-0 items-center rounded-full border transition ${
                      isSelected
                        ? 'border-[#5B8DEF] bg-[#5B8DEF]/20 text-white'
                        : isPinned
                          ? 'border-white/20 bg-white/[0.08] text-zinc-100'
                          : 'border-white/10 bg-white/[0.03] text-zinc-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        setGrams(String(g));
                      }}
                      className="tabular px-3.5 py-2 text-xs font-medium active:scale-95"
                    >
                      {g}g
                    </button>
                    {isPinned && (
                      <button
                        type="button"
                        onClick={() => void removeItemPreset(g)}
                        aria-label={`Remove ${g}g preset`}
                        className="pr-2 text-zinc-400 hover:text-rose-400"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {food.servings.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setServingId(s.id);
                  }}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                    activeServing.id === s.id
                      ? 'border-[#5B8DEF] bg-[#5B8DEF]/15 text-white'
                      : 'border-white/10 bg-white/[0.03] text-zinc-300'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="number"
                step="0.25"
                inputMode="decimal"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="tabular w-28 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-lg font-semibold text-white focus:border-[#5B8DEF] focus:outline-none"
              />
              <span className="text-xs text-zinc-400">
                × {activeServing.label} = <strong className="tabular text-zinc-200">{Math.round(numericGrams)}g</strong>
              </span>
            </div>

            <div className="flex gap-1.5">
              {APP_CONFIG.defaults.servingPresets.map((mult) => (
                <button
                  key={mult}
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setQuantity(String(mult));
                  }}
                  className={`tabular flex-1 rounded-full border py-2.5 text-xs font-medium active:scale-95 ${
                    Number(quantity) === mult
                      ? 'border-[#5B8DEF] bg-[#5B8DEF]/15 text-white'
                      : 'border-white/10 bg-white/[0.03] text-zinc-300'
                  }`}
                >
                  {mult}×
                </button>
              ))}
            </div>
          </div>
        )}

        <TimeSlotPicker hour={hour} onChange={setHour} />

        <button
          type="button"
          onClick={() => void handleLog()}
          disabled={numericGrams <= 0}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3 text-sm font-semibold text-black transition duration-100 active:scale-[0.98] disabled:opacity-40"
        >
          <Check className="h-4 w-4 stroke-[2.5]" />
          <span>Log {preview.calories} kcal</span>
        </button>
      </div>
    </BottomSheet>
  );
}
