import { useEffect, useId, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { haptics } from '@/core/haptics';
import { afterSheetExit } from '@/core/motion';
import { computeRecipeNutrition, scaleNutrients } from '@/core/nutrition';
import { portionText } from '@/core/portions';
import { lookupBarcodeUnified } from '@/providers/registry';
import { useStorePick } from '@/store/useAppStore';
import { AnimatedRow, AnimatedRows } from '@/components/ui/AnimatedRows';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FooterIconButton } from '@/components/ui/FooterIconButton';
import { IconButton } from '@/components/ui/IconButton';
import { MacroLine } from '@/components/ui/MacroLine';
import { SubmitButton } from '@/components/ui/SubmitButton';
import { SwipeRow } from '@/components/ui/SwipeRow';
import { BarcodeScannerSheet } from '@/components/food/BarcodeScannerSheet';
import { CustomFoodSheet } from '@/components/food/CustomFoodSheet';
import { FoodSearchSheet } from '@/components/food/FoodSearchSheet';
import { PortionPickerSheet } from '@/components/food/PortionPickerSheet';
import type { FoodItem, LastPortion, Recipe, RecipeIngredient } from '@/types/nutrition';

/** A saved recipe to edit, or the first ingredients of a new one */
export type RecipeDraft = Recipe | { ingredients: RecipeIngredient[] };

interface RecipeEditorSheetProps {
  /** The sheet is open while this is set */
  draft: RecipeDraft | null;
  onClose: () => void;
  onSaved?: (recipe: Recipe) => void;
  onDelete?: (id: string) => void;
}

const { accents } = APP_CONFIG.theme;
const MACRO_LETTERS = [
  { key: 'protein', letter: 'P', color: accents.protein },
  { key: 'carbs', letter: 'C', color: accents.carbs },
  { key: 'fat', letter: 'F', color: accents.fat },
] as const;

