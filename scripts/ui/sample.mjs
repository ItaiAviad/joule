// Runs inside the page: an invented person with a month of food and weigh-ins.
export async function fillSampleData() {
  const { useAppStore } = await import('/src/store/useAppStore.ts');
  const P = await import('/src/core/portions.ts');
  const { addDays, toDateKey } = await import('/src/core/dates.ts');
  const s = useAppStore.getState();
  await s.hydrate();
  const today = toDateKey();
  const now = new Date().toISOString();

  await s.updateProfile({
    onboardingDismissed: true, sex: 'male', birthDate: '1995-04-12', heightCm: 178, dailySteps: 9000,
    workoutsPerWeek: 3, weightUnit: 'kg', pinnedLogNutrients: ['fiber', 'sodium', 'caffeine'],
  });
  await s.updateTargets({ calories: 2250, protein: 150, carbs: 240, fat: 75, fiber: 30 });

  const food = (id, name, [calories, protein, carbs, fat, fiber], serving, extra = {}, brand) => ({
    id, name, brand, source: 'custom', isCustom: true, updatedAt: now,
    per100g: { calories, protein, carbs, fat, fiber, ...extra },
    servings: [...(serving ? [{ id: 's', label: serving[0], grams: serving[1], isDefault: true }] : []),
      { id: '100g', label: '100g', grams: 100 }],
  });
  const foods = [
    food('oats', 'Oatmeal', [379, 13, 67, 6.5, 10], ['1 cup (80g)', 80], { iron: 4.3, magnesium: 138, sugar: 1, sodium: 6 }),
    food('banana', 'Banana', [89, 1.1, 23, 0.3, 2.6], ['1 banana (118g)', 118], { sugar: 12, potassium: 358, vitaminC: 8.7 }),
    food('coffee', 'Coffee with milk', [22, 1.2, 1.8, 1.1, 0], ['1 cup (240g)', 240], { caffeine: 40, calcium: 40, sodium: 18 }),
    food('chicken', 'Chicken breast', [165, 31, 0, 3.6, 0], null, { sodium: 74, cholesterol: 85, vitaminB12: 0.3, potassium: 256 }),
    food('rice', 'Basmati rice, cooked', [130, 2.7, 28, 0.3, 0.4], ['1 cup (158g)', 158], { sodium: 1 }),
    food('salad', 'סלט ירקות', [45, 1.2, 6, 2, 2.1], ['1 bowl (200g)', 200], { vitaminC: 21, vitaminA: 90, sodium: 120, potassium: 240 }),
    food('yogurt', 'Greek yogurt', [73, 10, 3.9, 2, 0], ['1 cup (200g)', 200], { calcium: 110, sugar: 3.6, sodium: 36, saturatedFat: 1.3 }, 'Dairy Farm'),
    food('almonds', 'Almonds', [579, 21, 22, 50, 12.5], ['1 handful (28g)', 28], { magnesium: 270, calcium: 269, monounsaturatedFat: 32, saturatedFat: 3.8 }),
    food('salmon', 'Salmon, baked', [206, 22, 0, 12, 0], ['1 fillet (150g)', 150], { vitaminD: 13, vitaminB12: 2.8, sodium: 61, saturatedFat: 2.5 }),
    food('potato', 'Roasted potatoes', [149, 2.5, 27, 4, 2.7], ['1 portion (200g)', 200], { potassium: 535, sodium: 230 }),
  ];
  for (const f of foods) await s.upsertCustomFood(f);

  const logs = [];
  const log = (date, hour, minute, id, amount, unit = 'srv:s') => {
    const f = foods.find((x) => x.id === id);
    const units = P.portionUnits(f);
    const portion = P.makePortion(amount, units.find((u) => u.key === unit) ?? units.find((u) => u.key.startsWith('srv:')) ?? units[0]);
    logs.push({ ...P.buildLogEntry(f, portion, { date, hour, minute }), id: `log${logs.length}`,
      createdAt: `${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00Z` });
  };
  for (let d = 30; d >= 0; d--) {
    const date = addDays(today, -d);
    log(date, 8, 10, 'oats', 1);
    log(date, 8, 15, 'coffee', 1);
    if (d % 3) log(date, 8, 20, 'banana', 1);
    log(date, 13, 0, 'chicken', 180 + (d % 4) * 10, 'std:g');
    log(date, 13, 5, 'rice', 1 + (d % 2) * 0.5);
    if (d % 2 === 0) log(date, 13, 10, 'salad', 1);
    log(date, 16, 30, 'yogurt', 1);
    if (d % 2 === 0) log(date, 16, 35, 'almonds', 1);
    if (d > 0) {
      log(date, 19, 30, d % 2 ? 'salmon' : 'chicken', d % 2 ? 1 : 200, d % 2 ? undefined : 'std:g');
      log(date, 19, 35, 'potato', 1 + (d % 3) * 0.25);
    }
  }
  await s.putFoodLogs(logs);
  for (let d = 30; d >= 0; d -= d % 5 === 1 ? 2 : 1) {
    await s.upsertWeightEntry({ id: `w${d}`, date: addDays(today, -d), createdAt: now,
      weightKg: Math.round((79.4 + d * 0.055 + Math.sin(d * 1.7) * 0.45) * 10) / 10 });
  }
  const recipe = (id, name, servingsCount, parts) => s.upsertRecipe({ id, name, servingsCount, createdAt: now, updatedAt: now,
    ingredients: P.entriesToIngredients(logs.filter((l) => l.date === today && parts.includes(l.foodId)),
      (foodId) => foods.find((f) => f.id === foodId)) });
  await recipe('r1', 'Chicken bowl', 2, ['chicken', 'rice', 'salad']);
  await recipe('r2', 'Morning oats', 1, ['oats', 'coffee']);
}
