import { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Plus, ScanBarcode, ScanText, Trash2 } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { cleanBarcode, sameBarcode } from '@/core/barcode';
import { estimateCaloriesFromMacros } from '@/core/nutrition';
import { haptics } from '@/core/haptics';
import { clearBarcodeMiss } from '@/providers/registry';
import { useAppStore } from '@/store/useAppStore';
import { BarcodeScannerSheet } from './BarcodeScannerSheet';
import { LabelScannerSheet } from './LabelScannerSheet';
import type { LabelField, ParsedLabel } from '@/core/labelParser';
import type { FoodItem, NutrientProfile, ServingOption } from '@/types/nutrition';

interface CustomFoodSheetProps {
  open: boolean;
  initialBarcode?: string;
  /** Any food to edit: custom, barcode-bound, cached remote lookup or bundled seed */
  initialFood?: FoodItem | null;
  /** Known details for a new food (e.g. name/brand from a partial remote entry) */
  prefill?: Pick<FoodItem, 'name' | 'nameHe' | 'brand'> | null;
  onClose: () => void;
  onSaved: (food: FoodItem) => void;
  onSaveAndLog: (food: FoodItem) => void;
}

type FieldKey = LabelField | 'caffeine';

const CORE_FIELDS: { key: FieldKey; label: string; step: string }[] = [
  { key: 'calories', label: 'Calories (kcal)', step: '1' },
  { key: 'protein', label: 'Protein (g)', step: '0.1' },
  { key: 'carbs', label: 'Carbs (g)', step: '0.1' },
  { key: 'fat', label: 'Fat (g)', step: '0.1' },
  { key: 'fiber', label: 'Fiber (g)', step: '0.1' },
];

const EXTRA_FIELDS: { key: FieldKey; label: string; step: string }[] = [
  { key: 'sugar', label: 'Sugar (g)', step: '0.1' },
  { key: 'addedSugar', label: 'Added Sugar (g)', step: '0.1' },
  { key: 'saturatedFat', label: 'Sat Fat (g)', step: '0.1' },
  { key: 'transFat', label: 'Trans Fat (g)', step: '0.1' },
  { key: 'cholesterol', label: 'Cholesterol (mg)', step: '1' },
  { key: 'sodium', label: 'Sodium (mg)', step: '1' },
  { key: 'potassium', label: 'Potassium (mg)', step: '1' },
  { key: 'calcium', label: 'Calcium (mg)', step: '1' },
  { key: 'iron', label: 'Iron (mg)', step: '0.1' },
  { key: 'caffeine', label: 'Caffeine (mg)', step: '1' },
];

const ALL_KEYS = [...CORE_FIELDS, ...EXTRA_FIELDS].map((f) => f.key);
const EMPTY_VALUES = Object.fromEntries(ALL_KEYS.map((k) => [k, ''])) as Record<FieldKey, string>;
const SERVING_SUFFIX_RE = /\s*\(\d+(?:\.\d+)?\s*(?:g|ml)\)\s*$/i;
const is100 = (s: ServingOption) => /^100\s*(g|ml)$/i.test(s.label.trim());

