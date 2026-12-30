import { useState } from 'react';
import { Check } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { estimateCaloriesFromMacros } from '@/core/nutrition';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import type { FoodItem } from '@/types/nutrition';

interface CustomFoodSheetProps {
  open: boolean;
  initialBarcode?: string;
  onClose: () => void;
  onCreated: (food: FoodItem) => void;
}

export function CustomFoodSheet({
  open,
  initialBarcode = '',
  onClose,
  onCreated,
}: CustomFoodSheetProps) {
  const { upsertCustomFood } = useAppStore();
  const [name, setName] = useState('');
  const [nameHe, setNameHe] = useState('');
  const [brand, setBrand] = useState('');
  const [barcode, setBarcode] = useState(initialBarcode);
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [fiber, setFiber] = useState('');
  const [servingLabel, setServingLabel] = useState('');
  const [servingGrams, setServingGrams] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    haptics.success();

    const p = Number(protein) || 0;
    const c = Number(carbs) || 0;
    const f = Number(fat) || 0;
    const cal = calories ? Number(calories) : estimateCaloriesFromMacros(p, c, f);

    const servings: FoodItem['servings'] = [{ id: '100g', label: '100g', grams: 100 }];
    const sGrams = Number(servingGrams);
    if (servingLabel.trim() && sGrams > 0) {
      servings.unshift({
        id: 'custom_serving',
        label: `${servingLabel.trim()} (${sGrams}g)`,
        grams: sGrams,
        isDefault: true,
      });
    } else {
      servings[0]!.isDefault = true;
    }

    const food: FoodItem = {
      id: `custom_${Date.now()}`,
      name: name.trim(),
      nameHe: nameHe.trim() || undefined,
      brand: brand.trim() || undefined,
      barcode: barcode.trim() || undefined,
      source: 'custom',
      isCustom: true,
      per100g: {
        calories: Math.round(cal),
        protein: Math.round(p * 10) / 10,
        carbs: Math.round(c * 10) / 10,
        fat: Math.round(f * 10) / 10,
        fiber: Math.round((Number(fiber) || 0) * 10) / 10,
      },
      servings,
      updatedAt: new Date().toISOString(),
    };

    await upsertCustomFood(food);
    setName('');
    setNameHe('');
    setBrand('');
    setBarcode('');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setFiber('');
    setServingLabel('');
    setServingGrams('');
    onCreated(food);
  };

  const inputCls =
    'w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none';

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="New Custom Food"
      subtitle="Enter nutrition per 100g (Hebrew & English supported)"
    >
      <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
        <input
          required
          dir="auto"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Food name (e.g. Protein Bar)"
          className={inputCls}
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            dir="auto"
            value={nameHe}
            onChange={(e) => setNameHe(e.target.value)}
            placeholder="Hebrew name (optional)"
            className={inputCls}
          />
          <input
            dir="auto"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            placeholder="Brand (optional)"
            className={inputCls}
          />
        </div>
        <input
          inputMode="numeric"
          value={barcode}
          onChange={(e) => setBarcode(e.target.value)}
          placeholder="Barcode 729... (optional)"
          className={inputCls}
        />

        <div className="pt-1 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
          Per 100g
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            inputMode="decimal"
            value={calories}
            onChange={(e) => setCalories(e.target.value)}
            placeholder="Calories (auto if blank)"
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

        <div className="pt-1 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
          Optional Default Serving
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            value={servingLabel}
            onChange={(e) => setServingLabel(e.target.value)}
            placeholder="e.g. 1 bar / 1 scoop"
            className={inputCls}
          />
          <input
            type="number"
            inputMode="decimal"
            value={servingGrams}
            onChange={(e) => setServingGrams(e.target.value)}
            placeholder="Serving grams"
            className={`${inputCls} tabular`}
          />
        </div>

        <button
          type="submit"
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3 text-sm font-semibold text-black transition duration-100 active:scale-[0.98]"
        >
          <Check className="h-4 w-4 stroke-[2.5]" />
          <span>Save & Log Food</span>
        </button>
      </form>
    </BottomSheet>
  );
}
