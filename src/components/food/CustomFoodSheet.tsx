import { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Plus, ScanBarcode, Trash2 } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { estimateCaloriesFromMacros } from '@/core/nutrition';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { BarcodeScannerSheet } from './BarcodeScannerSheet';
import type { FoodItem, NutrientProfile } from '@/types/nutrition';

interface CustomFoodSheetProps {
  open: boolean;
  initialBarcode?: string;
  initialFood?: FoodItem | null;
  onClose: () => void;
  onSaved: (food: FoodItem) => void;
  onSaveAndLog: (food: FoodItem) => void;
}

export function CustomFoodSheet({
  open,
  initialBarcode = '',
  initialFood = null,
  onClose,
  onSaved,
  onSaveAndLog,
}: CustomFoodSheetProps) {
  const { upsertCustomFood, deleteCustomFood } = useAppStore();

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [barcode, setBarcode] = useState(initialBarcode);
  const [scannerOpen, setScannerOpen] = useState(false);

  // Allow entering nutrition either per 100g or per serving
  const [basis, setBasis] = useState<'per100g' | 'perServing'>('per100g');
  const [servingLabel, setServingLabel] = useState('');
  const [servingGrams, setServingGrams] = useState('');

  // Core macros
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [fiber, setFiber] = useState('');

  // Expandable extra label nutrients
  const [showMore, setShowMore] = useState(false);
  const [sugar, setSugar] = useState('');
  const [addedSugar, setAddedSugar] = useState('');
  const [satFat, setSatFat] = useState('');
  const [transFat, setTransFat] = useState('');
  const [cholesterol, setCholesterol] = useState('');
  const [sodium, setSodium] = useState('');
  const [potassium, setPotassium] = useState('');
  const [calcium, setCalcium] = useState('');
  const [iron, setIron] = useState('');
  const [caffeine, setCaffeine] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialFood) {
      setName(initialFood.name);
      setBrand(initialFood.brand ?? '');
      setBarcode(initialFood.barcode ?? '');
      setBasis('per100g');
      const customSrv = initialFood.servings.find((s) => s.id !== '100g');
      if (customSrv) {
        setServingLabel(customSrv.label.replace(/\s*\(\d+(?:\.\d+)?g\)\s*$/, ''));
        setServingGrams(String(customSrv.grams));
      } else {
        setServingLabel('');
        setServingGrams('');
      }
      const p100 = initialFood.per100g;
      setCalories(String(p100.calories));
      setProtein(String(p100.protein));
      setCarbs(String(p100.carbs));
      setFat(String(p100.fat));
      setFiber(p100.fiber ? String(p100.fiber) : '');
      setSugar(p100.sugar !== undefined ? String(p100.sugar) : '');
      setAddedSugar(p100.addedSugar !== undefined ? String(p100.addedSugar) : '');
      setSatFat(p100.saturatedFat !== undefined ? String(p100.saturatedFat) : '');
      setTransFat(p100.transFat !== undefined ? String(p100.transFat) : '');
      setCholesterol(p100.cholesterol !== undefined ? String(p100.cholesterol) : '');
      setSodium(p100.sodium !== undefined ? String(p100.sodium) : '');
      setPotassium(p100.potassium !== undefined ? String(p100.potassium) : '');
      setCalcium(p100.calcium !== undefined ? String(p100.calcium) : '');
      setIron(p100.iron !== undefined ? String(p100.iron) : '');
      setCaffeine(p100.caffeine !== undefined ? String(p100.caffeine) : '');
      setShowMore(false);
    } else {
      resetForm();
      setBarcode(initialBarcode);
    }
  }, [open, initialFood, initialBarcode]);

  const p = Number(protein) || 0;
  const c = Number(carbs) || 0;
  const f = Number(fat) || 0;
  const estCal = estimateCaloriesFromMacros(p, c, f);

  const resetForm = () => {
    setName('');
    setBrand('');
    setBarcode('');
    setScannerOpen(false);
    setBasis('per100g');
    setServingLabel('');
    setServingGrams('');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setFiber('');
    setShowMore(false);
    setSugar('');
    setAddedSugar('');
    setSatFat('');
    setTransFat('');
    setCholesterol('');
    setSodium('');
    setPotassium('');
    setCalcium('');
    setIron('');
    setCaffeine('');
  };

  const buildFood = (): FoodItem | null => {
    if (!name.trim()) return null;

    const sGrams = Number(servingGrams) || 0;
    const factor = basis === 'perServing' && sGrams > 0 ? 100 / sGrams : 1;
    const norm = (val: string) => {
      if (!val.trim()) return undefined;
      const n = Number(val);
      return Number.isFinite(n) ? Math.round(n * factor * 10) / 10 : undefined;
    };

    const rawCal = calories.trim() ? Number(calories) || 0 : estCal;
    const per100g: NutrientProfile = {
      calories: Math.round(rawCal * factor),
      protein: Math.round(p * factor * 10) / 10,
      carbs: Math.round(c * factor * 10) / 10,
      fat: Math.round(f * factor * 10) / 10,
      fiber: Math.round((Number(fiber) || 0) * factor * 10) / 10,
      sugar: norm(sugar),
      addedSugar: norm(addedSugar),
      saturatedFat: norm(satFat),
      transFat: norm(transFat),
      cholesterol: norm(cholesterol),
      sodium: norm(sodium),
      potassium: norm(potassium),
      calcium: norm(calcium),
      iron: norm(iron),
      caffeine: norm(caffeine),
    };

    const servings: FoodItem['servings'] = [{ id: '100g', label: '100g', grams: 100 }];
    if (sGrams > 0) {
      const label = servingLabel.trim()
        ? `${servingLabel.trim()} (${sGrams}g)`
        : `1 serving (${sGrams}g)`;
      servings.unshift({
        id: 'custom_serving',
        label,
        grams: sGrams,
        isDefault: true,
      });
    } else {
      servings[0]!.isDefault = true;
    }

    return {
      id: initialFood?.id ?? `custom_${Date.now()}`,
      name: name.trim(),
      brand: brand.trim() || undefined,
      barcode: barcode.trim() || undefined,
      source: 'custom',
      isCustom: true,
      per100g,
      servings,
      updatedAt: new Date().toISOString(),
    };
  };

  const handleAction = async (andLog: boolean) => {
    const food = buildFood();
    if (!food) return;
    haptics.success();
    await upsertCustomFood(food);
    resetForm();
    if (andLog) {
      onSaveAndLog(food);
    } else {
      onSaved(food);
    }
  };

  const inputCls =
    'glass-input w-full rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-zinc-500';
  const canSubmit = Boolean(name.trim()) && (basis === 'per100g' || Number(servingGrams) > 0);

  return (
    <>
    <BottomSheet
      open={open}
      onClose={onClose}
      size="tall"
      keepMounted
      title={initialFood ? 'Edit Food' : 'New Food'}
      headerRight={
        <div className="flex items-center gap-1.5">
          {initialFood && (
            <button
              type="button"
              onClick={() => {
                haptics.delete();
                void deleteCustomFood(initialFood.id);
                onClose();
              }}
              aria-label="Delete food"
              className="glass-btn-rose flex h-9 w-9 items-center justify-center rounded-xl text-rose-300 active:scale-95 hover:text-rose-200"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void handleAction(true)}
            aria-label="Save and log food"
            className="glass-accent-violet flex h-9 w-9 items-center justify-center rounded-xl text-white active:scale-95 disabled:opacity-40"
          >
            <Check className="h-4 w-4 stroke-[2.6]" />
          </button>
        </div>
      }
      tall
      footer={
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void handleAction(false)}
            className="glass-btn flex h-12 items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold text-white active:scale-[0.98] disabled:opacity-40"
          >
            <Check className="h-4 w-4" />
            <span>Save</span>
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void handleAction(true)}
            className="glass-accent-violet flex h-12 items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold text-white active:scale-[0.98] disabled:opacity-40"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Save &amp; Log</span>
          </button>
        </div>
      }
    >
      <div className="space-y-3.5">
        {/* Identity */}
        <input
          dir="auto"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Food name"
          className={inputCls}
        />
        <div className="relative">
          <input
            dir="auto"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            placeholder="Brand"
            className={`${inputCls} pr-16`}
          />
          {!brand && (
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[0.7rem] text-zinc-600">
              optional
            </span>
          )}
        </div>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              inputMode="numeric"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="Barcode"
              className={`${inputCls} tabular pr-16`}
            />
            {!barcode && (
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[0.7rem] text-zinc-600">
                optional
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              setScannerOpen(true);
            }}
            aria-label="Scan barcode"
            title="Scan barcode"
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-[#221E32] text-[#C4B5FD] active:scale-95 hover:bg-[#2B2540]"
          >
            <ScanBarcode className="h-4 w-4" />
          </button>
        </div>

        {/* Serving definition */}
        <div className="grid grid-cols-2 gap-2">
          <input
            value={servingLabel}
            onChange={(e) => setServingLabel(e.target.value)}
            placeholder="Serving (e.g. 1 bar)"
            className={inputCls}
          />
          <input
            type="number"
            inputMode="decimal"
            value={servingGrams}
            onChange={(e) => setServingGrams(e.target.value)}
            placeholder="Serving weight (g)"
            className={`${inputCls} tabular`}
          />
        </div>

        {/* Nutrition entry basis toggle */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white/[0.04] p-1">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              setBasis('per100g');
            }}
            className={`rounded-lg py-2 text-xs font-semibold ${
              basis === 'per100g' ? 'bg-white/15 text-white' : 'text-zinc-400'
            }`}
          >
            Per 100g
          </button>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              setBasis('perServing');
            }}
            className={`rounded-lg py-2 text-xs font-semibold ${
              basis === 'perServing' ? 'bg-white/15 text-white' : 'text-zinc-400'
            }`}
          >
            Per Serving
          </button>
        </div>

        {/* Core macros */}
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            inputMode="decimal"
            value={calories}
            onChange={(e) => setCalories(e.target.value)}
            placeholder={estCal > 0 ? `Auto: ${estCal} kcal` : 'Calories (kcal)'}
            className={`${inputCls} tabular`}
          />
          <input
            type="number"
            step="0.1"
            inputMode="decimal"
            value={protein}
            onChange={(e) => setProtein(e.target.value)}
            placeholder="Protein (g)"
            className={`${inputCls} tabular`}
          />
          <input
            type="number"
            step="0.1"
            inputMode="decimal"
            value={carbs}
            onChange={(e) => setCarbs(e.target.value)}
            placeholder="Carbs (g)"
            className={`${inputCls} tabular`}
          />
          <input
            type="number"
            step="0.1"
            inputMode="decimal"
            value={fat}
            onChange={(e) => setFat(e.target.value)}
            placeholder="Fat (g)"
            className={`${inputCls} tabular`}
          />
          <input
            type="number"
            step="0.1"
            inputMode="decimal"
            value={fiber}
            onChange={(e) => setFiber(e.target.value)}
            placeholder="Fiber (g)"
            className={`${inputCls} tabular`}
          />
        </div>

        {/* Collapsible extra label nutrients */}
        <div className="surface-card rounded-2xl">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              setShowMore((v) => !v);
            }}
            className="flex h-11 w-full items-center justify-between px-3.5 text-xs font-semibold text-zinc-300"
          >
            <span>More Nutrients</span>
            {showMore ? (
              <ChevronUp className="h-4 w-4 text-zinc-500" />
            ) : (
              <ChevronDown className="h-4 w-4 text-zinc-500" />
            )}
          </button>

          {showMore && (
            <div className="grid grid-cols-2 gap-2 border-t border-white/[0.06] p-3">
              <input type="number" step="0.1" value={sugar} onChange={(e) => setSugar(e.target.value)} placeholder="Sugar (g)" className={`${inputCls} tabular`} />
              <input type="number" step="0.1" value={addedSugar} onChange={(e) => setAddedSugar(e.target.value)} placeholder="Added Sugar (g)" className={`${inputCls} tabular`} />
              <input type="number" step="0.1" value={satFat} onChange={(e) => setSatFat(e.target.value)} placeholder="Sat Fat (g)" className={`${inputCls} tabular`} />
              <input type="number" step="0.1" value={transFat} onChange={(e) => setTransFat(e.target.value)} placeholder="Trans Fat (g)" className={`${inputCls} tabular`} />
              <input type="number" step="1" value={cholesterol} onChange={(e) => setCholesterol(e.target.value)} placeholder="Cholesterol (mg)" className={`${inputCls} tabular`} />
              <input type="number" step="1" value={sodium} onChange={(e) => setSodium(e.target.value)} placeholder="Sodium (mg)" className={`${inputCls} tabular`} />
              <input type="number" step="1" value={potassium} onChange={(e) => setPotassium(e.target.value)} placeholder="Potassium (mg)" className={`${inputCls} tabular`} />
              <input type="number" step="1" value={calcium} onChange={(e) => setCalcium(e.target.value)} placeholder="Calcium (mg)" className={`${inputCls} tabular`} />
              <input type="number" step="0.1" value={iron} onChange={(e) => setIron(e.target.value)} placeholder="Iron (mg)" className={`${inputCls} tabular`} />
              <input type="number" step="1" value={caffeine} onChange={(e) => setCaffeine(e.target.value)} placeholder="Caffeine (mg)" className={`${inputCls} tabular`} />
            </div>
          )}
        </div>
      </div>
    </BottomSheet>
    <BarcodeScannerSheet
      open={scannerOpen}
      onClose={() => setScannerOpen(false)}
      onDetected={(code) => {
        setBarcode(code);
        setScannerOpen(false);
      }}
    />
    </>
  );
}
