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

/**
 * Provenance of a stored food record, independent of the `source` badge.
 * Lets the foods database tell bundled seed data, remote lookups, label scans
 * and hand-typed entries apart when merging or exporting.
 */
export type FoodOrigin =
  | 'seed'        // shipped with the app build
  | 'off'         // Open Food Facts
  | 'usda'        // USDA FoodData Central
  | 'binat'       // Israel MOH BINAT
  | 'il-proxy'    // Israeli retail catalog (direct or via proxy)
  | 'label-scan'  // on-device nutrition label OCR
  | 'manual'      // typed in by the user
  | 'import';     // merged from a foods database file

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
  /** Where this record originally came from */
  origin?: FoodOrigin;
  /** Set once the user edits a record, so newer bundled seed data never overwrites it */
  userEdited?: boolean;
  /** Remote entry without usable nutrition values; needs review before logging */
  incomplete?: boolean;
  updatedAt: string; // ISO timestamp
  /** When the sources were last asked about it again (see `core/foodRefresh`) */
  checkedAt?: string;
}

/** The portion a food was last logged with (amount + unit), keyed by food id in storage */
export interface LastPortion {
  /** Amount typed in the chosen unit (e.g. 1.5) */
  amount: number;
  /** Portion picker unit key: `std:<unitId>` or `srv:<servingId>` */
  unitKey: string;
  /** Human label as logged (e.g. "150g", "2 × 1 slice (30g)") */
  label: string;
  /** Gram equivalent of the whole portion */
  grams: number;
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
  /** Unit it was measured in, as in `LastPortion.unitKey`; missing on old entries */
  unitKey?: string;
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
  brand?: string;
  grams: number;
  per100g: NutrientProfile;
  /** Amount and unit as the user entered them, such as "1 tsp"; missing means grams */
  portion?: LastPortion;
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
  /** Targets the user set for other nutrients; the rest use the catalog reference */
  other?: Partial<Record<keyof NutrientProfile, number>>;
}

/** Targets that were replaced: they apply to the days before `until` */
export interface PastTargets {
  until: string; // YYYY-MM-DD
  targets: DailyTargets;
}
