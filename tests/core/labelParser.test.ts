import { describe, expect, it } from 'vitest';
import { mergeOcrPasses } from '@/core/labelMerge';
import { parseNutritionLabel } from '@/core/labelParser';

describe('nutrition label parser', () => {
  it('ignores digits that the Latin model read on top of a Hebrew word', () => {
    const row = { y0: 0, y1: 20 };
    const heb = [{ ...row, text: 'שומנים (גרם) 285', words: [{ text: 'שומנים', x0: 200, x1: 300 }, { text: '285', x0: 50, x1: 90 }] }];
    const eng = [{ ...row, text: '28.5 072', words: [{ text: '28.5', x0: 50, x1: 90 }, { text: '072', x0: 210, x1: 290 }] }];
    expect(parseNutritionLabel(mergeOcrPasses(heb, eng)).values.fat).toBe(28.5);
  });

  it('reads a Hebrew label with per-100g and per-serving columns', () => {
    const text = `
      ערכים תזונתיים          ל-100 גרם     למנה (30 גרם)
      אנרגיה (קלוריות)        520           156
      חלבונים (גרם)           7.5           2.3
      פחמימות (גרם)           58            17.4
      מתוכן סוכרים (גרם)      31,5          9.5
      כפיות סוכר              8             2.5
      שומנים (גרם)            28            8.4
      מתוכם חומצות שומן רוויות (גרם)   12   3.6
      חומצות שומן טראנס (גרם)  פחות מ-0.5   פחות מ-0.5
      כולסטרול (מ"ג)           10           3
      נתרן (מ"ג)               210          63
      סיבים תזונתיים (גרם)     3.2          1
    `;
    const out = parseNutritionLabel(text);
    expect(out.basis).toBe('per100g');
    expect(out.servingGrams).toBe(30);
    expect(out.values).toMatchObject({
      calories: 520,
      protein: 7.5,
      carbs: 58,
      sugar: 31.5,
      fat: 28,
      saturatedFat: 12,
      transFat: 0,
      cholesterol: 10,
      sodium: 210,
      fiber: 3.2,
    });
    expect(out.confidence).toBe(1);
  });

  it('picks the per-100g column when the serving column is printed first', () => {
    const out = parseNutritionLabel(`
      Nutrition          per serving 40g    per 100g
      Energy             628 kJ / 150 kcal  1570 kJ / 375 kcal
      Fat                2.8 g              7.0 g
      of which saturates 0.5 g              1.3 g
      Carbohydrate       24 g               60 g
      of which sugars    0.4 g              1.0 g
      Fibre              3.6 g              9.0 g
      Protein            5.0 g              12.5 g
      Salt               0.01 g             0.03 g
    `);
    expect(out.basis).toBe('per100g');
    expect(out.servingGrams).toBe(40);
    expect(out.values).toMatchObject({
      calories: 375,
      fat: 7,
      saturatedFat: 1.3,
      carbs: 60,
      sugar: 1,
      fiber: 9,
      protein: 12.5,
      sodium: 12,
    });
  });

  it('reads a US per-serving label and ignores % daily values', () => {
    const out = parseNutritionLabel(`
      Nutrition Facts
      Serving size 2/3 cup (55g)
      Calories 230
      Total Fat 8g 10%
      Saturated Fat 1g 5%
      Trans Fat 0g
      Cholesterol 0mg 0%
      Sodium 160mg 7%
      Total Carbohydrate 37g 13%
      Dietary Fiber 4g 14%
      Total Sugars 12g
      Includes 10g Added Sugars 20%
      Protein 3g
    `);
    expect(out.basis).toBe('perServing');
    expect(out.servingGrams).toBe(55);
    expect(out.values).toMatchObject({
      calories: 230,
      fat: 8,
      saturatedFat: 1,
      transFat: 0,
      cholesterol: 0,
      sodium: 160,
      carbs: 37,
      fiber: 4,
      sugar: 12,
      addedSugar: 10,
      protein: 3,
    });
  });

  it('converts kJ-only energy and tolerates OCR noise', () => {
    const out = parseNutritionLabel(`
      per 100 g
      Energy 1O46 kJ
      Protein 8,2 g
      Carbohydrates 4O g
      Fat 6.O g
    `);
    expect(out.values.calories).toBe(250);
    expect(out.values.protein).toBe(8.2);
    expect(out.values.carbs).toBe(40);
    expect(out.values.fat).toBe(6);
  });

  it('reads values that wrapped onto the next OCR line and drops impossible ones', () => {
    const out = parseNutritionLabel(`
      ל-100 גרם
      חלבונים
      11.5
      שומנים 5
      פחמימות 1500
      קלוריות 98
    `);
    expect(out.values.protein).toBe(11.5);
    expect(out.values.fat).toBe(5);
    expect(out.values.carbs).toBeUndefined();
    expect(out.values.calories).toBe(98);
    expect(out.confidence).toBeLessThan(1);
  });

  it('returns an empty, zero-confidence result for unrelated text', () => {
    const out = parseNutritionLabel('Best before: see lid. Keep refrigerated.');
    expect(out.matched).toBe(0);
    expect(out.confidence).toBe(0);
  });
});

