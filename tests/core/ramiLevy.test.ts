import { describe, expect, it } from 'vitest';
import { parseProductName } from '@/core/productNames';
import { parseRamiLevy } from '@/core/ramiLevy';
import { classifyLabel, tidyName } from '@/core/retailProduct';

const row = (label: string, per100: string, perServing = '') => ({
  label,
  fields: [
    { col_label: 'ל-100 גרם', value: per100 },
    { col_label: 'למנה', value: perServing },
  ],
});
const response = {
  data: [
    { barcode: 111, name: 'other' },
    {
      barcode: 7290000066318,
      name: 'במבה',
      gs: {
        BrandName: 'אסם',
        Nutritional_Values: [
          row('אנרגיה (קלוריות)', '534', '427.2'),
          row('שומנים (גרם)', '30'),
          row('מתוכם שומן רווי (גרם)', '3,9'),
          row('שומן טרנס (גרם)', 'פחות מ-0.5'),
          row('כפיות סוכר', '1'),
          row('חלבונים (גרם)', '17'),
        ],
      },
    },
  ],
};

describe('parseRamiLevy', () => {
  it('maps the scanned product to per-100g values and derives the serving', () => {
    expect(parseRamiLevy(response, '7290000066318')).toMatchObject({
      name: 'במבה',
      brand: 'אסם',
      per100g: { calories: 534, fat: 30, saturatedFat: 3.9, transFat: 0, protein: 17 },
      servingGrams: 80,
    });
    expect(parseRamiLevy(response, '7290000066318')?.per100g.sugar).toBeUndefined();
  });

  it('reads the product as sold, not as cooked, and the described serving', () => {
    const cooked = { col_label: 'ל-100 גרם מוצר מבושל', field_name: 'Energy_per_Serving' };
    const rice = {
      barcode: 7290000211312,
      name: 'אורז מלא 1 ק"ג',
      gs: {
        Serving_Size_Description: 'כ- 55',
        Nutritional_Values: [
          {
            label: 'אנרגיה (קלוריות)',
            fields: [
              { ...cooked, value: '175' },
              { col_label: 'ל-100 גרם מוצר לפני בישול', value: '352' },
            ],
          },
          { label: 'נתרן (גרם)', fields: [{ col_label: 'ל-100 גרם', value: '0.35', UOM: 'גרם' }] },
        ],
      },
    };
    const product = parseRamiLevy({ data: [rice] }, '7290000211312');
    expect(product).toMatchObject({
      name: 'אורז מלא',
      per100g: { calories: 352, sodium: 350 },
      servingGrams: 55,
    });
    const plain = { ...rice, gs: { ...rice.gs, Serving_Size_Description: '' } };
    expect(parseRamiLevy({ data: [plain] }, '7290000211312')?.servingGrams).toBeUndefined();
  });

  const table = (values: Record<string, [column: string, value: string][]>, gs = {}) => ({
    data: [
      {
        barcode: 111,
        name: 'x',
        gs: {
          ...gs,
          Nutritional_Values: Object.entries(values).map(([label, fields]) => ({
            label,
            fields: fields.map(([col_label, value]) => ({ col_label, value })),
          })),
        },
      },
    ],
  });

  it('does not take teaspoons of sugar for the carbs', () => {
    const crumbs = table({
      'כפיות סוכר מתוך סך הפחמימות': [['ל-100 גרם', '1.25']],
      'סוכרים מתוך פחמימות (גרם)': [['ל-100 גרם', '5.3']],
    });
    expect(parseRamiLevy(crumbs, '111')?.per100g).toEqual({ sugar: 5.3 });
  });

  it('reads drained food when nothing else is listed, but never mixes the columns', () => {
    const drained = 'ל-100 גרם מוצר לאחר סינון';
    const only = table({ 'אנרגיה (קלוריות)': [[drained, '137']], 'חלבונים (גרם)': [[drained, '7']] });
    expect(parseRamiLevy(only, '111')?.per100g).toEqual({ calories: 137, protein: 7 });
    const both = table({
      'אנרגיה (קלוריות)': [['ל-100 גרם', '88'], [drained, '137']],
      'חלבונים (גרם)': [['ל-100 גרם', ''], [drained, '7']],
    });
    expect(parseRamiLevy(both, '111')?.per100g).toEqual({ calories: 88 });
  });

  it('knows the alcohol of a beer and the polyols of a sweet', () => {
    const beer = table({ 'אנרגיה (קלוריות)': [['ל-100 מל', '42']] }, { Alcohol_Percentage_in_Product: '4.9%' });
    expect(parseRamiLevy(beer, '111')?.per100g).toEqual({ calories: 42, alcohol: 3.9 });
    const sweet = table({ 'רב כהלים (גרם)': [['ל-100 גרם', '82']] });
    expect(parseRamiLevy(sweet, '111')).toMatchObject({ polyols: 82, per100g: {} });
  });

  it('keeps the name of a product without nutrition', () => {
    expect(parseRamiLevy(response, '111')).toMatchObject({ name: 'other', per100g: {} });
  });

  it('returns null for other barcodes and malformed data', () => {
    expect(parseRamiLevy(response, '7290004127329')).toBeNull();
    for (const bad of [null, '', {}, { data: 'x' }]) expect(parseRamiLevy(bad, '111')).toBeNull();
  });
});

describe('catalog texts', () => {
  it('takes the logistics out of names', () => {
    expect(tidyName('OSEM Pasta Spirally Italy12x500g IL')).toBe('OSEM Pasta Spirally Italy');
    expect(tidyName('Cottage tnuva cup 250 gr 5%')).toBe('Cottage tnuva cup 5%');
    expect(tidyName('YOLO WHITE CHOCOLATE DESSERT')).toBe('Yolo White Chocolate Dessert');
    expect(tidyName("קוטג' 5%, 250 גרם")).toBe("קוטג' 5%");
    expect(tidyName('7 UP')).toBe('7 UP');
    expect(tidyName('500 גרם')).toBe('500 גרם');
  });

  it('tells similar nutrition rows apart', () => {
    expect(classifyLabel('חומצות שומן רוויות (גרם)')).toBe('saturatedFat');
    expect(classifyLabel('חומצות שומן חד בלתי רוויות')).toBe('monounsaturatedFat');
    expect(classifyLabel('ויטמין\u200e B12 (מקג)')).toBe('vitaminB12');
    expect(classifyLabel('ויטמין A (מקג)')).toBe('vitaminA');
    expect(classifyLabel("אנרגיה (קילו ג'אול)")).toBeNull();
    for (const part of ['כפיות סוכר', 'חומצת שומן DHA', 'מתוך הפחמימות לקטוז (גרם)', 'מתוכם סיבים מסיסים (גרם)']) {
      expect(classifyLabel(part)).toBeNull();
    }
  });

  it('finds the name that belongs to the code', () => {
    const item = (name: string, maker: string) => ({
      parts: { name_and_contents: name, manufacturer_and_barcode: maker },
    });
    const list = [
      item('מים, 5 ליטר', ''),
      item('מים בטעם תפוח, 500 מ"ל', 'יצרן/מותג: נביעות, ברקוד: 7290002331124'),
    ];
    const expected = { name: 'מים בטעם תפוח', brand: 'נביעות', per100g: {} };
    expect(parseProductName(JSON.stringify(list), '7290002331124')).toMatchObject(expected);
    expect(parseProductName(list, '7290004127329')).toBeNull();
    expect(parseProductName('<html>', '7290004127329')).toBeNull();
  });
});
