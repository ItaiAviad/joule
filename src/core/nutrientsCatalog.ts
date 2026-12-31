import type { NutrientProfile } from '@/types/nutrition';

export type TrackableNutrientKey = Exclude<
  keyof NutrientProfile,
  'calories' | 'protein' | 'carbs' | 'fat'
>;

export type NutritionBarKey = Exclude<keyof NutrientProfile, 'calories'>;

export const DEFAULT_NUTRITION_CARD_BARS: NutritionBarKey[] = [
  'protein',
  'carbs',
  'fat',
  'fiber',
];

export interface NutrientMeta {
  key: TrackableNutrientKey;
  label: string;
  shortLabel: string;
  unit: string;
  section: 'Carbs & Lipids' | 'Minerals & Electrolytes' | 'Vitamins' | 'Other';
}

export const DEFAULT_HOME_NUTRIENTS: TrackableNutrientKey[] = [
  'sugar',
  'saturatedFat',
  'sodium',
  'caffeine',
];

export const TRACKABLE_NUTRIENTS: NutrientMeta[] = [
  // Carbs & Lipids
  { key: 'fiber', label: 'Dietary Fiber', shortLabel: 'Fiber', unit: 'g', section: 'Carbs & Lipids' },
  { key: 'sugar', label: 'Total Sugars', shortLabel: 'Sugar', unit: 'g', section: 'Carbs & Lipids' },
  { key: 'addedSugar', label: 'Added Sugars', shortLabel: 'Added Sugar', unit: 'g', section: 'Carbs & Lipids' },
  { key: 'saturatedFat', label: 'Saturated Fat', shortLabel: 'Sat Fat', unit: 'g', section: 'Carbs & Lipids' },
  { key: 'monounsaturatedFat', label: 'Monounsaturated Fat', shortLabel: 'Mono Fat', unit: 'g', section: 'Carbs & Lipids' },
  { key: 'polyunsaturatedFat', label: 'Polyunsaturated Fat', shortLabel: 'Poly Fat', unit: 'g', section: 'Carbs & Lipids' },
  { key: 'transFat', label: 'Trans Fat', shortLabel: 'Trans Fat', unit: 'g', section: 'Carbs & Lipids' },
  { key: 'cholesterol', label: 'Cholesterol', shortLabel: 'Cholesterol', unit: 'mg', section: 'Carbs & Lipids' },
  // Minerals & Electrolytes
  { key: 'sodium', label: 'Sodium', shortLabel: 'Sodium', unit: 'mg', section: 'Minerals & Electrolytes' },
  { key: 'potassium', label: 'Potassium', shortLabel: 'Potassium', unit: 'mg', section: 'Minerals & Electrolytes' },
  { key: 'calcium', label: 'Calcium', shortLabel: 'Calcium', unit: 'mg', section: 'Minerals & Electrolytes' },
  { key: 'iron', label: 'Iron', shortLabel: 'Iron', unit: 'mg', section: 'Minerals & Electrolytes' },
  { key: 'magnesium', label: 'Magnesium', shortLabel: 'Magnesium', unit: 'mg', section: 'Minerals & Electrolytes' },
  { key: 'zinc', label: 'Zinc', shortLabel: 'Zinc', unit: 'mg', section: 'Minerals & Electrolytes' },
  // Vitamins
  { key: 'vitaminD', label: 'Vitamin D', shortLabel: 'Vit D', unit: 'mcg', section: 'Vitamins' },
  { key: 'vitaminC', label: 'Vitamin C', shortLabel: 'Vit C', unit: 'mg', section: 'Vitamins' },
  { key: 'vitaminA', label: 'Vitamin A', shortLabel: 'Vit A', unit: 'mcg', section: 'Vitamins' },
  { key: 'vitaminB12', label: 'Vitamin B12', shortLabel: 'Vit B12', unit: 'mcg', section: 'Vitamins' },
  { key: 'folate', label: 'Folate', shortLabel: 'Folate', unit: 'mcg', section: 'Vitamins' },
  // Other
  { key: 'caffeine', label: 'Caffeine', shortLabel: 'Caffeine', unit: 'mg', section: 'Other' },
  { key: 'alcohol', label: 'Alcohol', shortLabel: 'Alcohol', unit: 'g', section: 'Other' },
];

export const NUTRIENT_META_BY_KEY: Record<TrackableNutrientKey, NutrientMeta> =
  Object.fromEntries(TRACKABLE_NUTRIENTS.map((n) => [n.key, n])) as Record<
    TrackableNutrientKey,
    NutrientMeta
  >;

export const NUTRIENT_SECTION_ORDER: NutrientMeta['section'][] = [
  'Carbs & Lipids',
  'Minerals & Electrolytes',
  'Vitamins',
  'Other',
];
