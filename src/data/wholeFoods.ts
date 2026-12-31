import type { FoodItem, NutrientProfile, ServingOption } from '@/types/nutrition';

const NOW = '2026-01-01T00:00:00.000Z';

function wf(
  id: string,
  name: string,
  _aliasHe: string,
  per100g: NutrientProfile,
  servings: ServingOption[]
): FoodItem {
  void _aliasHe;
  return {
    id: `seed:${id}`,
    name,
    source: 'usda',
    per100g,
    servings,
    updatedAt: NOW,
  };
}

const g100: ServingOption = { id: '100g', label: '100g', grams: 100 };

/**
 * Curated offline-first generic whole-food index (USDA Foundation / SR Legacy values).
 * Guarantees 0ms instant hits for everyday produce, proteins, grains, dairy, and pantry staples.
 */
export const WHOLE_FOODS: FoodItem[] = [
  // Vegetables
  wf('tomato', 'Tomato, raw', 'עגבניה', { calories: 18, protein: 0.9, carbs: 3.9, fat: 0.2, fiber: 1.2, sugar: 2.6, potassium: 237, vitaminC: 13.7, vitaminA: 42 }, [
    { id: 'med', label: '1 medium (123g)', grams: 123, isDefault: true },
    { id: 'lg', label: '1 large (182g)', grams: 182 },
    g100,
  ]),
  wf('cherry-tomato', 'Cherry Tomatoes, raw', 'עגבניות שרי', { calories: 18, protein: 0.9, carbs: 3.9, fat: 0.2, fiber: 1.2, sugar: 2.6, potassium: 237, vitaminC: 13.7 }, [
    { id: 'cup', label: '1 cup (149g)', grams: 149, isDefault: true },
    { id: '5pcs', label: '5 tomatoes (85g)', grams: 85 },
    g100,
  ]),
  wf('cucumber', 'Cucumber, raw', 'מלפפון', { calories: 15, protein: 0.7, carbs: 3.6, fat: 0.1, fiber: 0.5, sugar: 1.7, potassium: 147, vitaminC: 2.8 }, [
    { id: 'med', label: '1 medium (120g)', grams: 120, isDefault: true },
    g100,
  ]),
  wf('onion', 'Onion, raw', 'בצל', { calories: 40, protein: 1.1, carbs: 9.3, fat: 0.1, fiber: 1.7, sugar: 4.2, potassium: 146, vitaminC: 7.4 }, [
    { id: 'med', label: '1 medium (110g)', grams: 110, isDefault: true },
    g100,
  ]),
  wf('garlic', 'Garlic, raw', 'שום', { calories: 149, protein: 6.4, carbs: 33.1, fat: 0.5, fiber: 2.1, potassium: 401, vitaminC: 31.2 }, [
    { id: 'clove', label: '1 clove (3g)', grams: 3, isDefault: true },
    g100,
  ]),
  wf('bell-pepper-red', 'Bell Pepper, red, raw', 'פלפל אדום / גמבה', { calories: 31, protein: 1, carbs: 6, fat: 0.3, fiber: 2.1, sugar: 4.2, potassium: 211, vitaminC: 127.7, vitaminA: 157 }, [
    { id: 'med', label: '1 medium (119g)', grams: 119, isDefault: true },
    g100,
  ]),
  wf('carrot', 'Carrot, raw', 'גזר', { calories: 41, protein: 0.9, carbs: 9.6, fat: 0.2, fiber: 2.8, sugar: 4.7, potassium: 320, vitaminA: 835 }, [
    { id: 'med', label: '1 medium (61g)', grams: 61, isDefault: true },
    g100,
  ]),
  wf('potato-boiled', 'Potato, boiled / baked', 'תפוח אדמה מבושל / אפוי', { calories: 87, protein: 1.9, carbs: 20.1, fat: 0.1, fiber: 1.8, potassium: 379, vitaminC: 13 }, [
    { id: 'med', label: '1 medium (150g)', grams: 150, isDefault: true },
    g100,
  ]),
  wf('broccoli', 'Broccoli, raw / steamed', 'ברוקולי', { calories: 34, protein: 2.8, carbs: 6.6, fat: 0.4, fiber: 2.6, potassium: 316, vitaminC: 89.2, calcium: 47 }, [
    { id: 'cup', label: '1 cup (91g)', grams: 91, isDefault: true },
    g100,
  ]),
  wf('spinach', 'Spinach, raw', 'תרד', { calories: 23, protein: 2.9, carbs: 3.6, fat: 0.4, fiber: 2.2, potassium: 558, iron: 2.7, calcium: 99, magnesium: 79 }, [
    { id: 'cup', label: '1 cup (30g)', grams: 30, isDefault: true },
    g100,
  ]),
  wf('lettuce', 'Lettuce, romaine / iceberg', 'חסה', { calories: 17, protein: 1.2, carbs: 3.3, fat: 0.3, fiber: 2.1, potassium: 247, vitaminA: 436 }, [
    { id: 'cup', label: '1 cup shredded (47g)', grams: 47, isDefault: true },
    g100,
  ]),
  wf('zucchini', 'Zucchini, raw', 'קישוא', { calories: 17, protein: 1.2, carbs: 3.1, fat: 0.3, fiber: 1, potassium: 261, vitaminC: 17.9 }, [
    { id: 'med', label: '1 medium (196g)', grams: 196, isDefault: true },
    g100,
  ]),
  wf('mushroom', 'Mushrooms, white / cremini, raw', 'פטריות', { calories: 22, protein: 3.1, carbs: 3.3, fat: 0.3, fiber: 1, potassium: 318 }, [
    { id: 'cup', label: '1 cup sliced (70g)', grams: 70, isDefault: true },
    g100,
  ]),
  wf('cauliflower', 'Cauliflower, raw', 'כרובית', { calories: 25, protein: 1.9, carbs: 5, fat: 0.3, fiber: 2, potassium: 299, vitaminC: 48.2 }, [
    { id: 'cup', label: '1 cup (107g)', grams: 107, isDefault: true },
    g100,
  ]),
  wf('cabbage', 'Cabbage, raw', 'כרוב', { calories: 25, protein: 1.3, carbs: 5.8, fat: 0.1, fiber: 2.5, potassium: 170, vitaminC: 36.6 }, [
    { id: 'cup', label: '1 cup shredded (70g)', grams: 70, isDefault: true },
    g100,
  ]),
  wf('eggplant', 'Eggplant, raw', 'חציל', { calories: 25, protein: 1, carbs: 5.9, fat: 0.2, fiber: 3, potassium: 229 }, [
    g100,
  ]),
  wf('green-beans', 'Green Beans, cooked', 'שעועית ירוקה', { calories: 35, protein: 1.9, carbs: 7.9, fat: 0.3, fiber: 3.2, potassium: 146 }, [
    { id: 'cup', label: '1 cup (125g)', grams: 125, isDefault: true },
    g100,
  ]),
  wf('sweet-corn', 'Sweet Corn, cooked', 'תירס', { calories: 96, protein: 3.4, carbs: 21, fat: 1.5, fiber: 2.4, potassium: 218 }, [
    { id: 'cup', label: '1 cup (164g)', grams: 164, isDefault: true },
    g100,
  ]),

  // Fruits
  wf('orange', 'Orange, raw', 'תפוז', { calories: 47, protein: 0.9, carbs: 11.8, fat: 0.1, fiber: 2.4, sugar: 9.4, potassium: 181, vitaminC: 53.2 }, [
    { id: 'med', label: '1 medium (131g)', grams: 131, isDefault: true },
    g100,
  ]),
  wf('strawberry', 'Strawberries, raw', 'תותים', { calories: 32, protein: 0.7, carbs: 7.7, fat: 0.3, fiber: 2, sugar: 4.9, potassium: 153, vitaminC: 58.8 }, [
    { id: 'cup', label: '1 cup (144g)', grams: 144, isDefault: true },
    g100,
  ]),
  wf('blueberries', 'Blueberries, raw', 'אוכמניות', { calories: 57, protein: 0.7, carbs: 14.5, fat: 0.3, fiber: 2.4, sugar: 10, potassium: 77, vitaminC: 9.7 }, [
    { id: 'cup', label: '1 cup (148g)', grams: 148, isDefault: true },
    g100,
  ]),
  wf('grapes', 'Grapes, raw', 'ענבים', { calories: 69, protein: 0.7, carbs: 18.1, fat: 0.2, fiber: 0.9, sugar: 15.5, potassium: 191 }, [
    { id: 'cup', label: '1 cup (151g)', grams: 151, isDefault: true },
    g100,
  ]),
  wf('watermelon', 'Watermelon, raw', 'אבטיח', { calories: 30, protein: 0.6, carbs: 7.6, fat: 0.2, fiber: 0.4, sugar: 6.2, potassium: 112, vitaminC: 8.1 }, [
    { id: 'wedge', label: '1 slice (286g)', grams: 286, isDefault: true },
    g100,
  ]),
  wf('mango', 'Mango, raw', 'מנגו', { calories: 60, protein: 0.8, carbs: 15, fat: 0.4, fiber: 1.6, sugar: 13.7, potassium: 168, vitaminC: 36.4 }, [
    { id: 'cup', label: '1 cup (165g)', grams: 165, isDefault: true },
    g100,
  ]),
  wf('pear', 'Pear, raw', 'אגס', { calories: 57, protein: 0.4, carbs: 15.2, fat: 0.1, fiber: 3.1, sugar: 9.8, potassium: 116 }, [
    { id: 'med', label: '1 medium (178g)', grams: 178, isDefault: true },
    g100,
  ]),
  wf('peach', 'Peach, raw', 'אפרסק', { calories: 39, protein: 0.9, carbs: 9.5, fat: 0.3, fiber: 1.5, sugar: 8.4, potassium: 190 }, [
    { id: 'med', label: '1 medium (150g)', grams: 150, isDefault: true },
    g100,
  ]),
  wf('kiwi', 'Kiwi, raw', 'קיווי', { calories: 61, protein: 1.1, carbs: 14.7, fat: 0.5, fiber: 3, sugar: 9, potassium: 312, vitaminC: 92.7 }, [
    { id: 'med', label: '1 medium (69g)', grams: 69, isDefault: true },
    g100,
  ]),
  wf('dates-medjool', 'Dates, Medjool', 'תמר מג׳הול', { calories: 277, protein: 1.8, carbs: 75, fat: 0.2, fiber: 6.7, sugar: 66.5, potassium: 696 }, [
    { id: 'pc', label: '1 date (24g)', grams: 24, isDefault: true },
    g100,
  ]),
  wf('lemon', 'Lemon, raw', 'לימון', { calories: 29, protein: 1.1, carbs: 9.3, fat: 0.3, fiber: 2.8, vitaminC: 53 }, [
    { id: 'med', label: '1 medium (58g)', grams: 58, isDefault: true },
    g100,
  ]),

  // Proteins (Meat, Fish, Dairy, Plant)
  wf('chicken-thigh-cooked', 'Chicken Thigh, skinless, cooked', 'פרגית / ירך עוף צלוי', { calories: 195, protein: 25, carbs: 0, fat: 10, fiber: 0, sodium: 88, iron: 1.3 }, [
    { id: '100g', label: '100g', grams: 100, isDefault: true },
    { id: 'thigh', label: '1 thigh (115g)', grams: 115 },
  ]),
  wf('ground-beef-90', 'Ground Beef 90% Lean, cooked', 'בשר בקר טחון 10% שומן מבושל', { calories: 217, protein: 26.1, carbs: 0, fat: 11.8, fiber: 0, iron: 2.7, zinc: 6.3, vitaminB12: 2.6 }, [
    { id: '100g', label: '100g', grams: 100, isDefault: true },
  ]),
  wf('beef-steak-lean', 'Beef Steak, sirloin, cooked', 'סטייק סינטה / בקר רזה', { calories: 201, protein: 29.4, carbs: 0, fat: 8.5, fiber: 0, iron: 2.1, zinc: 4.9, vitaminB12: 1.6 }, [
    { id: '100g', label: '100g', grams: 100, isDefault: true },
    { id: 'steak', label: '1 steak (200g)', grams: 200 },
  ]),
  wf('turkey-breast', 'Turkey Breast, cooked', 'חזה הודו מבושל', { calories: 147, protein: 30.1, carbs: 0, fat: 2.1, fiber: 0, sodium: 99 }, [
    { id: '100g', label: '100g', grams: 100, isDefault: true },
  ]),
  wf('tilapia-cooked', 'Tilapia / White Fish, cooked', 'דג אמנון / דג לבן מבושל', { calories: 128, protein: 26.2, carbs: 0, fat: 2.7, fiber: 0, potassium: 380, vitaminB12: 1.9 }, [
    { id: '100g', label: '100g', grams: 100, isDefault: true },
    { id: 'fillet', label: '1 fillet (150g)', grams: 150 },
  ]),
  wf('shrimp-cooked', 'Shrimp, cooked', 'שרימפס מבושל', { calories: 99, protein: 24, carbs: 0.2, fat: 0.3, fiber: 0, sodium: 111 }, [
    { id: '100g', label: '100g', grams: 100, isDefault: true },
  ]),
  wf('tofu-firm', 'Tofu, firm', 'טופו קשה', { calories: 144, protein: 17.3, carbs: 2.8, fat: 8.7, fiber: 2.3, calcium: 683, iron: 2.7 }, [
    { id: '100g', label: '100g', grams: 100, isDefault: true },
  ]),
  wf('greek-yogurt-0', 'Greek Yogurt, 0% fat', 'יוגורט יווני 0%', { calories: 59, protein: 10.2, carbs: 3.6, fat: 0.4, fiber: 0, calcium: 110 }, [
    { id: 'cup', label: '1 cup (170g)', grams: 170, isDefault: true },
    g100,
  ]),
  wf('greek-yogurt-5', 'Greek Yogurt, 5% fat', 'יוגורט יווני 5%', { calories: 97, protein: 9, carbs: 3.9, fat: 5, fiber: 0, calcium: 100 }, [
    { id: 'cup', label: '1 cup (170g)', grams: 170, isDefault: true },
    g100,
  ]),
  wf('mozzarella', 'Mozzarella Cheese', 'גבינת מוצרלה', { calories: 280, protein: 28, carbs: 3.1, fat: 17, fiber: 0, calcium: 505, sodium: 627 }, [
    { id: 'oz', label: '1 serving (30g)', grams: 30, isDefault: true },
    g100,
  ]),
  wf('cheddar', 'Cheddar Cheese', 'גבינת צ׳דר', { calories: 403, protein: 24.9, carbs: 1.3, fat: 33.1, fiber: 0, calcium: 721, sodium: 621 }, [
    { id: 'slice', label: '1 slice (28g)', grams: 28, isDefault: true },
    g100,
  ]),
  wf('feta', 'Feta / Bulgarian Cheese 5%', 'גבינה בולגרית / פטה 5%', { calories: 135, protein: 15, carbs: 2.5, fat: 5, fiber: 0, calcium: 400, sodium: 900 }, [
    { id: 'serving', label: '1 serving (50g)', grams: 50, isDefault: true },
    g100,
  ]),

  // Grains & Legumes
  wf('brown-rice-cooked', 'Brown Rice, cooked', 'אורז מלא מבושל', { calories: 123, protein: 2.7, carbs: 25.6, fat: 1, fiber: 1.6, magnesium: 39 }, [
    { id: 'cup', label: '1 cup (195g)', grams: 195, isDefault: true },
    g100,
  ]),
  wf('pasta-cooked', 'Pasta, cooked', 'פסטה מבושלת', { calories: 158, protein: 5.8, carbs: 30.9, fat: 0.9, fiber: 1.8 }, [
    { id: 'cup', label: '1 cup (140g)', grams: 140, isDefault: true },
    g100,
  ]),
  wf('pasta-dry', 'Pasta, dry', 'פסטה יבשה', { calories: 371, protein: 13, carbs: 74.7, fat: 1.5, fiber: 3.2 }, [
    { id: 'serving', label: '1 serving (85g)', grams: 85, isDefault: true },
    g100,
  ]),
  wf('quinoa-cooked', 'Quinoa, cooked', 'קינואה מבושלת', { calories: 120, protein: 4.4, carbs: 21.3, fat: 1.9, fiber: 2.8, magnesium: 64, iron: 1.5 }, [
    { id: 'cup', label: '1 cup (185g)', grams: 185, isDefault: true },
    g100,
  ]),
  wf('lentils-cooked', 'Lentils, cooked', 'עדשים מבושלות', { calories: 116, protein: 9, carbs: 20.1, fat: 0.4, fiber: 7.9, iron: 3.3, folate: 181 }, [
    { id: 'cup', label: '1 cup (198g)', grams: 198, isDefault: true },
    g100,
  ]),
  wf('chickpeas-cooked', 'Chickpeas, cooked', 'גרגרי חומוס מבושלים', { calories: 164, protein: 8.9, carbs: 27.4, fat: 2.6, fiber: 7.6, iron: 2.9, folate: 172 }, [
    { id: 'cup', label: '1 cup (164g)', grams: 164, isDefault: true },
    g100,
  ]),
  wf('black-beans-cooked', 'Black Beans, cooked', 'שעועית שחורה מבושלת', { calories: 132, protein: 8.9, carbs: 23.7, fat: 0.5, fiber: 8.7, iron: 2.1, magnesium: 70 }, [
    { id: 'cup', label: '1 cup (172g)', grams: 172, isDefault: true },
    g100,
  ]),
  wf('tortilla', 'Tortilla, flour / wheat', 'טורטיה', { calories: 312, protein: 8.5, carbs: 51.6, fat: 7.6, fiber: 3.2, sodium: 610 }, [
    { id: 'pc', label: '1 tortilla (45g)', grams: 45, isDefault: true },
    g100,
  ]),

  // Fats, Nuts, Pantry
  wf('butter', 'Butter', 'חמאה', { calories: 717, protein: 0.9, carbs: 0.1, fat: 81.1, fiber: 0, saturatedFat: 51.4 }, [
    { id: 'tbsp', label: '1 tbsp (14g)', grams: 14, isDefault: true },
    { id: 'tsp', label: '1 tsp (5g)', grams: 5 },
    g100,
  ]),
  wf('almonds', 'Almonds, raw', 'שקדים', { calories: 579, protein: 21.2, carbs: 21.6, fat: 49.9, fiber: 12.5, magnesium: 270, calcium: 269 }, [
    { id: 'handful', label: '1 handful (28g)', grams: 28, isDefault: true },
    g100,
  ]),
  wf('walnuts', 'Walnuts', 'אגוזי מלך', { calories: 654, protein: 15.2, carbs: 13.7, fat: 65.2, fiber: 6.7, magnesium: 158 }, [
    { id: 'handful', label: '1 handful (28g)', grams: 28, isDefault: true },
    g100,
  ]),
  wf('cashews', 'Cashews', 'קשיו', { calories: 553, protein: 18.2, carbs: 30.2, fat: 43.9, fiber: 3.3, magnesium: 292 }, [
    { id: 'handful', label: '1 handful (28g)', grams: 28, isDefault: true },
    g100,
  ]),
  wf('chia-seeds', 'Chia Seeds', 'זרעי צ׳יה', { calories: 486, protein: 16.5, carbs: 42.1, fat: 30.7, fiber: 34.4, calcium: 631, magnesium: 335 }, [
    { id: 'tbsp', label: '1 tbsp (12g)', grams: 12, isDefault: true },
    g100,
  ]),
  wf('honey', 'Honey', 'דבש', { calories: 304, protein: 0.3, carbs: 82.4, fat: 0, fiber: 0.2, sugar: 82.1 }, [
    { id: 'tbsp', label: '1 tbsp (21g)', grams: 21, isDefault: true },
    { id: 'tsp', label: '1 tsp (7g)', grams: 7 },
    g100,
  ]),
  wf('dark-chocolate-70', 'Dark Chocolate 70%', 'שוקולד מריר 70%', { calories: 598, protein: 7.8, carbs: 45.9, fat: 42.6, fiber: 10.9, sugar: 24, magnesium: 228, iron: 11.9 }, [
    { id: 'sq', label: '2 squares (20g)', grams: 20, isDefault: true },
    g100,
  ]),
];
