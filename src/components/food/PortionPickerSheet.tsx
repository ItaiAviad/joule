import { useEffect, useState } from 'react';
import { Check, Clock } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { scaleNutrients } from '@/core/nutrition';
import { currentTimeSlot, formatHour } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '@/components/ui/BottomSheet';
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
  const { selectedDate, addFoodLog, cacheFood, profile } = useAppStore();
  const [mode, setMode] = useState<'grams' | 'serving'>('grams');
  const [grams, setGrams] = useState<string>('100');
  const [servingId, setServingId] = useState<string>('');
  const [quantity, setQuantity] = useState<string>('1');
  const [hour, setHour] = useState<number>(defaultHour ?? currentTimeSlot().hour);

  useEffect(() => {
    if (!food) return;
    const def = food.servings.find((s) => s.isDefault) ?? food.servings[0];
    if (def && def.grams !== 100) {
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
  }, [food, defaultHour]);

  if (!food) return null;

  const activeServing =
    food.servings.find((s) => s.id === servingId) ??
    food.servings[0] ?? { id: '100g', label: '100g', grams: 100 };

  const numericGrams =
    mode === 'grams'
      ? Math.max(0, Number(grams) || 0)
      : Math.max(0, (Number(quantity) || 0) * activeServing.grams);

  const preview = scaleNutrients(food.per100g, numericGrams);
  const gramPresets = profile.customGramPresets?.length
    ? profile.customGramPresets
    : APP_CONFIG.defaults.gramPresets;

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
      subtitle={[food.nameHe, food.brand, food.barcode].filter(Boolean).join(' · ')}
    >
      <div className="space-y-4">
        {/* Live macro preview banner */}
        <div className="surface-elevated grid grid-cols-5 gap-1.5 rounded-2xl p-3 text-center">
          <div>
            <div className="tabular text-base font-semibold text-white">{preview.calories}</div>
            <div className="text-[10px] text-zinc-500">kcal</div>
          </div>
          <div>
            <div className="tabular text-base font-semibold text-sky-400">{preview.protein}g</div>
            <div className="text-[10px] text-zinc-500">Protein</div>
          </div>
          <div>
            <div className="tabular text-base font-semibold text-amber-400">{preview.carbs}g</div>
            <div className="text-[10px] text-zinc-500">Carbs</div>
          </div>
          <div>
            <div className="tabular text-base font-semibold text-rose-400">{preview.fat}g</div>
            <div className="text-[10px] text-zinc-500">Fat</div>
          </div>
          <div>
            <div className="tabular text-base font-semibold text-emerald-400">{preview.fiber}g</div>
            <div className="text-[10px] text-zinc-500">Fiber</div>
          </div>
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
            Exact Grams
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
            Servings / Units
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
                className="tabular flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-lg font-semibold text-white focus:border-emerald-500/60 focus:outline-none"
              />
              <span className="text-sm font-medium text-zinc-400">grams</span>
            </div>

            {/* Fast 1-tap gram preset chips */}
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
              {gramPresets.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setGrams(String(g));
                  }}
                  className={`tabular shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                    Number(grams) === g
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                      : 'border-white/10 bg-white/[0.03] text-zinc-300'
                  }`}
                >
                  {g}g
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {/* Serving selector */}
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
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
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
                className="tabular w-28 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-lg font-semibold text-white focus:border-emerald-500/60 focus:outline-none"
              />
              <span className="text-xs text-zinc-400">
                × {activeServing.label} = <strong className="tabular text-zinc-200">{Math.round(numericGrams)}g</strong>
              </span>
            </div>

            {/* Fast multiplier chips */}
            <div className="flex gap-1.5">
              {APP_CONFIG.defaults.servingPresets.map((mult) => (
                <button
                  key={mult}
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setQuantity(String(mult));
                  }}
                  className={`tabular flex-1 rounded-full border py-1.5 text-xs font-medium transition active:scale-95 ${
                    Number(quantity) === mult
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                      : 'border-white/10 bg-white/[0.03] text-zinc-300'
                  }`}
                >
                  {mult}×
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Time slot */}
        <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Clock className="h-3.5 w-3.5" />
            <span>Log Hour</span>
          </div>
          <select
            value={hour}
            onChange={(e) => setHour(Number(e.target.value))}
            className="tabular rounded-lg bg-[#12151A] px-2.5 py-1 text-xs font-medium text-zinc-200 focus:outline-none"
          >
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {formatHour(h)}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => void handleLog()}
          disabled={numericGrams <= 0}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-semibold text-black transition active:scale-[0.98] disabled:opacity-40"
        >
          <Check className="h-4 w-4 stroke-[2.5]" />
          <span>Log {preview.calories} kcal</span>
        </button>
      </div>
    </BottomSheet>
  );
}