// Text that the recognizer gave for the pictures of the scan benchmark and for real packs
describe('nutrition label parser, real OCR text', () => {
  it('reads Og as 0 g and a small US panel with <1g', () => {
    const out = parseNutritionLabel(`
      Nutrition Facts
      Serving size 3/4 cup (170g)
      Amount per serving
      Calories 60
      % Daily Value*
      Total Fat Og 0%
      Saturated Fat Og 0%
      Trans Fat Og
      Cholesterol <5mg 1%
      Sodium 65mg 3%
      Total Carbohydrate 8g 3%
      Dietary Fiber <1g 2%
      Total Sugars 6g
      Includes Og Added Sugars ~~ 0%
      Protein 6g
    `);
    expect(out.servingGrams).toBe(170);
    expect(out.values).toEqual({
      calories: 60, fat: 0, saturatedFat: 0, transFat: 0, cholesterol: 0, sodium: 65,
      carbs: 8, fiber: 0, sugar: 6, addedSugar: 0, protein: 6,
    });
  });

  it('reads two panels that stand side by side', () => {
    const out = parseNutritionLabel(`
      L Total Fat 16g 21% Total Carb.8g %
      a § Sat, Fat 3.5g 16% Fiber 2g fo Y
      4 oy Trans Fat Og Total Sugars 3g ;
      3 Cholest, Omg 0% Incl.2g Added Sugars # 4
      Sodium 140mg 6% Protein 7g " 3
      Amount/Serving % DV*
    `);
    expect(out.basis).toBe('perServing');
    expect(out.values).toEqual({
      fat: 16, saturatedFat: 3.5, transFat: 0, cholesterol: 0, sodium: 140,
      carbs: 8, fiber: 2, sugar: 3, addedSugar: 2, protein: 7,
    });
  });

  it('skips rows that hold another value: calories from fat, unsaturated fat, soluble fiber', () => {
    const out = parseNutritionLabel(`
      Serving Size 1 cup (28g)
      Calories from Fat 15 20 10
      Calories 100 150 80
      Polyunsaturated Fat 0.5g 0.5g
      Total Fat 2g 3% 3% | 1.5g
      Soluble Fiber 1g 0g
      Dietary Fiber 3g 11% 11% 2g
      Other Carbohydrate 16g 12g
      Carbohydrate 20g 7% 9% 15g
    `);
    expect(out.values).toEqual({ calories: 100, fat: 2, fiber: 3, carbs: 20 });
  });

  it('does not read the daily amounts under a US panel', () => {
    const out = parseNutritionLabel(`
      Serving Size 3 cookies (34g)
      Total Fat 7g 11%
      Sodium 135mg 6%
      Protein 1g
      *Percent Daily Values are based on a 2,000
      calorie diet. Your daily values may be higher
      | Calories: 2,000 2,500
      Total Carbohydrate 300g 375g
    `);
    expect(out.values).toEqual({ fat: 7, sodium: 135, protein: 1 });
  });

  it('prefers the kcal row to the kJ row', () => {
    const out = parseNutritionLabel('Average values 100 ml 250 ml\nEnergy (kJ) 195 488\nEnergy (kcal) 46 115\nFibre (9) 0.8 2.0');
    expect(out.values).toEqual({ calories: 46, fiber: 0.8 });
    const two = parseNutritionLabel('per 100g\nEnergy value 2252 kJ\n539 kcal');
    expect(two.values.calories).toBe(539);
    expect(parseNutritionLabel('per 100g\nEnergy 1046kJ / 250keal 314kJ / 75keal').values.calories).toBe(250);
    expect(parseNutritionLabel('per 30g | per 100g\nEnergy (kJ/kcal) 314/75 1046/250').values.calories).toBe(250);
  });

  it('ignores the reference intake of an adult', () => {
    expect(parseNutritionLabel('per 100g\nReference intake of an average adult (8400kJ/2000kcal)').values).toEqual({});
  });

  it('keeps thousands apart from a decimal comma', () => {
    const out = parseNutritionLabel('per 100 g\nSodium 2,400mg\nFat 30,9 g\nSalt 6,1 g');
    expect(out.values).toEqual({ sodium: 2400, fat: 30.9 });
  });

  it('repairs a misread Hebrew name', () => {
    const out = parseNutritionLabel('ב-100 גרם\nמלסטרול(מ"ג 15\nתלבונים (גרם) 11\nחן השתנים (גרם) - 5\nטידן (מ"ג) 100');
    expect(out.values).toEqual({ cholesterol: 15, protein: 11, fat: 5, calcium: 100 });
  });
});

