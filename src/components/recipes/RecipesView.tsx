import { useState } from 'react';
import { BookOpen, Plus, Utensils } from 'lucide-react';
import { computeRecipeNutrition, displayAmount, recipeToFoodItem, scaleNutrients } from '@/core/nutrition';
import { resolveQuickPortion } from '@/core/portions';
import { haptics } from '@/core/haptics';
import { useStorePick } from '@/store/useAppStore';
import { showUndo } from '@/store/useToast';
import { AnimatedRow, AnimatedRows } from '@/components/ui/AnimatedRows';
import { IconButton } from '@/components/ui/IconButton';
import { Segmented } from '@/components/ui/Segmented';
import { CustomFoodSheet } from '@/components/food/CustomFoodSheet';
import type { FoodItem } from '@/types/nutrition';
import { LibraryRow } from './LibraryRow';
import { RecipeEditorSheet, type RecipeDraft } from './RecipeEditorSheet';

interface RecipesViewProps {
  onLogRecipe: (food: FoodItem) => void;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function RecipesView({ onLogRecipe }: RecipesViewProps) {
  const { recipes, upsertRecipe, deleteRecipe, customFoods, upsertCustomFood, deleteCustomFood } = useStorePick(
    'recipes',
    'upsertRecipe',
    'deleteRecipe',
    'customFoods',
    'upsertCustomFood',
    'deleteCustomFood'
  );
  const [subTab, setSubTab] = useState<'recipes' | 'foods'>('recipes');
  const [draft, setDraft] = useState<RecipeDraft | null>(null);
  const [foodSheetOpen, setFoodSheetOpen] = useState(false);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);

  const removeRecipe = (id: string) => {
    const recipe = recipes.find((r) => r.id === id);
    if (!recipe) return;
    void deleteRecipe(id);
    showUndo('Deleted', () => void upsertRecipe(recipe));
  };

  const removeFood = (food: FoodItem) => {
    void deleteCustomFood(food.id);
    showUndo('Deleted', () => void upsertCustomFood(food));
  };

  const empty = (icon: React.ReactNode, text: string) => (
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

        <div key={subTab} className="-mb-2">
          <AnimatedRows>
            {subTab === 'recipes'
              ? recipes.map((r) => {
                  const stats = computeRecipeNutrition(r);
                  return (
                    <AnimatedRow key={r.id} className="pb-2">
                      <LibraryRow
                        name={r.name}
                        meta={`${plural(r.servingsCount, 'serving')} (${displayAmount(stats.servingGrams)}g/serving) · ${plural(r.ingredients.length, 'item')}`}
                        serving={{ label: 'Per serving', calories: stats.perServing.calories }}
                        per100g={stats.per100g.calories}
                        onOpen={() => setDraft(r)}
                        onLog={() => onLogRecipe(recipeToFoodItem(r))}
                        onDelete={() => removeRecipe(r.id)}
                      />
                    </AnimatedRow>
                  );
                })
              : customFoods.map((f) => {
                  const first = resolveQuickPortion(f);
                  return (
                    <AnimatedRow key={f.id} className="pb-2">
                      <LibraryRow
                        name={f.name}
                        meta={f.brand}
                        serving={
                          first.unitKey === 'std:g'
                            ? undefined
                            : { label: first.label, calories: scaleNutrients(f.per100g, first.grams).calories }
                        }
                        per100g={f.per100g.calories}
                        onOpen={() => {
                          setEditingFood(f);
                          setFoodSheetOpen(true);
                        }}
                        onLog={() => onLogRecipe(f)}
                        onDelete={() => removeFood(f)}
                      />
                    </AnimatedRow>
                  );
                })}
          </AnimatedRows>
        </div>
      </div>

      <RecipeEditorSheet draft={draft} onClose={() => setDraft(null)} onDelete={removeRecipe} />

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
