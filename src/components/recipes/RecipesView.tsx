import { useCallback, useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { BookOpen, Plus, Utensils } from 'lucide-react';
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
import { IconButton } from '@/components/ui/IconButton';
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

  const empty = (icon: ReactNode, text: string) => (
    <div className="surface-card flex flex-col items-center justify-center gap-2 rounded-2xl p-8 text-center">
      {icon}
      <p className="text-sm font-medium text-zinc-300">{text}</p>
    </div>
  );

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
                setDraft({ ingredients: [] });
              } else {
                setEditingFood(null);
                setFoodSheetOpen(true);
              }
            }}
          />
        </div>

        {subTab === 'recipes' && recipes.length === 0 && empty(<BookOpen className="h-7 w-7 text-zinc-600" />, 'No recipes')}
        {subTab === 'foods' && customFoods.length === 0 && empty(<Utensils className="h-7 w-7 text-zinc-600" />, 'No custom foods')}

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
