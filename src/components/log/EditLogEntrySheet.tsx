import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Trash2 } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { scaleNutrients } from '@/core/nutrition';
import { fromGrams, MEASUREMENT_UNITS, toGrams, UNIT_BY_ID, type MeasurementUnitId } from '@/core/units';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FloatingSelect } from '@/components/ui/FloatingSelect';
import { TimeSlotPicker } from '@/components/ui/TimeSlotPicker';
import { AmountPresetsButton } from '@/components/food/AmountPresetsButton';
import { NutrientDetailsDropdown } from '@/components/food/NutrientDetailsDropdown';
import type { FoodLogEntry, NutrientProfile } from '@/types/nutrition';

interface EditLogEntrySheetProps {
  entry: FoodLogEntry | null;
  onClose: () => void;
}

/** Reconstruct per-100g base from an existing log entry so scaling stays exact */
function derivePer100g(entry: FoodLogEntry): NutrientProfile {
  const g = Math.max(1, entry.grams);
  const factor = 100 / g;
  const n = entry.nutrients;
  const scaleOpt = (v?: number) => (v !== undefined ? Math.round(v * factor * 10) / 10 : undefined);
  return {
    calories: Math.round(n.calories * factor),
    protein: Math.round(n.protein * factor * 10) / 10,
    carbs: Math.round(n.carbs * factor * 10) / 10,
    fat: Math.round(n.fat * factor * 10) / 10,
    fiber: Math.round(n.fiber * factor * 10) / 10,
    sugar: scaleOpt(n.sugar),
    addedSugar: scaleOpt(n.addedSugar),
    saturatedFat: scaleOpt(n.saturatedFat),
    monounsaturatedFat: scaleOpt(n.monounsaturatedFat),
    polyunsaturatedFat: scaleOpt(n.polyunsaturatedFat),
    transFat: scaleOpt(n.transFat),
    cholesterol: scaleOpt(n.cholesterol),
    sodium: scaleOpt(n.sodium),
    potassium: scaleOpt(n.potassium),
    calcium: scaleOpt(n.calcium),
    iron: scaleOpt(n.iron),
    magnesium: scaleOpt(n.magnesium),
    zinc: scaleOpt(n.zinc),
    vitaminD: scaleOpt(n.vitaminD),
    vitaminC: scaleOpt(n.vitaminC),
    vitaminA: scaleOpt(n.vitaminA),
    vitaminB12: scaleOpt(n.vitaminB12),
    folate: scaleOpt(n.folate),
    caffeine: scaleOpt(n.caffeine),
    alcohol: scaleOpt(n.alcohol),
  };
}

