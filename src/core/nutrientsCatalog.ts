import type { DailyTargets, NutrientProfile } from '@/types/nutrition';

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
  /** General daily reference, used until the user sets a target */
  reference?: number;
  section: 'Carbs & Lipids' | 'Minerals & Electrolytes' | 'Vitamins' | 'Other';
}

export const DEFAULT_HOME_NUTRIENTS: TrackableNutrientKey[] = [
  'sugar',
  'saturatedFat',
  'sodium',
  'caffeine',
];

/** On the line under the macros until the user pins others */
export const DEFAULT_LOG_PINS: TrackableNutrientKey[] = ['fiber'];

export const TRACKABLE_NUTRIENTS: NutrientMeta[] = [
  // Carbs & Lipids
  { key: 'fiber', label: 'Dietary Fiber', shortLabel: 'Fiber', unit: 'g', section: 'Carbs & Lipids' },
  { key: 'sugar', label: 'Total Sugars', shortLabel: 'Sugar', unit: 'g', section: 'Carbs & Lipids' },
  { key: 'addedSugar', label: 'Added Sugars', shortLabel: 'Added Sugar', unit: 'g', section: 'Carbs & Lipids' },
  { key: 'saturatedFat', label: 'Saturated Fat', shortLabel: 'Sat Fat', unit: 'g', reference: 20, section: 'Carbs & Lipids' },
  { key: 'monounsaturatedFat', label: 'Monounsaturated Fat', shortLabel: 'Mono Fat', unit: 'g', section: 'Carbs & Lipids' },
  { key: 'polyunsaturatedFat', label: 'Polyunsaturated Fat', shortLabel: 'Poly Fat', unit: 'g', section: 'Carbs & Lipids' },
  { key: 'transFat', label: 'Trans Fat', shortLabel: 'Trans Fat', unit: 'g', section: 'Carbs & Lipids' },
  { key: 'cholesterol', label: 'Cholesterol', shortLabel: 'Cholesterol', unit: 'mg', reference: 300, section: 'Carbs & Lipids' },
  // Minerals & Electrolytes
  { key: 'sodium', label: 'Sodium', shortLabel: 'Sodium', unit: 'mg', reference: 2300, section: 'Minerals & Electrolytes' },
  { key: 'potassium', label: 'Potassium', shortLabel: 'Potassium', unit: 'mg', reference: 3400, section: 'Minerals & Electrolytes' },
  { key: 'calcium', label: 'Calcium', shortLabel: 'Calcium', unit: 'mg', reference: 1000, section: 'Minerals & Electrolytes' },
  { key: 'iron', label: 'Iron', shortLabel: 'Iron', unit: 'mg', reference: 18, section: 'Minerals & Electrolytes' },
  { key: 'magnesium', label: 'Magnesium', shortLabel: 'Magnesium', unit: 'mg', reference: 400, section: 'Minerals & Electrolytes' },
  { key: 'zinc', label: 'Zinc', shortLabel: 'Zinc', unit: 'mg', reference: 11, section: 'Minerals & Electrolytes' },
  // Vitamins
  { key: 'vitaminD', label: 'Vitamin D', shortLabel: 'Vit D', unit: 'mcg', reference: 15, section: 'Vitamins' },
  { key: 'vitaminC', label: 'Vitamin C', shortLabel: 'Vit C', unit: 'mg', reference: 90, section: 'Vitamins' },
  { key: 'vitaminA', label: 'Vitamin A', shortLabel: 'Vit A', unit: 'mcg', reference: 900, section: 'Vitamins' },
  { key: 'vitaminB12', label: 'Vitamin B12', shortLabel: 'Vit B12', unit: 'mcg', reference: 2.4, section: 'Vitamins' },
  { key: 'folate', label: 'Folate', shortLabel: 'Folate', unit: 'mcg', reference: 400, section: 'Vitamins' },
  // Other
  { key: 'caffeine', label: 'Caffeine', shortLabel: 'Caffeine', unit: 'mg', reference: 400, section: 'Other' },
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

/** The daily target for any nutrient: the user's own number, else the general reference */
export function nutrientTarget(
  targets: DailyTargets,
  key: keyof NutrientProfile
): number | undefined {
  if (key === 'calories' || key === 'protein' || key === 'carbs' || key === 'fat' || key === 'fiber') {
    return targets[key] || undefined;
  }
  return targets.other?.[key] || NUTRIENT_META_BY_KEY[key].reference;
}
