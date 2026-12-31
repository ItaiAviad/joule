export interface NutrientProfile {
  calories: number; // kcal
  protein: number;  // g
  carbs: number;    // g
  fat: number;      // g
  fiber: number;    // g
  // Carbohydrates
  sugar?: number;       // g
  addedSugar?: number;  // g
  // Lipids
  saturatedFat?: number;       // g
  monounsaturatedFat?: number; // g
  polyunsaturatedFat?: number; // g
  transFat?: number;           // g
  cholesterol?: number;        // mg
  // Minerals & Electrolytes
  sodium?: number;      // mg
  potassium?: number;   // mg
  calcium?: number;     // mg
  iron?: number;        // mg
  magnesium?: number;   // mg
  zinc?: number;        // mg
  // Vitamins
  vitaminD?: number;    // mcg
  vitaminC?: number;    // mg
  vitaminA?: number;    // mcg
  vitaminB12?: number;  // mcg
  folate?: number;      // mcg
  // Other
  caffeine?: number;    // mg
  alcohol?: number;     // g
}

export interface ServingOption {
  id: string;
  label: string;       // e.g. "100g", "1 scoop", "1 cup", "1 container"
  grams: number;       // gram equivalent of 1 unit of this serving
  isDefault?: boolean;
}

export type FoodSource = 'local' | 'custom' | 'recipe' | 'binat' | 'off' | 'usda' | 'quick';

export interface FoodItem {
  id: string;
  name: string;
  nameHe?: string;
  brand?: string;
  barcode?: string;
  source: FoodSource;
  /** Nutrients per 100g (normalized base for exact gram & serving math) */
  per100g: NutrientProfile;
  servings: ServingOption[];
  isCustom?: boolean;
  isRecipe?: boolean;
  updatedAt: string; // ISO timestamp
}

export interface FoodLogEntry {
  id: string;
  date: string;        // YYYY-MM-DD (local)
  hour: number;        // 0..23
  minute: number;      // 0..59
  foodId: string;
  foodName: string;
  foodNameHe?: string;
  brand?: string;
  barcode?: string;
  source: FoodSource;
  /** Selected serving label (e.g. "g", "1 scoop", "1 serving") */
  servingLabel: string;
  /** Quantity of serving units */
  quantity: number;
  /** Total grams logged */
  grams: number;
  /** Snapshot of computed nutrients at log time so edits don't corrupt history */
  nutrients: NutrientProfile;
  createdAt: string;
}

export interface RecipeIngredient {
  id: string;
  foodId: string;
  foodName: string;
  foodNameHe?: string;
  grams: number;
  per100g: NutrientProfile;
}

export interface Recipe {
  id: string;
  name: string;
  nameHe?: string;
  notes?: string;
  servingsCount: number;
  /** Optional cooked/final total weight in grams; defaults to sum of ingredient grams */
  cookedWeightGrams?: number;
  ingredients: RecipeIngredient[];
  createdAt: string;
  updatedAt: string;
}

export interface DailyTargets {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
}