describe('two-pass OCR merge', () => {
  it('takes labels from the Hebrew pass and numbers from the digits pass', () => {
    // Real output shape: the Hebrew model drops decimal points and misreads digits
    const primary = [
      { text: 'ערכים תזונתיים ל-100גרם', y0: 40, y1: 80 },
      { text: 'אנרגיה (קלוריות)520', y0: 110, y1: 150 },
      { text: 'חלבונים (גרם)75', y0: 180, y1: 220 },
      { text: 'מתוכן סוכרים (גרם)5', y0: 250, y1: 290 },
      { text: 'נתרן (מ"ג)200', y0: 320, y1: 360 },
    ];
    const digits = [
      { text: 'DIA 100-2 DMT 0D', y0: 42, y1: 78 },
      { text: '520 (NIM1%P) NAAN', y0: 112, y1: 148 },
      { text: '7.5 (DA) 01125N', y0: 181, y1: 219 },
      { text: '9.5 31.5 (DA) DNDID DINN', y0: 252, y1: 288 },
      { text: '210 (A) hn', y0: 322, y1: 358 },
    ];
    const merged = mergeOcrPasses(primary, digits);
    expect(merged.split('\n')[0]).toBe('ערכים תזונתיים ל-100גרם');
    const out = parseNutritionLabel(merged);
    expect(out.basis).toBe('per100g');
    expect(out.values).toMatchObject({ calories: 520, protein: 7.5, sugar: 31.5, sodium: 210 });
  });

  it('keeps the primary line when no digits line matches', () => {
    const merged = mergeOcrPasses(
      [{ text: 'חלבונים (גרם) 11', y0: 100, y1: 140 }],
      [{ text: '99', y0: 400, y1: 440 }]
    );
    expect(merged).toBe('חלבונים (גרם) 11');
  });

  it('drops numbers that stand right of a Hebrew name, and keeps one that the Hebrew model read as a letter', () => {
    const at = { y0: 0, y1: 30 };
    const primary = [
      { ...at, text: 'סוכרים (גרם) ו', words: [{ text: 'סוכרים', x0: 869, x1: 964 }, { text: '(גרם)', x0: 786, x1: 856 }, { text: 'ו', x0: 230, x1: 271 }] },
    ];
    const digits = [{ ...at, text: '4.2 0*1210 4', words: [{ text: '4.2', x0: 230, x1: 271 }, { text: '0*1210', x0: 869, x1: 964 }, { text: '4', x0: 1050, x1: 1062 }] }];
    expect(mergeOcrPasses(primary, digits)).toBe('סוכרים (גרם) ו 4.2');
  });
});
