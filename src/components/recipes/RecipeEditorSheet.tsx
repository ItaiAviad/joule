import { useEffect, useId, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { foodDetail } from '@/core/foodDb';
import { haptics } from '@/core/haptics';
import { afterSheetExit } from '@/core/motion';
import { computeRecipeNutrition, scaleNutrients } from '@/core/nutrition';
import { portionShort } from '@/core/portions';
import { lookupBarcodeUnified } from '@/providers/registry';
import { showToast } from '@/store/useToast';
import { saveRecipe } from '@/store/recordActions';
import { useAppStore, useStorePick } from '@/store/useAppStore';
import { AnimatedRow, AnimatedRows } from '@/components/ui/AnimatedRows';
import { NumberField } from '@/components/ui/NumberField';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FooterIconButton } from '@/components/ui/FooterIconButton';
import { IconButton } from '@/components/ui/IconButton';
import { MacroLetters } from '@/components/ui/MacroLine';
import { FoodLine } from '@/components/food/FoodLine';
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

/** Name, servings and ingredients of a recipe. Foods are added with the same sheets as in the log. */
export function RecipeEditorSheet({ draft, onClose, onSaved, onDelete }: RecipeEditorSheetProps) {
  const formId = useId();
  const { recipes, customFoods, cachedFoods } = useStorePick('recipes', 'customFoods', 'cachedFoods');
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

  /** The food as it is known now */
  const knownFood = (id: string) => customFoods.find((f) => f.id === id) ?? cachedFoods.find((f) => f.id === id);

  const openEditIngredient = (ing: RecipeIngredient) => {
    haptics.tap();
    const asFood: FoodItem = knownFood(ing.foodId) ?? {
      id: ing.foodId,
      name: ing.foodName,
      nameHe: ing.foodNameHe,
      brand: ing.brand,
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
          brand: ingPickFood.brand,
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
    const result = await lookupBarcodeUnified(code, useAppStore.getState());
    if (result.status === 'found' && result.food) {
      openPickIngredient(result.food, false);
      if (result.correctedFrom) showToast('Check product');
      else if (result.doubtful) showToast('Check values');
      return;
    }
    if (result.status === 'invalid') return;
    setIngCustomBarcode(result.barcode);
    setIngCustomOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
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
      saveRecipe(recipe);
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
        <form noValidate id={formId} onSubmit={handleSave} className="space-y-3.5 pb-2">
          <input
            required
            dir="auto"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Recipe name"
            className="glass-input h-11 w-full rounded-xl px-3.5 text-sm font-medium text-white placeholder:font-normal placeholder:text-zinc-500"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <NumberField label="Servings" value={servingsCount} onChange={setServingsCount} />
            <NumberField
              label="Cooked"
              unit="g"
              value={cookedWeight}
              onChange={setCookedWeight}
              placeholder={draftStats.totalGrams > 0 ? String(draftStats.totalGrams) : undefined}
            />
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
                <div className="mt-1">
                  <MacroLetters nutrients={col.stats} />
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
                            className="glass-tile block w-full rounded-2xl px-3 py-2.5 text-left active:scale-[0.99]"
                          >
                            <FoodLine
                              name={ing.foodName}
                              detail={foodDetail({
                                name: ing.foodName,
                                nameHe: ing.foodNameHe,
                                // Older ingredients did not keep it
                                brand: ing.brand ?? knownFood(ing.foodId)?.brand,
                                source: ing.foodId.startsWith('recipe:') ? 'recipe' : 'local',
                              })}
                              portion={portionShort(ing.portion?.label ?? `${Math.round(ing.grams)}g`, ing.grams)}
                              nutrients={scaleNutrients(ing.per100g, ing.grams)}
                            />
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
