import { useEffect, useState } from 'react';
import { Check, Copy, Trash2 } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { scaleNutrients } from '@/core/nutrition';
import { fromGrams, MEASUREMENT_UNITS, toGrams, UNIT_BY_ID, type MeasurementUnitId } from '@/core/units';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { TimeSlotPicker } from '@/components/ui/TimeSlotPicker';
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
  const { addFoodLog, deleteFoodLog, copyFoodLogsToDate, profile } = useAppStore();

  const [unitId, setUnitId] = useState<MeasurementUnitId>('g');
  const [amount, setAmount] = useState('100');
  const [hour, setHour] = useState(12);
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
    setDate(entry.date);
    setQCal(String(entry.nutrients.calories));
    setQP(String(entry.nutrients.protein));
    setQC(String(entry.nutrients.carbs));
    setQF(String(entry.nutrients.fat));
    setQFib(String(entry.nutrients.fiber));
  }, [entry]);

  if (!entry) return null;

  const isQuick = entry.source === 'quick' || entry.grams <= 0;
  const per100g = isQuick ? null : derivePer100g(entry);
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

  const presets =
    unitId === 'g'
      ? profile.foodGramPresets?.[entry.foodId]?.length
        ? profile.foodGramPresets[entry.foodId]!
        : profile.customGramPresets?.length
          ? profile.customGramPresets
          : APP_CONFIG.defaults.gramPresets
      : activeUnit.presets;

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
      ...entry,
      date: date || entry.date,
      hour,
      grams: isQuick ? 0 : Math.round(numericGrams * 10) / 10,
      servingLabel: isQuick ? 'Quick' : `${numericAmount} ${activeUnit.label}`,
      quantity: numericAmount,
      nutrients: preview,
    };
    await addFoodLog(updated);
    onClose();
  };

  const handleDuplicate = async () => {
    haptics.tap();
    await copyFoodLogsToDate([entry], date || entry.date, hour);
    onClose();
  };

  const handleDelete = async () => {
    haptics.delete();
    await deleteFoodLog(entry.id);
    onClose();
  };

  const accents = APP_CONFIG.theme.accents;
  const extraMicros = [
    { label: 'Sugar', val: preview.sugar, unit: 'g' },
    { label: 'Sat Fat', val: preview.saturatedFat, unit: 'g' },
    { label: 'Sodium', val: preview.sodium, unit: 'mg' },
    { label: 'Potassium', val: preview.potassium, unit: 'mg' },
    { label: 'Caffeine', val: preview.caffeine, unit: 'mg' },
  ].filter((m) => (m.val ?? 0) > 0);

  return (
    <BottomSheet
      open={Boolean(entry)}
      onClose={onClose}
      title={entry.foodName}
      subtitle={[entry.foodNameHe, entry.brand].filter(Boolean).join(' · ')}
      headerRight={
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void handleDuplicate()}
            aria-label="Duplicate entry"
            title="Duplicate"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.08] text-zinc-300 active:scale-95 hover:text-white"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleDelete()}
            aria-label="Delete entry"
            title="Delete"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-500/15 text-rose-400 active:scale-95 hover:bg-rose-500/25"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      }
    >
      <div className="space-y-3.5">
        {/* Live macro breakdown: crisp white numbers inside subtly tinted macro pills */}
        <div className="grid grid-cols-5 gap-1.5 text-center">
          {[
            { val: `${preview.calories}`, label: 'kcal', bg: 'rgba(255,138,61,0.12)', bar: accents.calories },
            { val: `${preview.protein}g`, label: 'P', bg: 'rgba(244,93,123,0.12)', bar: accents.protein },
            { val: `${preview.carbs}g`, label: 'C', bg: 'rgba(45,212,191,0.12)', bar: accents.carbs },
            { val: `${preview.fat}g`, label: 'F', bg: 'rgba(251,191,36,0.12)', bar: accents.fat },
            { val: `${preview.fiber}g`, label: 'Fib', bg: 'rgba(129,140,248,0.12)', bar: accents.fiber },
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

        {/* Extra label nutrients if present */}
        {extraMicros.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {extraMicros.map((m) => (
              <span
                key={m.label}
                className="tabular rounded-lg bg-white/[0.04] px-2 py-1 text-[11px] text-zinc-300"
              >
                <span className="text-zinc-500">{m.label} </span>
                {m.val}
                {m.unit}
              </span>
            ))}
          </div>
        )}

        {/* Portion editor OR direct quick-add macro editor */}
        {isQuick ? (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-zinc-500 uppercase">Calories</label>
              <input
                type="number"
                value={qCal}
                onChange={(e) => setQCal(e.target.value)}
                className="tabular mt-1 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-[10px] text-zinc-500 uppercase">Protein (g)</label>
              <input
                type="number"
                step="0.5"
                value={qP}
                onChange={(e) => setQP(e.target.value)}
                className="tabular mt-1 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-[10px] text-zinc-500 uppercase">Carbs (g)</label>
              <input
                type="number"
                step="0.5"
                value={qC}
                onChange={(e) => setQC(e.target.value)}
                className="tabular mt-1 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-[10px] text-zinc-500 uppercase">Fat (g)</label>
              <input
                type="number"
                step="0.5"
                value={qF}
                onChange={(e) => setQF(e.target.value)}
                className="tabular mt-1 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-[10px] text-zinc-500 uppercase">Fiber (g)</label>
              <input
                type="number"
                step="0.5"
                value={qFib}
                onChange={(e) => setQFib(e.target.value)}
                className="tabular mt-1 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <input
                type="number"
                step="any"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="tabular flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-lg font-semibold text-white focus:border-[#7C6CF6] focus:outline-none"
              />
              <div className="shrink-0 text-right">
                <div className="text-sm font-semibold text-zinc-200">{activeUnit.label}</div>
                {unitId !== 'g' && (
                  <div className="tabular text-[10px] text-zinc-500">≈ {Math.round(numericGrams)}g</div>
                )}
              </div>
            </div>

            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              {MEASUREMENT_UNITS.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => switchUnit(u.id)}
                  className={`shrink-0 rounded-xl px-3 py-2 text-xs font-semibold active:scale-95 ${
                    u.id === unitId
                      ? 'bg-[#7C6CF6] text-white'
                      : 'border border-white/10 bg-white/[0.04] text-zinc-300'
                  }`}
                >
                  {u.label}
                </button>
              ))}
            </div>

            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              {presets.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    setAmount(String(val));
                  }}
                  className={`tabular shrink-0 rounded-full border px-3.5 py-2 text-xs font-medium active:scale-95 ${
                    Number(amount) === val
                      ? 'border-[#7C6CF6] bg-[#7C6CF6]/20 text-white'
                      : 'border-white/10 bg-white/[0.03] text-zinc-300'
                  }`}
                >
                  {val}
                  {activeUnit.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Hour & Date editors */}
        <TimeSlotPicker hour={hour} onChange={setHour} />

        <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2 text-xs">
          <span className="text-zinc-400">Date</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="tabular rounded-lg bg-[#252834] px-2.5 py-1 text-xs font-medium text-white focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => void handleSave()}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#7C6CF6] py-3 text-sm font-semibold text-white active:scale-[0.98]"
        >
          <Check className="h-4 w-4 stroke-[2.5]" />
          <span>Save Changes</span>
        </button>
      </div>
    </BottomSheet>
  );
}
