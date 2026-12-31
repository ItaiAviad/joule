import { useState } from 'react';
import { AnimatedRow, AnimatedRows } from '@/components/ui/AnimatedRows';
import { MacroLine } from '@/components/ui/MacroLine';
import { IconButton } from '@/components/ui/IconButton';
import { SubmitButton } from '@/components/ui/SubmitButton';
import { Segmented } from '@/components/ui/Segmented';
import { BookOpen, Plus, Trash2, Utensils } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { computeRecipeNutrition, recipeToFoodItem, scaleNutrients } from '@/core/nutrition';
import { lookupBarcodeUnified } from '@/providers/registry';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FooterIconButton } from '@/components/ui/FooterIconButton';
import { SwipeRow } from '@/components/ui/SwipeRow';
import { BarcodeScannerSheet } from '@/components/food/BarcodeScannerSheet';
import { CustomFoodSheet } from '@/components/food/CustomFoodSheet';
import { FoodSearchSheet } from '@/components/food/FoodSearchSheet';
import { PortionPickerSheet } from '@/components/food/PortionPickerSheet';
import type { FoodItem, Recipe, RecipeIngredient } from '@/types/nutrition';

interface RecipesViewProps {
  onLogRecipe: (food: FoodItem) => void;
}

export function RecipesView({ onLogRecipe }: RecipesViewProps) {
  const { recipes, upsertRecipe, deleteRecipe, customFoods, deleteCustomFood, cachedFoods } =
    useAppStore();
  const accents = APP_CONFIG.theme.accents;
  const [subTab, setSubTab] = useState<'recipes' | 'foods'>('recipes');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [foodSheetOpen, setFoodSheetOpen] = useState(false);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);
  const [ingSearchOpen, setIngSearchOpen] = useState(false);
  const [ingBarcodeOpen, setIngBarcodeOpen] = useState(false);
  const [ingCustomOpen, setIngCustomOpen] = useState(false);
  const [ingCustomBarcode, setIngCustomBarcode] = useState('');
  const [ingPickFood, setIngPickFood] = useState<FoodItem | null>(null);
  const [ingPickReturnToSearch, setIngPickReturnToSearch] = useState(false);
  const [editingIngId, setEditingIngId] = useState<string | null>(null);
  const [editingIngGrams, setEditingIngGrams] = useState<number | undefined>(undefined);

  const [name, setName] = useState('');
  const [servingsCount, setServingsCount] = useState('4');
  const [cookedWeight, setCookedWeight] = useState('');
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([]);

  const draftRecipe: Recipe = {
    id: editingId ?? 'draft',
    name: name || 'Draft',
    servingsCount: Number(servingsCount) || 1,
    cookedWeightGrams: cookedWeight ? Number(cookedWeight) : undefined,
    ingredients,
    createdAt: '',
    updatedAt: '',
  };
  const draftStats = computeRecipeNutrition(draftRecipe);

  const openNew = () => {
    setEditingId(null);
    setName('');
    setServingsCount('4');
    setCookedWeight('');
    setIngredients([]);
    setEditorOpen(true);
  };

  const openEdit = (r: Recipe) => {
    setEditingId(r.id);
    setName(r.name);
    setServingsCount(String(r.servingsCount));
    setCookedWeight(r.cookedWeightGrams ? String(r.cookedWeightGrams) : '');
    setIngredients(r.ingredients);
    setEditorOpen(true);
  };

  const openPickIngredient = (food: FoodItem, fromSearch: boolean) => {
    setEditingIngId(null);
    setEditingIngGrams(undefined);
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
    setEditingIngGrams(ing.grams);
    setIngPickReturnToSearch(false);
    setIngPickFood(asFood);
  };

  const confirmIngredientPortion = (grams: number) => {
    if (!ingPickFood) return;
    if (editingIngId) {
      setIngredients((prev) =>
        prev.map((x) => (x.id === editingIngId ? { ...x, grams } : x))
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
        },
      ]);
    }
    setIngPickFood(null);
    setEditingIngId(null);
    setEditingIngGrams(undefined);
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

  const saveRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || ingredients.length === 0) return;
    haptics.success();
    const now = new Date().toISOString();
    const recipe: Recipe = {
      id: editingId ?? `rec_${Date.now()}`,
      name: name.trim(),
      servingsCount: Math.max(0.5, Number(servingsCount) || 1),
      cookedWeightGrams: cookedWeight ? Number(cookedWeight) : undefined,
      ingredients,
      createdAt: now,
      updatedAt: now,
    };
    await upsertRecipe(recipe);
    setEditorOpen(false);
  };

  return (
    <>
    <div className="space-y-4">
      <div className="flex gap-2">
        <Segmented
          label="Library"
          options={[
            { id: 'recipes', label: 'Recipes', count: recipes.length },
            { id: 'foods', label: 'Foods', count: customFoods.length },
          ]}
          value={subTab}
          onChange={setSubTab}
          className="min-w-0 flex-1"
        />
        <IconButton
          icon={<Plus className="h-4.5 w-4.5 stroke-[2.5]" />}
          label={subTab === 'recipes' ? 'New recipe' : 'New food'}
          size="lg"
          tone="violet"
          onClick={() => {
            haptics.tap();
            if (subTab === 'recipes') {
              openNew();
            } else {
              setEditingFood(null);
              setFoodSheetOpen(true);
            }
          }}
        />
      </div>

      {subTab === 'foods' ? (
        customFoods.length === 0 ? (
          <div className="surface-card flex flex-col items-center justify-center gap-2 rounded-2xl p-8 text-center">
            <Utensils className="h-7 w-7 text-zinc-600" />
            <p className="text-sm font-medium text-zinc-300">No custom foods</p>
          </div>
        ) : (
          <div className="-mb-2">
            <AnimatedRows>
              {customFoods.map((f) => {
                const customSrv = f.servings.find((s) => s.id !== '100g');
                return (
                  <AnimatedRow key={f.id} className="pb-2">
                    <SwipeRow onDelete={() => void deleteCustomFood(f.id)}>
                      <div className="surface-card flex items-center justify-between gap-2.5 rounded-2xl px-4 py-3">
                        <button
                          type="button"
                          onClick={() => {
                            haptics.tap();
                            setEditingFood(f);
                            setFoodSheetOpen(true);
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span dir="auto" className="truncate text-[0.84rem] font-semibold text-white">
                              {f.name}
                            </span>
                            {f.brand && (
                              <span dir="auto" className="truncate text-[0.76rem] text-zinc-500">
                                {f.brand}
                              </span>
                            )}
                          </div>
                          <MacroLine nutrients={f.per100g}>
                            <span className="text-[0.7rem] text-zinc-500">
                            / 100g{customSrv ? ` · ${customSrv.label}` : ''}
                          </span>
                          </MacroLine>
                        </button>
  
                        <IconButton
                          icon={<Plus className="h-4 w-4" />}
                          label={`Log ${f.name}`}
                          size="md"
                          onClick={() => {
                            haptics.tap();
                            onLogRecipe(f);
                          }}
                        />
                      </div>
                    </SwipeRow>
                  </AnimatedRow>
                );
              })}
            </AnimatedRows>
          </div>
        )
      ) : recipes.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center gap-2 rounded-2xl p-8 text-center">
          <BookOpen className="h-7 w-7 text-zinc-600" />
          <p className="text-sm font-medium text-zinc-300">No recipes</p>
        </div>
      ) : (
        <div className="-mb-2.5">
          <AnimatedRows>
            {recipes.map((r) => {
              const stats = computeRecipeNutrition(r);
              return (
                <AnimatedRow key={r.id} className="pb-2.5">
                  <div className="surface-card rounded-2xl p-4">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(r)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div dir="auto" className="truncate text-sm font-semibold text-white">
                          {r.name}
                        </div>
                        <div className="tabular mt-0.5 text-[0.76rem] text-zinc-500">
                          {r.servingsCount} servings ({stats.servingGrams}g/srv) · {r.ingredients.length} items
                        </div>
                      </button>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            haptics.tap();
                            onLogRecipe(recipeToFoodItem(r));
                          }}
                          className="flex items-center gap-1 glass-btn rounded-xl px-3 py-1.5 text-xs font-semibold text-white active:scale-95"
                        >
                          <Utensils className="h-3.5 w-3.5" />
                          <span>Log</span>
                        </button>
                        <IconButton
                          icon={<Trash2 className="h-3.5 w-3.5" />}
                          label="Delete recipe"
                          tone="rose"
                          onClick={() => {
                            haptics.delete();
                            void deleteRecipe(r.id);
                          }}
                        />
                      </div>
                    </div>
  
                    <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-white/[0.03] px-3 py-2 text-[0.76rem]">
                      <div>
                        <span className="text-zinc-500">Per serving: </span>
                        <span className="tabular font-semibold text-zinc-200">
                          {stats.perServing.calories} kcal
                        </span>
                        <span className="tabular text-zinc-400">
                          {' '}
                          (P{stats.perServing.protein} C{stats.perServing.carbs} F{stats.perServing.fat})
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-zinc-500">Per 100g: </span>
                        <span className="tabular font-semibold text-zinc-200">
                          {stats.per100g.calories} kcal
                        </span>
                      </div>
                    </div>
                  </div>
                </AnimatedRow>
              );
            })}
          </AnimatedRows>
        </div>
      )}
    </div>

      <BottomSheet
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        size="tall"
        footer={
          <div className="flex gap-2.5">
            {editingId && (
              <FooterIconButton
                icon={<Trash2 />}
                label="Delete recipe"
                tone="rose"
                onClick={() => {
                  haptics.delete();
                  void deleteRecipe(editingId);
                  setEditorOpen(false);
                }}
              />
            )}
            <SubmitButton
              label="Save recipe"
              form="recipe-editor-form"
              disabled={!name.trim() || ingredients.length === 0}
            />
          </div>
        }
      >
        <form id="recipe-editor-form" onSubmit={(e) => void saveRecipe(e)} className="space-y-3.5 pb-2">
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
                <div className="tabular mt-1 flex items-center gap-2 text-[0.76rem]">
                  <span className="text-zinc-300">
                    <span style={{ color: `${accents.protein}b3` }} className="mr-0.5 font-medium">
                      P
                    </span>
                    {col.stats.protein}
                  </span>
                  <span className="text-zinc-300">
                    <span style={{ color: `${accents.carbs}b3` }} className="mr-0.5 font-medium">
                      C
                    </span>
                    {col.stats.carbs}
                  </span>
                  <span className="text-zinc-300">
                    <span style={{ color: `${accents.fat}b3` }} className="mr-0.5 font-medium">
                      F
                    </span>
                    {col.stats.fat}
                  </span>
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
                                {Math.round(ing.grams)}g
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
        initialGrams={editingIngGrams}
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
          setEditingIngGrams(undefined);
        }}
        onConfirmIngredient={confirmIngredientPortion}
        onDeleteIngredient={
          editingIngId
            ? () => {
                setIngredients((prev) => prev.filter((x) => x.id !== editingIngId));
                setIngPickFood(null);
                setEditingIngId(null);
                setEditingIngGrams(undefined);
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

      <CustomFoodSheet
        open={foodSheetOpen}
        initialFood={editingFood}
        onClose={() => {
          setFoodSheetOpen(false);
          setEditingFood(null);
        }}
        onSaved={() => {
          setFoodSheetOpen(false);
          setEditingFood(null);
        }}
        onSaveAndLog={(food) => {
          setFoodSheetOpen(false);
          setEditingFood(null);
          onLogRecipe(food);
        }}
      />
    </>
  );
}
