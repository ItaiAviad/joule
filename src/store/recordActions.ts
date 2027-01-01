import type { WeightEntry } from '@/types/biometric';
import type { FoodItem, Recipe } from '@/types/nutrition';
import { useAppStore } from './useAppStore';
import { showUndo } from './useToast';

/**
 * Saves and deletions of foods, recipes and weigh-ins. Each one shows its toast and offers Undo,
 * the same as the logged foods in `logActions.ts`.
 */
const store = () => useAppStore.getState();
const savedWord = (existed: boolean) => (existed ? 'Updated' : 'Saved');

export function saveFood(food: FoodItem): void {
  const before = store().customFoods;
  void store().upsertCustomFood(food);
  const after = store().customFoods;
  const existed = before.some((f) => f.id === food.id);
  showUndo(savedWord(existed), () => {
    if (!existed) void store().deleteCustomFood(food.id);
    // A barcode that moved to this food goes back to its old one too
    for (const old of before) if (after.find((f) => f.id === old.id) !== old) void store().upsertCustomFood(old);
  });
}

export function deleteFood(food: FoodItem): void {
  void store().deleteCustomFood(food.id);
  showUndo('Deleted', () => void store().upsertCustomFood(food));
}

export function saveRecipe(recipe: Recipe): void {
  const old = store().recipes.find((r) => r.id === recipe.id);
  void store().upsertRecipe(recipe);
  showUndo(savedWord(Boolean(old)), () => void (old ? store().upsertRecipe(old) : store().deleteRecipe(recipe.id)));
}

export function deleteRecipe(recipe: Recipe): void {
  void store().deleteRecipe(recipe.id);
  showUndo('Deleted', () => void store().upsertRecipe(recipe));
}

/** `edited` is the weigh-in the form opened with; on another date the new one takes its place. */
export function saveWeighIn(saved: WeightEntry, edited: WeightEntry | null): void {
  const replaced = store().weightEntries.filter((w) => w.id === edited?.id || w.id === saved.id || w.date === saved.date);
  const { bodyFatPercent } = store().profile;
  if (edited && edited.id !== saved.id) void store().deleteWeightEntry(edited.id);
  void store().upsertWeightEntry(saved);
  if (saved.bodyFatPercent !== undefined) void store().updateProfile({ bodyFatPercent: saved.bodyFatPercent });
  showUndo(savedWord(replaced.length > 0), () => {
    if (!replaced.some((w) => w.id === saved.id)) void store().deleteWeightEntry(saved.id);
    for (const w of replaced) void store().upsertWeightEntry(w);
    if (saved.bodyFatPercent !== undefined) void store().updateProfile({ bodyFatPercent });
  });
}

export function deleteWeighIn(entry: WeightEntry): void {
  void store().deleteWeightEntry(entry.id);
  showUndo('Deleted', () => void store().upsertWeightEntry(entry));
}