export function CustomFoodSheet({
  open,
  initialBarcode = '',
  initialFood = null,
  prefill = null,
  onClose,
  onSaved,
  onSaveAndLog,
}: CustomFoodSheetProps) {
  const { customFoods, upsertCustomFood, deleteCustomFood } = useAppStore();

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [barcode, setBarcode] = useState(initialBarcode);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [labelOpen, setLabelOpen] = useState(false);

  // Allow entering nutrition either per 100g or per serving
  const [basis, setBasis] = useState<'per100g' | 'perServing'>('per100g');
  const [servingLabel, setServingLabel] = useState('');
  const [servingGrams, setServingGrams] = useState('');
  const [vals, setVals] = useState<Record<FieldKey, string>>(EMPTY_VALUES);
  const [showMore, setShowMore] = useState(false);

  // Fields pre-filled by the label scanner, highlighted until the user reviews them
  const [scanned, setScanned] = useState<Set<FieldKey>>(new Set());
  const [scanNote, setScanNote] = useState<string | null>(null);

  const resetForm = () => {
    setName('');
    setBrand('');
    setBarcode('');
    setScannerOpen(false);
    setLabelOpen(false);
    setBasis('per100g');
    setServingLabel('');
    setServingGrams('');
    setVals(EMPTY_VALUES);
    setShowMore(false);
    setScanned(new Set());
    setScanNote(null);
  };

  useEffect(() => {
    if (!open) return;
    resetForm();
    if (initialFood) {
      setName(initialFood.name);
      setBrand(initialFood.brand ?? '');
      setBarcode(initialFood.barcode ?? '');
      const mainServing = initialFood.servings.find((s) => !is100(s));
      if (mainServing) {
        setServingLabel(mainServing.label.replace(SERVING_SUFFIX_RE, ''));
        setServingGrams(String(mainServing.grams));
      }
      const p100 = initialFood.per100g;
      const next = { ...EMPTY_VALUES };
      for (const key of ALL_KEYS) {
        const v = p100[key];
        if (v !== undefined && !(key === 'fiber' && v === 0)) next[key] = String(v);
      }
      setVals(next);
    } else {
      setName(prefill?.name ?? '');
      setBrand(prefill?.brand ?? '');
      setBarcode(initialBarcode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialFood, initialBarcode, prefill]);

  const setVal = (key: FieldKey, value: string) => {
    setVals((prev) => ({ ...prev, [key]: value }));
    if (scanned.has(key)) {
      setScanned((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  const applyLabel = (label: ParsedLabel) => {
    setLabelOpen(false);
    const filled = new Set<FieldKey>();
    setVals((prev) => {
      const next = { ...prev };
      for (const [key, value] of Object.entries(label.values) as [LabelField, number][]) {
        next[key] = String(value);
        filled.add(key);
      }
      return next;
    });
    setScanned(filled);
    if (label.basis === 'perServing') setBasis('perServing');
    else setBasis('per100g');
    if (label.servingGrams && (label.basis === 'perServing' || !servingGrams)) {
      setServingGrams(String(label.servingGrams));
    }
    if (EXTRA_FIELDS.some((f) => label.values[f.key as LabelField] !== undefined)) setShowMore(true);
    setScanNote(
      label.confidence >= 1
        ? `Read ${label.matched} values${label.basis === 'perServing' ? ' per serving' : ' per 100g'} · review and save`
        : `Read ${label.matched} values · some may be off, check the highlighted fields`
    );
  };

  const p = Number(vals.protein) || 0;
  const c = Number(vals.carbs) || 0;
  const f = Number(vals.fat) || 0;
  const estCal = estimateCaloriesFromMacros(p, c, f);

  const isStoredCustom = Boolean(initialFood && customFoods.some((x) => x.id === initialFood.id));
  const barcodeOwner = cleanBarcode(barcode)
    ? customFoods.find((x) => x.id !== initialFood?.id && sameBarcode(x.barcode, barcode))
    : undefined;

  const buildFood = (): FoodItem | null => {
    if (!name.trim()) return null;

    const sGrams = Number(servingGrams) || 0;
    const factor = basis === 'perServing' && sGrams > 0 ? 100 / sGrams : 1;
    const norm = (key: FieldKey) => {
      const raw = vals[key].trim();
      if (!raw) return undefined;
      const n = Number(raw);
      return Number.isFinite(n) ? Math.round(n * factor * 10) / 10 : undefined;
    };

    const rawCal = vals.calories.trim() ? Number(vals.calories) || 0 : estCal;
    const per100g: NutrientProfile = {
      // Nutrients the form does not expose (vitamins etc.) survive an edit
      ...(initialFood?.per100g ?? {}),
      calories: Math.round(rawCal * factor),
      protein: Math.round(p * factor * 10) / 10,
      carbs: Math.round(c * factor * 10) / 10,
      fat: Math.round(f * factor * 10) / 10,
      fiber: norm('fiber') ?? 0,
    };
    for (const { key } of EXTRA_FIELDS) {
      (per100g as unknown as Record<string, number | undefined>)[key] = norm(key);
    }

    // Rebuild the main serving from the form; keep any additional servings the food already had
    const servings: ServingOption[] = [];
    if (sGrams > 0) {
      const label = servingLabel.trim()
        ? `${servingLabel.trim()} (${sGrams}g)`
        : `1 serving (${sGrams}g)`;
      servings.push({ id: 'custom_serving', label, grams: sGrams, isDefault: true });
    }
    const prevServings = initialFood?.servings ?? [];
    const prevMain = prevServings.find((s) => !is100(s));
    for (const s of prevServings) {
      if (s === prevMain || is100(s)) continue;
      servings.push({ ...s, isDefault: false });
    }
    const base100 = prevServings.find(is100) ?? { id: '100g', label: '100g', grams: 100 };
    servings.push({ ...base100, isDefault: servings.length === 0 });

    const trimmedName = name.trim();
    return {
      // Keeping the id means existing log entries, recipes and remembered portions
      // keep pointing at the edited food, and it shadows the remote/bundled original.
      id: initialFood?.id ?? `custom_${Date.now()}`,
      name: trimmedName,
      nameHe:
        initialFood?.nameHe && initialFood.nameHe !== trimmedName
          ? initialFood.nameHe
          : prefill?.nameHe && prefill.nameHe !== trimmedName
            ? prefill.nameHe
            : undefined,
      brand: brand.trim() || undefined,
      barcode: cleanBarcode(barcode) || undefined,
      source: 'custom',
      isCustom: true,
      userEdited: true,
      origin: initialFood?.origin ?? (scanNote ? 'label-scan' : 'manual'),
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
    if (food.barcode) clearBarcodeMiss(food.barcode);
    resetForm();
    if (andLog) {
      onSaveAndLog(food);
    } else {
      onSaved(food);
    }
  };

  const inputCls =
    'glass-input w-full rounded-xl px-3 py-2.5 text-sm text-white placeholder:text-zinc-500';
  const scannedCls = 'ring-1 ring-[#A78BFA]/70';
  const canSubmit = Boolean(name.trim()) && (basis === 'per100g' || Number(servingGrams) > 0);
  const boundFromMiss = !initialFood && Boolean(initialBarcode);

  // Once a value is typed the placeholder is gone, so a compact trailing label keeps
  // every number identifiable (essential when reviewing scanned or edited foods).
  const numberInput = (field: { key: FieldKey; label: string; step: string }) => (
    <div key={field.key} className="relative">
      <input
        type="number"
        step={field.step}
        inputMode="decimal"
        value={vals[field.key]}
        onChange={(e) => setVal(field.key, e.target.value)}
        placeholder={
          field.key === 'calories' && estCal > 0 ? `Auto: ${estCal} kcal` : field.label
        }
        aria-label={field.label}
        className={`${inputCls} tabular ${vals[field.key] ? 'pr-[5.6rem]' : ''} ${
          scanned.has(field.key) ? scannedCls : ''
        }`}
      />
      {vals[field.key] && (
        <span className="pointer-events-none absolute top-1/2 right-3 max-w-[5rem] -translate-y-1/2 truncate text-[0.68rem] text-zinc-500">
          {field.label.replace(/[()]/g, '')}
        </span>
      )}
    </div>
  );

  return (
    <>
    <BottomSheet
      open={open}
      onClose={onClose}
      size="tall"
      keepMounted
      title={initialFood ? 'Edit Food' : 'New Food'}
      subtitle={
        initialFood && !isStoredCustom ? 'Saved as your own copy' : undefined
      }
      headerRight={
        initialFood && isStoredCustom ? (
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
        ) : undefined
      }
      tall
      footer={
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void handleAction(false)}
            aria-label="Save food"
            className="glass-btn flex h-12 items-center justify-center rounded-2xl text-white active:scale-[0.98] disabled:opacity-40"
          >
            <Check className="h-5 w-5 stroke-[2.6]" />
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void handleAction(true)}
            aria-label="Log food"
            className="glass-accent-violet flex h-12 items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold text-white active:scale-[0.98] disabled:opacity-40"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Log</span>
          </button>
        </div>
      }
    >
      <div className="space-y-3.5">
        {/* Offline label scan: pre-fills the nutrition fields for a quick review */}
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            setLabelOpen(true);
          }}
          className="glass-tile-violet flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left active:scale-[0.99]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#D4CCFF]">
            <ScanText className="h-4.5 w-4.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-white">Scan nutrition label</span>
            <span className="block truncate text-[0.74rem] text-zinc-300/80">
              {scanNote ??
                (boundFromMiss
                  ? `Barcode ${initialBarcode} isn't known yet · scan once, saved for next time`
                  : 'Fill the values from a photo · works offline')}
            </span>
          </span>
        </button>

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
        <div className="space-y-1.5">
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
          {barcodeOwner && (
            <p className="px-1 text-[0.72rem] text-amber-300/90">
              This barcode is on <span dir="auto">“{barcodeOwner.name}”</span>. Saving moves it to this food.
            </p>
          )}
        </div>

        {/* Serving definition */}
        <div className="grid grid-cols-2 gap-2">
          <input
            dir="auto"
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
          {(
            [
              { id: 'per100g', label: 'Per 100g' },
              { id: 'perServing', label: 'Per Serving' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                haptics.tap();
                setBasis(opt.id);
              }}
              className={`rounded-lg py-2 text-xs font-semibold ${
                basis === opt.id ? 'bg-white/15 text-white' : 'text-zinc-400'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Core macros */}
        <div className="grid grid-cols-2 gap-2">{CORE_FIELDS.map(numberInput)}</div>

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
              {EXTRA_FIELDS.map(numberInput)}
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
    {(open || labelOpen) && (
      <LabelScannerSheet
        open={labelOpen}
        onClose={() => setLabelOpen(false)}
        onParsed={applyLabel}
      />
    )}
    </>
  );
}
