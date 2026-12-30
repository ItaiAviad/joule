import { useMemo, useState } from 'react';
import { BookOpen, Plus, Search, Trash2, Utensils } from 'lucide-react';
import { computeRecipeNutrition, recipeToFoodItem } from '@/core/nutrition';
import { searchLocalInstant } from '@/providers/registry';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { BottomSheet } from '@/components/ui/BottomSheet';
import type { FoodItem, Recipe, RecipeIngredient } from '@/types/nutrition';

interface RecipesViewProps {
  onLogRecipe: (food: FoodItem) => void;
}

export function RecipesView({ onLogRecipe }: RecipesViewProps) {
  const { recipes, upsertRecipe, deleteRecipe, customFoods, cachedFoods } = useAppStore();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [nameHe, setNameHe] = useState('');
  const [servingsCount, setServingsCount] = useState('4');
  const [cookedWeight, setCookedWeight] = useState('');
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([]);
  const [ingQuery, setIngQuery] = useState('');

  const searchResults = useMemo(() => {
    if (!ingQuery.trim()) return [];
    return searchLocalInstant(ingQuery, { customFoods, recipes: [], cachedFoods }).slice(0, 6);
  }, [ingQuery, customFoods, cachedFoods]);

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
    setNameHe('');
    setServingsCount('4');
    setCookedWeight('');
    setIngredients([]);
    setIngQuery('');
    setEditorOpen(true);
  };

  const openEdit = (r: Recipe) => {
    setEditingId(r.id);
    setName(r.name);
    setNameHe(r.nameHe ?? '');
    setServingsCount(String(r.servingsCount));
    setCookedWeight(r.cookedWeightGrams ? String(r.cookedWeightGrams) : '');
    setIngredients(r.ingredients);
    setIngQuery('');
    setEditorOpen(true);
  };

  const addIngredient = (food: FoodItem) => {
    haptics.tap();
    const defaultGrams = food.servings[0]?.grams ?? 100;
    setIngredients((prev) => [
      ...prev,
      {
        id: `ing_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        foodId: food.id,
        foodName: food.name,
        foodNameHe: food.nameHe,
        grams: defaultGrams,
        per100g: food.per100g,
      },
    ]);
    setIngQuery('');
  };

  const saveRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || ingredients.length === 0) return;
    haptics.success();
    const now = new Date().toISOString();
    const recipe: Recipe = {
      id: editingId ?? `rec_${Date.now()}`,
      name: name.trim(),
      nameHe: nameHe.trim() || undefined,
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
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold text-white">Recipes</h1>
          <p className="text-xs text-zinc-500">Auto-calculated per serving & per 100g</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-black transition duration-100 active:scale-95"
        >
          <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
          <span>New Recipe</span>
        </button>
      </div>

      {recipes.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center gap-2 rounded-3xl p-8 text-center">
          <BookOpen className="h-7 w-7 text-zinc-600" />
          <p className="text-sm font-medium text-zinc-300">No recipes yet</p>
          <p className="max-w-xs text-xs text-zinc-500">
            Combine ingredients once (e.g. Protein Oats, Shakshuka, Chicken & Rice Bowl) and log by serving or exact grams.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {recipes.map((r) => {
            const stats = computeRecipeNutrition(r);
            return (
              <div key={r.id} className="surface-card rounded-2xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(r)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div dir="auto" className="truncate text-sm font-semibold text-white">
                      {r.name}
                    </div>
                    <div className="tabular mt-0.5 text-[11px] text-zinc-500">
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
                      className="flex items-center gap-1 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-400 transition active:scale-95"
                    >
                      <Utensils className="h-3.5 w-3.5" />
                      <span>Log</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        haptics.delete();
                        void deleteRecipe(r.id);
                      }}
                      aria-label="Delete recipe"
                      className="flex h-8 w-8 items-center justify-center rounded-xl text-zinc-600 hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-white/[0.03] px-3 py-2 text-[11px]">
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
            );
          })}
        </div>
      )}

      <BottomSheet
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingId ? 'Edit Recipe' : 'New Recipe'}
        tall
      >
        <form onSubmit={(e) => void saveRecipe(e)} className="space-y-3.5">
          <input
            required
            dir="auto"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Recipe name (e.g. High-Protein Oats)"
            className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
          />

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-zinc-500 uppercase">Servings</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={servingsCount}
                onChange={(e) => setServingsCount(e.target.value)}
                className="tabular mt-1 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] text-zinc-500 uppercase">
                Final Cooked Weight (g, opt)
              </label>
              <input
                type="number"
                value={cookedWeight}
                onChange={(e) => setCookedWeight(e.target.value)}
                placeholder={`Raw: ${draftStats.totalGrams}g`}
                className="tabular mt-1 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          </div>

          {/* Live nutrition summary */}
          <div className="surface-elevated grid grid-cols-2 gap-2 rounded-2xl p-3 text-xs">
            <div>
              <div className="text-[10px] text-zinc-500 uppercase">Per Serving</div>
              <div className="tabular font-semibold text-white">
                {draftStats.perServing.calories} kcal · P{draftStats.perServing.protein}g
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-zinc-500 uppercase">Per 100g</div>
              <div className="tabular font-semibold text-white">
                {draftStats.per100g.calories} kcal · P{draftStats.per100g.protein}g
              </div>
            </div>
          </div>

          {/* Add ingredient search */}
          <div className="space-y-1.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                dir="auto"
                value={ingQuery}
                onChange={(e) => setIngQuery(e.target.value)}
                placeholder="Add ingredient (search English or עברית)..."
                className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-2 pr-3 pl-9 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
            {searchResults.length > 0 && (
              <div className="space-y-1 rounded-2xl border border-white/10 bg-[#12151A] p-1.5">
                {searchResults.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => addIngredient(f)}
                    className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs hover:bg-white/[0.06]"
                  >
                    <span dir="auto" className="truncate text-zinc-200">
                      {f.name}
                    </span>
                    <span className="tabular shrink-0 text-emerald-400">
                      + {f.per100g.calories} kcal/100g
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Ingredients list */}
          <div className="space-y-1.5">
            {ingredients.map((ing) => (
              <div
                key={ing.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2"
              >
                <span dir="auto" className="min-w-0 flex-1 truncate text-xs text-zinc-200">
                  {ing.foodName}
                </span>
                <input
                  type="number"
                  value={ing.grams}
                  onChange={(e) => {
                    const g = Math.max(0, Number(e.target.value) || 0);
                    setIngredients((prev) =>
                      prev.map((x) => (x.id === ing.id ? { ...x, grams: g } : x))
                    );
                  }}
                  className="tabular w-18 rounded-lg border border-white/10 bg-black px-2 py-1 text-right text-xs text-white"
                />
                <span className="text-[11px] text-zinc-500">g</span>
                <button
                  type="button"
                  onClick={() => setIngredients((prev) => prev.filter((x) => x.id !== ing.id))}
                  className="text-zinc-500 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={!name.trim() || ingredients.length === 0}
            className="w-full rounded-xl bg-white py-3 text-sm font-semibold text-black transition duration-100 active:scale-[0.98] disabled:opacity-40"
          >
            Save Recipe
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