export function EditLogEntrySheet({ entry, onClose }: EditLogEntrySheetProps) {
  const { addFoodLog, deleteFoodLog, copyFoodLogsToDate, profile, updateProfile } = useAppStore();
  // Keep last entry mounted during BottomSheet exit animation so AnimatePresence runs smoothly
  const lastEntryRef = useRef<FoodLogEntry | null>(null);
  if (entry) lastEntryRef.current = entry;
  const activeEntry = entry ?? lastEntryRef.current;

  const [unitId, setUnitId] = useState<MeasurementUnitId>('g');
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
    setUnitId('g');
    setAmount(String(entry.grams));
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
  const per100g = isQuick ? null : derivePer100g(activeEntry);
  const activeUnit = UNIT_BY_ID[unitId];
  const numericAmount = Math.max(0, Number(amount) || 0);
  const numericGrams = toGrams(numericAmount, activeUnit.gramsPerUnit);

  const preview: NutrientProfile = isQuick
    ? {
        calories: Math.round(Number(qCal) || 0),
        protein: Math.round((Number(qP) || 0) * 10) / 10,
        carbs: Math.round((Number(qC) || 0) * 10) / 10,
        fat: Math.round((Number(qF) || 0) * 10) / 10,
        fiber: Math.round((Number(qFib) || 0) * 10) / 10,
      }
    : scaleNutrients(per100g!, numericGrams);

  const savedItemPresets = profile.foodGramPresets?.[activeEntry.foodId] ?? [];
  const baseFallbacks = profile.customGramPresets?.length
    ? profile.customGramPresets
    : APP_CONFIG.defaults.gramPresets;

  const presets: readonly number[] =
    unitId === 'g'
      ? Array.from(new Set([...savedItemPresets, ...baseFallbacks])).sort((a, b) => a - b)
      : activeUnit.presets;

  const roundedCurrentGrams = Math.round(numericGrams);
  const canPinCurrentGrams =
    unitId === 'g' &&
    roundedCurrentGrams > 0 &&
    !presets.includes(roundedCurrentGrams);

  const pinItemPreset = async (g: number) => {
    haptics.tap();
    const nextForFood = Array.from(new Set([...savedItemPresets, g])).sort((a, b) => a - b);
    await updateProfile({
      foodGramPresets: {
        ...(profile.foodGramPresets ?? {}),
        [activeEntry.foodId]: nextForFood,
      },
    });
  };

  const removeItemPreset = async (g: number) => {
    haptics.tap();
    const nextForFood = savedItemPresets.filter((x) => x !== g);
    const nextMap = { ...(profile.foodGramPresets ?? {}) };
    if (nextForFood.length === 0) {
      delete nextMap[activeEntry.foodId];
    } else {
      nextMap[activeEntry.foodId] = nextForFood;
    }
    await updateProfile({ foodGramPresets: nextMap });
  };

  const switchUnit = (nextId: MeasurementUnitId) => {
    haptics.tap();
    if (nextId === unitId) return;
    const nextUnit = UNIT_BY_ID[nextId];
    setAmount(String(fromGrams(numericGrams, nextUnit.gramsPerUnit)));
    setUnitId(nextId);
  };

  const handleSave = async () => {
    if (!isQuick && numericGrams <= 0) return;
    haptics.success();
    const updated: FoodLogEntry = {
      ...activeEntry,
      date: date || activeEntry.date,
      hour,
      minute,
      grams: isQuick ? 0 : Math.round(numericGrams * 10) / 10,
      servingLabel: isQuick
        ? 'Quick'
        : activeUnit.id === 'g' || activeUnit.id === 'ml'
          ? `${numericAmount}${activeUnit.label}`
          : `${numericAmount} ${activeUnit.label}`,
      quantity: numericAmount,
      nutrients: preview,
    };
    await addFoodLog(updated);
    onClose();
  };

  const handleDuplicate = async () => {
    haptics.tap();
    await copyFoodLogsToDate([activeEntry], date || activeEntry.date, hour);
    onClose();
  };

  const handleDelete = async () => {
    haptics.delete();
    await deleteFoodLog(activeEntry.id);
    onClose();
  };

  const accents = APP_CONFIG.theme.accents;

  return (
    <BottomSheet
      open={Boolean(entry)}
      onClose={onClose}
      size="medium"
      expandable
      keepMounted
      title={activeEntry.foodName}
      subtitle={[activeEntry.foodNameHe, activeEntry.brand].filter(Boolean).join(' · ')}
      headerRight={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleDuplicate()}
            aria-label="Duplicate entry"
            title="Duplicate"
            className="glass-btn flex h-9 w-9 items-center justify-center rounded-xl text-zinc-200 active:scale-95 hover:text-white"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleDelete()}
            aria-label="Delete entry"
            title="Delete"
            className="glass-btn-rose flex h-9 w-9 items-center justify-center rounded-xl text-rose-300 active:scale-95 hover:text-rose-200"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      }
    >
      <div className="space-y-3.5">
        {/* Live macro breakdown */}
        <div className="grid grid-cols-5 gap-1.5 text-center">
          {[
            { val: `${preview.calories}`, label: 'kcal', cls: 'glass-tile-coral', bar: accents.calories },
            { val: `${preview.protein}g`, label: 'P', cls: 'glass-tile-sky', bar: accents.protein },
            { val: `${preview.carbs}g`, label: 'C', cls: 'glass-tile-emerald', bar: accents.carbs },
            { val: `${preview.fat}g`, label: 'F', cls: 'glass-tile-amber', bar: accents.fat },
            { val: `${preview.fiber}g`, label: 'Fib', cls: 'glass-tile-violet', bar: accents.fiber },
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
            <div>
              <label className="text-[0.7rem] text-zinc-500 uppercase">Calories</label>
              <input
                type="number"
                value={qCal}
                onFocus={(e) => {
                  const el = e.currentTarget;
                  el.select();
                  requestAnimationFrame(() => el.select());
                }}
                onChange={(e) => setQCal(e.target.value)}
                className="glass-input tabular mt-1 w-full rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-[0.7rem] text-zinc-500 uppercase">Protein (g)</label>
              <input
                type="number"
                step="0.5"
                value={qP}
                onFocus={(e) => {
                  const el = e.currentTarget;
                  el.select();
                  requestAnimationFrame(() => el.select());
                }}
                onChange={(e) => setQP(e.target.value)}
                className="glass-input tabular mt-1 w-full rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-[0.7rem] text-zinc-500 uppercase">Carbs (g)</label>
              <input
                type="number"
                step="0.5"
                value={qC}
                onFocus={(e) => {
                  const el = e.currentTarget;
                  el.select();
                  requestAnimationFrame(() => el.select());
                }}
                onChange={(e) => setQC(e.target.value)}
                className="glass-input tabular mt-1 w-full rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-[0.7rem] text-zinc-500 uppercase">Fat (g)</label>
              <input
                type="number"
                step="0.5"
                value={qF}
                onFocus={(e) => {
                  const el = e.currentTarget;
                  el.select();
                  requestAnimationFrame(() => el.select());
                }}
                onChange={(e) => setQF(e.target.value)}
                className="glass-input tabular mt-1 w-full rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-[0.7rem] text-zinc-500 uppercase">Fiber (g)</label>
              <input
                type="number"
                step="0.5"
                value={qFib}
                onFocus={(e) => {
                  const el = e.currentTarget;
                  el.select();
                  requestAnimationFrame(() => el.select());
                }}
                onChange={(e) => setQFib(e.target.value)}
                className="glass-input tabular mt-1 w-full rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
          </div>
        ) : (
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
                className="glass-input tabular h-12 w-full rounded-xl pr-24 pl-3.5 text-lg font-semibold text-white"
              />
              <div className="absolute inset-y-0 right-2 flex items-center gap-1.5">
                {unitId !== 'g' && (
                  <span className="tabular pointer-events-none text-[0.76rem] text-zinc-500">
                    ≈{Math.round(numericGrams)}g
                  </span>
                )}
                <AmountPresetsButton
                  presets={presets}
                  unitSuffix={activeUnit.label}
                  currentAmount={Number(amount)}
                  onSelect={(val) => setAmount(String(val))}
                  savedPresets={unitId === 'g' ? savedItemPresets : undefined}
                  pinGramsValue={canPinCurrentGrams ? roundedCurrentGrams : undefined}
                  onPinGrams={(g) => void pinItemPreset(g)}
                  onRemoveSaved={(g) => void removeItemPreset(g)}
                />
              </div>
            </div>
            <div className="min-w-[84px] max-w-[140px] shrink-0">
              <FloatingSelect
                compact
                align="right"
                value={unitId}
                options={MEASUREMENT_UNITS.map((u) => ({
                  value: u.id,
                  label: u.label,
                }))}
                onChange={switchUnit}
              />
            </div>
          </div>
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

        <button
          type="button"
          onClick={() => void handleSave()}
          className="glass-accent-violet flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white active:scale-[0.98]"
        >
          <Check className="h-4 w-4 stroke-[2.5]" />
          <span>Save</span>
        </button>
      </div>
    </BottomSheet>
  );
}
