import { describe, expect, it } from 'vitest';
import { nameRows } from '@/core/labelOrder';
import { parseNutritionLabel } from '@/core/labelParser';
import { joinLooks, rowsOfReader, type ReaderLine } from '@/core/labelRows';
import { findHebrewTable } from '@/core/labelTable';

/** A word of 12 px per letter and 20 px height; `map` bends the flat label into the photo */
type Map2 = (x: number, y: number) => [number, number];
const word = (text: string, x: number, y: number, map: Map2): ReaderLine => {
  const w = text.length * 12;
  const p = [map(x, y - 10), map(x + w, y - 10), map(x + w, y + 10), map(x, y + 10)].flat();
  return { text, words: [{ text, c: 1, p }] };
};
const flat: Map2 = (x, y) => [x, y];
const tilted: Map2 = (x, y) => [x - y * 0.07, y + x * 0.07];
const fromTheSide: Map2 = (x, y) => {
  const w = 1 + (x - 400) * 0.0005;
  return [400 + (x - 400) / w, 300 + (y - 300) / w];
};

const LATIN = [['Fat', '8.9g', '2.7g'], ['Carbohydrate', '30.5g', '9.2g'], ['of which sugars', '18.0g', '5.4g'], ['Fibre', '6.1g', '1.8g'], ['Protein', '9.0g', '2.7g'], ['Salt', '0.65g', '0.20g']];

describe('rows of the phone reader', () => {
  for (const [name, map] of Object.entries({ flat, tilted, fromTheSide }))
    it(`puts columns back into rows (${name})`, () => {
      // The reader gives column after column
      const lines = [0, 1, 2].flatMap((c) => LATIN.map((row, i) => word(row[c]!, [20, 420, 640][c]!, 60 + i * 34, map)));
      const { rows } = rowsOfReader(lines, 800, 600);
      expect(rows.map((r) => r.text)).toEqual(LATIN.map((r) => r.join(' ')));
    });

  it('keeps the decimal point that only one look saw', () => {
    const joined = joinLooks([word('15', 100, 100, flat), word('95', 100, 200, flat)], [word('1.5', 98, 101, flat), word('11', 100, 300, flat)]);
    expect(joined.flatMap((l) => l.words.map((w) => w.text))).toEqual(['1.5', '95', '11']);
  });
});

describe('Hebrew table', () => {
  const NAMES = ['אנרגיה (קלוריות)', 'סך השומנים (גרם)', 'חומצות שומן רוויות (גרם)', 'כולסטרול (מ"ג)', 'נתרן (מ"ג)', 'סך הפחמימות (גרם)', 'סוכרים (גרם)', 'חלבונים (גרם)'];
  const table = (amounts: string[]) => {
    const found = findHebrewTable(rowsOfReader(amounts.map((a, i) => word(a, 200, 60 + i * 34, tilted)), 800, 600));
    return found!;
  };
  const named = (amounts: string[], names: (string | null)[]) => {
    const t = table(amounts);
    const lines = names.flatMap((text, i) => (text ? [{ text, y0: t.rows[i]!.level - 10, y1: t.rows[i]!.level + 10 }] : []));
    const result = nameRows(t, lines);
    return result && { ...result, values: parseNutritionLabel(result.text).values };
  };

  it('reads amounts beside names that are clear', () => {
    expect(named(['95', '5', '3.25', '15', '350', '1.5', '1.5', '11'], NAMES)?.values).toMatchObject({
      calories: 95, fat: 5, saturatedFat: 3.25, cholesterol: 15, sodium: 350, carbs: 1.5, sugar: 1.5, protein: 11,
    });
  });

  it('gets the rest from the order and the energy, with the lost decimal points', () => {
    const names = NAMES.map((n, i) => (i === 3 || i === 4 || i === 7 ? n : null));
    const result = named(['95', '5', '3.25', '15', '350', '15', '15', '11'], names);
    expect(result?.proven).toBe(true);
    expect(result?.values).toMatchObject({ calories: 95, fat: 5, sodium: 350, carbs: 1.5, sugar: 1.5, protein: 11 });
  });

  it('reads "less than 0.5" of trans fat as nothing', () => {
    const names = ['אנרגיה (קלוריות)', 'סך השומנים (גרם)', 'חומצות שומן טראנס (גרם)', 'סך הפחמימות (גרם)', 'חלבונים (גרם)', 'נתרן (מ"ג)'];
    expect(named(['95', '5', '0.5-D', '1.5', '11', '350'], names)?.values).toMatchObject({ fat: 5, transFat: 0, carbs: 1.5 });
  });

  it('says nothing when neither names nor energy speak for it', () => {
    expect(named(['71', '52', '3', '15', '350', '64', '12', '43'], NAMES.map(() => null))).toBeNull();
  });
});
