import { useCallback, useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { BookOpen, Utensils } from 'lucide-react';
import { currentTimeSlot } from '@/core/dates';
import { byUse } from '@/core/foodPrediction';
import { recipeToFoodItem } from '@/core/nutrition';
import { lastPortionsByFood } from '@/core/portions';
import { haptics } from '@/core/haptics';
import { useSettledStore } from '@/hooks/useSettledStore';
import { rankLoggedFoods } from '@/providers/registry';
import { logFood } from '@/store/logActions';
import { useAppStore, useStorePick } from '@/store/useAppStore';
import { deleteFood, deleteRecipe } from '@/store/recordActions';
import { AnimatedRow, AnimatedRows } from '@/components/ui/AnimatedRows';
import { Segmented } from '@/components/ui/Segmented';
import { CustomFoodSheet } from '@/components/food/CustomFoodSheet';
import { FoodRow } from '@/components/food/FoodRow';
import type { FoodItem, LastPortion, Recipe } from '@/types/nutrition';
import { RecipeEditorSheet, type RecipeDraft } from './RecipeEditorSheet';

interface RecipesViewProps {
  /** True while this is the visible page */
  active: boolean;
  /** "Save and log" in the food form: pick a portion */
  onLogRecipe: (food: FoodItem) => void;
}

const recipeFoodId = (recipe: Recipe) => `recipe:${recipe.id}`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const FIRST_ROWS = 15;

/** The first screen of rows shows at once; React adds the rest in small steps, so a long list opens smoothly. */
function LibraryList({ foods, renderRow }: { foods: FoodItem[]; renderRow: (food: FoodItem) => ReactNode }) {
  const shown = useDeferredValue(foods, foods.slice(0, FIRST_ROWS));
  return (
    <AnimatedRows instant={shown.length + 1 < foods.length}>
      {shown.map((food) => (
        // Rows far from the screen cost no layout or paint
        <AnimatedRow
          key={food.id}
          className="pb-1.5 [contain-intrinsic-size:auto_4rem] [content-visibility:auto]"
        >
          {renderRow(food)}
        </AnimatedRow>
      ))}
    </AnimatedRows>
  );
}

export function RecipesView({ active, onLogRecipe }: RecipesViewProps) {
  const { recipes, customFoods, cachedFoods, profile, selectedDate } = useStorePick(
    'recipes',
    'customFoods',
    'cachedFoods',
    'profile',
    'selectedDate'
  );
  const [subTab, setSubTab] = useState<'recipes' | 'foods'>('recipes');
  const [draft, setDraft] = useState<RecipeDraft | null>(null);
  const [foodSheetOpen, setFoodSheetOpen] = useState(false);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);

  // The order waits while the page is open, so a logged row does not move under the finger
  const { foodLogs: rankingLogs } = useSettledStore(['foodLogs'], active);
  const { foodLogs, lastPortions: remembered } = useSettledStore(['foodLogs', 'lastPortions']);
  const lastPortions = useMemo(() => lastPortionsByFood(foodLogs, remembered), [foodLogs, remembered]);
  const targetHour = currentTimeSlot().hour;
  const useTimeOfDay = profile.timeOfDayPrediction !== false;
  const ranks = useMemo(
    () => rankLoggedFoods(rankingLogs, { recipes, customFoods, cachedFoods }, { targetHour, targetDate: selectedDate, useTimeOfDay }),
    [recipes, customFoods, cachedFoods, rankingLogs, targetHour, selectedDate, useTimeOfDay]
  );
  const recipeFoods = useMemo(() => byUse(recipes.map(recipeToFoodItem), ranks), [recipes, ranks]);
  const foods = useMemo(() => byUse(customFoods, ranks), [customFoods, ranks]);
  const itemCounts = useMemo(
    () => new Map(recipes.map((r) => [recipeFoodId(r), plural(r.ingredients.length, 'item')])),
    [recipes]
  );

  // The rows are memoized: these never change
  const openEditor = useCallback((food: FoodItem) => {
    if (food.isRecipe) {
      setDraft(useAppStore.getState().recipes.find((r) => recipeFoodId(r) === food.id) ?? null);
    } else {
      setEditingFood(food);
      setFoodSheetOpen(true);
    }
  }, []);
  const logNow = useCallback((food: FoodItem, portion: LastPortion) => {
    logFood(food, portion, { date: useAppStore.getState().selectedDate, ...currentTimeSlot() });
  }, []);

  const removeFood = useCallback((food: FoodItem) => {
    const recipe = useAppStore.getState().recipes.find((r) => recipeFoodId(r) === food.id);
    if (recipe) deleteRecipe(recipe);
    else deleteFood(food);
  }, []);

  const add = (tab: typeof subTab) => {
    setSubTab(tab);
    if (tab === 'recipes') {
      setDraft({ ingredients: [] });
    } else {
      setEditingFood(null);
      setFoodSheetOpen(true);
    }
  };
  const [Icon, title, hint] =
    subTab === 'recipes'
      ? ([BookOpen, 'New recipe', 'Hold Recipes to add'] as const)
      : ([Utensils, 'New food', 'Hold Foods to add'] as const);

  return (
    <>
      <div className="space-y-4">
        {/* Held: a new recipe or food, as a hold on the tabs of Add food opens more */}
        <Segmented
          label="Library"
          options={[
            { id: 'recipes', label: 'Recipes', count: recipes.length },
            { id: 'foods', label: 'Foods', count: customFoods.length },
          ]}
          value={subTab}
          onChange={setSubTab}
          onHold={add}
        />

        {(subTab === 'recipes' ? recipes : customFoods).length === 0 && (
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              add(subTab);
            }}
            className="glass-tile flex w-full flex-col items-center gap-2 rounded-2xl p-8 text-center active:brightness-110"
          >
            <Icon className="h-7 w-7 text-accent-soft" />
            <span className="text-sm font-medium text-zinc-200">{title}</span>
            <span className="text-xs text-zinc-500">{hint}</span>
          </button>
        )}

        <div key={subTab} className="-mb-1.5">
          <LibraryList
            foods={subTab === 'recipes' ? recipeFoods : foods}
            renderRow={(food) => (
              <FoodRow
                food={food}
                last={lastPortions[food.id]}
                note={itemCounts.get(food.id)}
                onSelect={openEditor}
                onQuickLog={logNow}
                onDelete={removeFood}
              />
            )}
          />
        </div>
      </div>

      <RecipeEditorSheet
        draft={draft}
        onClose={() => setDraft(null)}
        onDelete={(id) => {
          const recipe = recipes.find((r) => r.id === id);
          if (recipe) deleteRecipe(recipe);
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
