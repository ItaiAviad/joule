import { describe, expect, it } from 'vitest';
import { parseRamiLevy } from '@/core/ramiLevy';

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

  it('returns null for other barcodes, missing nutrition and malformed data', () => {
    expect(parseRamiLevy(response, '7290004127329')).toBeNull();
    expect(parseRamiLevy(response, '111')).toBeNull();
    for (const bad of [null, '', {}, { data: 'x' }]) expect(parseRamiLevy(bad, '111')).toBeNull();
  });
});