/** Name, servings and ingredients of a recipe. Foods are added with the same sheets as in the log. */
export function RecipeEditorSheet({ draft, onClose, onSaved, onDelete }: RecipeEditorSheetProps) {
  const formId = useId();
  const { recipes, upsertRecipe, customFoods, cachedFoods } = useStorePick(
    'recipes',
    'upsertRecipe',
    'customFoods',
    'cachedFoods'
  );
  const [ingSearchOpen, setIngSearchOpen] = useState(false);
  const [ingBarcodeOpen, setIngBarcodeOpen] = useState(false);
  const [ingCustomOpen, setIngCustomOpen] = useState(false);
  const [ingCustomBarcode, setIngCustomBarcode] = useState('');
  const [ingPickFood, setIngPickFood] = useState<FoodItem | null>(null);
  const [ingPickReturnToSearch, setIngPickReturnToSearch] = useState(false);
  const [editingIngId, setEditingIngId] = useState<string | null>(null);
  const [editingPortion, setEditingPortion] = useState<LastPortion | undefined>(undefined);

  // The food sheets hold long lists, so they exist only after the first opening
  const [used, setUsed] = useState(false);
  if (draft && !used) setUsed(true);

  const [name, setName] = useState('');
  const [servingsCount, setServingsCount] = useState('1');
  const [cookedWeight, setCookedWeight] = useState('');
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    if (!draft) return;
    const saved = 'id' in draft ? draft : null;
    setEditingId(saved?.id ?? null);
    setName(saved?.name ?? '');
    setServingsCount(String(saved?.servingsCount ?? (draft.ingredients.length > 0 ? 1 : 4)));
    setCookedWeight(saved?.cookedWeightGrams ? String(saved.cookedWeightGrams) : '');
    setIngredients(draft.ingredients);
  }, [draft]);

  const preview: Recipe = {
    id: editingId ?? 'draft',
    name: name || 'Draft',
    servingsCount: Number(servingsCount) || 1,
    cookedWeightGrams: cookedWeight ? Number(cookedWeight) : undefined,
    ingredients,
    createdAt: '',
    updatedAt: '',
  };
  const draftStats = computeRecipeNutrition(preview);

  const openPickIngredient = (food: FoodItem, fromSearch: boolean) => {
    setEditingIngId(null);
    setEditingPortion(undefined);
    setIngPickReturnToSearch(fromSearch);
    setIngPickFood(food);
  };

  const openEditIngredient = (ing: RecipeIngredient) => {
    haptics.tap();
    const known =
      customFoods.find((f) => f.id === ing.foodId) ??
      cachedFoods.find((f) => f.id === ing.foodId);
    const asFood: FoodItem = known ?? {
      id: ing.foodId,
      name: ing.foodName,
      nameHe: ing.foodNameHe,
      source: 'local',
      per100g: ing.per100g,
      servings: [{ id: '100g', label: '100g', grams: 100, isDefault: true }],
      updatedAt: '',
    };
    setEditingIngId(ing.id);
    setEditingPortion(ing.portion ?? { amount: ing.grams, unitKey: 'std:g', grams: ing.grams, label: `${ing.grams}g` });
    setIngPickReturnToSearch(false);
    setIngPickFood(asFood);
  };

  const confirmIngredientPortion = (portion: LastPortion) => {
    const { grams } = portion;
    if (!ingPickFood) return;
    if (editingIngId) {
      setIngredients((prev) =>
        prev.map((x) => (x.id === editingIngId ? { ...x, grams, portion } : x))
      );
    } else {
      setIngredients((prev) => [
        ...prev,
        {
          id: `ing_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          foodId: ingPickFood.id,
          foodName: ingPickFood.name,
          foodNameHe: ingPickFood.nameHe,
          grams,
          per100g: ingPickFood.per100g,
          portion,
        },
      ]);
    }
    setIngPickFood(null);
    setEditingIngId(null);
    setEditingPortion(undefined);
  };

  const handleIngBarcodeDetected = async (code: string) => {
    setIngBarcodeOpen(false);
    const result = await lookupBarcodeUnified(code, { customFoods, recipes, cachedFoods });
    if (result.status === 'found' && result.food) {
      openPickIngredient(result.food, false);
      return;
    }
    if (result.status === 'invalid') return;
    setIngCustomBarcode(result.barcode);
    setIngCustomOpen(true);
  };

  const saveRecipe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || ingredients.length === 0) return;
    haptics.success();
    const now = new Date().toISOString();
    const existing = recipes.find((r) => r.id === editingId);
    const recipe: Recipe = {
      ...existing,
      id: editingId ?? `rec_${Date.now()}`,
      name: name.trim(),
      servingsCount: Math.max(0.5, Number(servingsCount) || 1),
      cookedWeightGrams: cookedWeight ? Number(cookedWeight) : undefined,
      ingredients,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    onClose();
    afterSheetExit(() => {
      void upsertRecipe(recipe);
      onSaved?.(recipe);
    });
  };

  return (
    <>
      <BottomSheet
        open={Boolean(draft)}
        onClose={onClose}
        size="tall"
        footer={
          <div className="flex gap-2.5">
            {editingId && onDelete && (
              <FooterIconButton
                icon={<Trash2 />}
                label="Delete recipe"
                tone="rose"
                onClick={() => {
                  haptics.delete();
                  onClose();
                  afterSheetExit(() => onDelete(editingId));
                }}
              />
            )}
            <SubmitButton
              label="Save recipe"
              form={formId}
              disabled={!name.trim() || ingredients.length === 0}
            />
          </div>
        }
      >
        <form noValidate id={formId} onSubmit={saveRecipe} className="space-y-3.5 pb-2">
          <input
            required
            dir="auto"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Recipe name"
            className="glass-input h-11 w-full rounded-xl px-3.5 text-sm font-medium text-white placeholder:font-normal placeholder:text-zinc-500"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="section-label">
                Servings
              </label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                inputMode="decimal"
                value={servingsCount}
                onChange={(e) => setServingsCount(e.target.value)}
                className="glass-input tabular mt-1 h-11 w-full rounded-xl px-3.5 text-sm font-semibold text-white"
              />
            </div>
            <div>
              <label className="section-label">
                Cooked Weight
              </label>
              <div className="relative mt-1">
                <input
                  type="number"
                  inputMode="numeric"
                  value={cookedWeight}
                  onChange={(e) => setCookedWeight(e.target.value)}
                  placeholder={draftStats.totalGrams > 0 ? `${draftStats.totalGrams}` : 'optional'}
                  className="glass-input tabular h-11 w-full rounded-xl pr-8 pl-3.5 text-sm font-semibold text-white placeholder:font-normal placeholder:text-zinc-600"
                />
                {(cookedWeight || draftStats.totalGrams > 0) && (
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-zinc-500">
                    g
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Symmetric Per Serving / Per 100g summary card */}
          <div className="surface-card grid grid-cols-2 divide-x divide-white/[0.06] rounded-2xl">
            {(
              [
                { label: 'Per Serving', stats: draftStats.perServing },
                { label: 'Per 100g', stats: draftStats.per100g },
              ] as const
            ).map((col) => (
              <div key={col.label} className="px-3.5 py-3">
                <div className="text-[0.7rem] font-medium tracking-wider text-zinc-400 uppercase">
                  {col.label}
                </div>
                <div className="tabular mt-1 text-base leading-tight font-semibold text-white">
                  {col.stats.calories}
                  <span className="ml-1 text-[0.76rem] font-normal text-zinc-400">kcal</span>
                </div>
                <div className="tabular mt-1 flex items-center gap-2 text-[0.76rem] text-zinc-300">
                  {MACRO_LETTERS.map(({ key, letter, color }) => (
                    <span key={key}>
                      <span style={{ color: `${color}b3` }} className="mr-0.5 font-medium">
                        {letter}
                      </span>
                      {col.stats[key]}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Ingredients section using full Add Food + Portion Picker sheets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <span className="section-label">
                Ingredients{ingredients.length > 0 ? ` · ${ingredients.length}` : ''}
              </span>
              <IconButton
                icon={<Plus className="h-4 w-4 stroke-[2.5]" />}
                label="Add ingredient"
                tone="violet"
                onClick={() => {
                  haptics.tap();
                  setIngSearchOpen(true);
                }}
              />
            </div>

            {ingredients.length === 0 ? (
              <div className="rounded-2xl bg-white/[0.03] px-4 py-6 text-center text-xs text-zinc-500">
                No ingredients
              </div>
            ) : (
              <div className="-mb-1.5">
                <AnimatedRows>
                  {ingredients.map((ing) => {
                    const n = scaleNutrients(ing.per100g, ing.grams);
                    return (
                      <AnimatedRow key={ing.id} className="pb-1.5">
                        <SwipeRow
                          onDelete={() =>
                            setIngredients((prev) => prev.filter((x) => x.id !== ing.id))
                          }
                        >
                          <button
                            type="button"
                            onClick={() => openEditIngredient(ing)}
                            className="glass-tile w-full rounded-xl px-3.5 py-2.5 text-left active:scale-[0.99]"
                          >
                            <div className="flex items-baseline justify-between gap-2">
                              <span dir="auto" className="truncate text-[0.84rem] font-medium text-white">
                                {ing.foodName}
                              </span>
                              <span className="tabular shrink-0 text-[0.76rem] text-zinc-400">
                                {portionText(ing.portion?.label ?? `${Math.round(ing.grams)}g`, ing.grams)}
                              </span>
                            </div>
                            <MacroLine nutrients={n} />
                          </button>
                        </SwipeRow>
                      </AnimatedRow>
                    );
                  })}
                </AnimatedRows>
              </div>
            )}
          </div>

        </form>
      </BottomSheet>

      {used && (
        <>
          {/* Full Add Food + Portion Picker sheets reused for recipe ingredients */}
          <FoodSearchSheet
            open={ingSearchOpen}
            onClose={() => setIngSearchOpen(false)}
            onSelectFood={(food) => {
              setIngSearchOpen(false);
              openPickIngredient(food, true);
            }}
            onOpenBarcode={() => {
              setIngSearchOpen(false);
              setIngBarcodeOpen(true);
            }}
            onOpenCustomFood={() => {
              setIngSearchOpen(false);
              setIngCustomBarcode('');
              setIngCustomOpen(true);
            }}
          />

          <PortionPickerSheet
            food={ingPickFood}
            initialPortion={editingPortion}
            onBack={
              ingPickReturnToSearch
                ? () => {
                    setIngPickFood(null);
                    setIngSearchOpen(true);
                  }
                : undefined
            }
            onClose={() => {
              setIngPickFood(null);
              setEditingIngId(null);
              setEditingPortion(undefined);
            }}
            onConfirmIngredient={confirmIngredientPortion}
            onDeleteIngredient={
              editingIngId
                ? () => {
                    setIngredients((prev) => prev.filter((x) => x.id !== editingIngId));
                    setIngPickFood(null);
                    setEditingIngId(null);
                    setEditingPortion(undefined);
                  }
                : undefined
            }
          />

          <BarcodeScannerSheet
            open={ingBarcodeOpen}
            onClose={() => setIngBarcodeOpen(false)}
            onDetected={(code) => void handleIngBarcodeDetected(code)}
          />

          <CustomFoodSheet
            open={ingCustomOpen}
            initialBarcode={ingCustomBarcode}
            onClose={() => setIngCustomOpen(false)}
            onSaved={(food) => {
              setIngCustomOpen(false);
              openPickIngredient(food, false);
            }}
            onSaveAndLog={(food) => {
              setIngCustomOpen(false);
              openPickIngredient(food, false);
            }}
          />
        </>
      )}
    </>
  );
}
