/**
 * Finds out which amount of a Hebrew label belongs to which nutrient when its names are hard to
 * read. Israeli labels list the nutrients in a fixed order, so a few names that were read, the order
 * and the energy together prove the rest: 4 kcal for a gram of protein or carbs and 9 for fat.
 */
import type { OcrLine } from '@/core/labelMerge';
import type { LabelField } from '@/core/labelParser';
import type { HebrewTable, TableRow } from '@/core/labelTable';
import { likeness } from '@/core/labelWords';

/** `skip` is a row with a name that we do not use: teaspoons of sugar, vitamins */
type Name = LabelField | 'spoons';

const WORDS: Record<Name, string[]> = {
  calories: ['אנרגיה', 'קלוריות'],
  fat: ['שומנים', 'השומנים'],
  saturatedFat: ['רוויות', 'רווי'],
  transFat: ['טראנס', 'טרנס'],
  cholesterol: ['כולסטרול'],
  sodium: ['נתרן'],
  carbs: ['פחמימות', 'הפחמימות'],
  sugar: ['סוכרים'],
  addedSugar: [],
  spoons: ['כפיות', 'כפית'],
  fiber: ['סיבים', 'תזונתיים'],
  protein: ['חלבונים', 'חלבון'],
  calcium: ['סידן'],
  potassium: ['אשלגן'],
  iron: ['ברזל'],
};
/** Written into the text for the parser */
const TITLE: Partial<Record<Name, string>> = {
  calories: 'אנרגיה (קלוריות)', fat: 'שומנים (גרם)', saturatedFat: 'שומן רווי (גרם)', transFat: 'שומן טראנס (גרם)',
  cholesterol: 'כולסטרול (מ"ג)', sodium: 'נתרן (מ"ג)', carbs: 'פחמימות (גרם)', sugar: 'סוכרים (גרם)',
  fiber: 'סיבים תזונתיים (גרם)', protein: 'חלבונים (גרם)', calcium: 'סידן (מ"ג)', potassium: 'אשלגן (מ"ג)', iron: 'ברזל (מ"ג)',
};

/** The order of the law of 2017, and the one that was usual before */
const ORDERS: Name[][] = [
  ['calories', 'fat', 'saturatedFat', 'transFat', 'cholesterol', 'sodium', 'carbs', 'sugar', 'spoons', 'fiber', 'protein', 'calcium', 'iron'],
  ['calories', 'protein', 'carbs', 'sugar', 'spoons', 'fiber', 'fat', 'saturatedFat', 'transFat', 'cholesterol', 'sodium', 'calcium', 'iron'],
];
/** Price of leaving a nutrient out: the first four are on every label */
const MISSING: Partial<Record<Name, number>> = { calories: 1.2, fat: 1.2, carbs: 1.2, protein: 1.2, sodium: 0.5, saturatedFat: 0.3, sugar: 0.3, transFat: 0.15, cholesterol: 0.15, fiber: 0.1 };
/** Price of an amount that belongs to no nutrient */
const UNUSED = 0.7;

/** "49" -> 4.9 and 0.49: the decimal point is what the reader loses, each with its price */
function withPoint(value: number): [number, number][] {
  const text = String(value);
  if (!/^[1-9]\d+$/.test(text)) return [];
  return [1, 2].filter((d) => d < text.length).map((d) => [value / 10 ** d, (d === 1 ? 0.35 : 0.5) + (text.endsWith('0') ? 0.5 : 0)]);
}

/** What an amount itself says about its nutrient: energy, sodium and the like are whole numbers */
function plausible(name: Name, value: number): number {
  const whole = Number.isInteger(value);
  if (name === 'transFat') return value === 0.5 ? 0.4 : value > 2 ? -1.2 : 0;
  if (name === 'calories') return whole ? 0 : -1.2;
  if (name === 'iron') return value > 30 ? -1.2 : 0;
  return !whole && (name === 'sodium' || name === 'cholesterol' || name === 'calcium' || name === 'potassium') ? -0.6 : 0;
}

const amountOf = (text: string): number => Number(/\d+(?:[.,]\d+)?/.exec(text)?.[0].replace(',', '.') ?? NaN);

/** The amounts beside the names; one that was not read follows from the other column when that one is larger. */
function firstColumn(rows: TableRow[]): number[] {
  const values = rows.map((r) => amountOf(r.amounts[0]!));
  const others = rows.map((r) => amountOf(r.amounts[1] ?? ''));
  const ratios = values.flatMap((v, i) => (v > 0 && others[i]! > 0 ? [others[i]! / v] : [])).sort((a, b) => a - b);
  const ratio = ratios[ratios.length >> 1] ?? 0;
  const sure = ratios.length >= 4 && ratio >= 1 && ratios.filter((r) => Math.abs(r / ratio - 1) < 0.1).length > ratios.length / 2;
  return values.map((v, i) => (Number.isNaN(v) && sure ? Math.round((others[i]! / ratio) * 10) / 10 : v));
}

/** How well the text beside each row fits each nutrient, -1..1 */
function evidence(rows: TableRow[], lines: OcrLine[], pitch: number): Map<Name, number>[] {
  return rows.map(({ level }) => {
    const like = new Map<Name, number>();
    for (const line of lines) {
      const off = Math.abs((line.y0 + line.y1) / 2 - level) / pitch;
      if (off > 0.62) continue;
      const near = off < 0.3 ? 1 : 1 - (off - 0.3);
      for (const word of line.text.match(/[א-ת]{3,}/g) ?? [])
        for (const name of Object.keys(WORDS) as Name[])
          for (const known of WORDS[name]) like.set(name, Math.max(like.get(name) ?? 0, likeness(word, known) * near));
    }
    // "חומצות שומן רוויות" also names fat
    const part = Math.max(like.get('saturatedFat') ?? 0, like.get('transFat') ?? 0);
    if (part > 0.55) like.set('fat', 0);
    if ((like.get('spoons') ?? 0) > 0.6) like.set('sugar', 0);
    const best = Math.max(0, ...like.values());
    const out = new Map<Name, number>();
    for (const name of Object.keys(WORDS) as Name[]) {
      const own = like.get(name) ?? 0;
      // A weak match says nothing; a good match of another name speaks against this one
      out.set(name, own >= best && own > 0.55 ? own : best > 0.7 ? -best : 0);
    }
    return out;
  });
}

interface Pick {
  score: number;
  names: (Name | null)[];
}

/**
 * The best way to give the nutrients `order[f..]` to the rows `r..`, both in order (by memo).
 * `hidden[r]` is the share of the price for a nutrient that is missing above row `r`: low where the
 * table has an empty place for it, high where the rows stand close together.
 */
function align(order: Name[], rows: TableRow[], fits: Map<Name, number>[], values: number[], hidden: number[], fixed: Map<Name, number>): Pick {
  const memo = new Map<number, Pick>();
  const taken = new Set(fixed.values());
  const from = (f: number, r: number): Pick => {
    if (r === rows.length) {
      let score = 0;
      for (let i = f; i < order.length; i++) score -= fixed.has(order[i]!) ? 99 : (MISSING[order[i]!] ?? 0) * hidden[r]!;
      return { score, names: [] };
    }
    const key = f * 100 + r;
    const known = memo.get(key);
    if (known) return known;
    let best: Pick = { score: -Infinity, names: [] };
    const consider = (gain: number, name: Name | null, next: Pick) => {
      if (gain + next.score >= best.score) best = { score: gain + next.score, names: name === null ? [null, ...next.names] : [name, ...next.names] };
    };
    // This amount is no nutrient of ours, for example the "100" of the title
    if (!taken.has(r)) consider(r > 0 ? -UNUSED : rows[r]!.amounts.some((a) => amountOf(a) === 100) ? -0.1 : -0.3, null, from(f, r + 1));
    if (f < order.length) {
      const name = order[f]!;
      const own = fixed.get(name);
      if (own === undefined) {
        const skipped = from(f + 1, r);
        const score = skipped.score - (MISSING[name] ?? 0) * hidden[r]!;
        if (score > best.score) best = { score, names: skipped.names };
      }
      if (own === r || (own === undefined && !taken.has(r))) consider((fits[r]!.get(name) ?? 0) * 1.5 + plausible(name, values[r]!), name, from(f + 1, r + 1));
    }
    memo.set(key, best);
    return best;
  };
  return from(0, 0);
}

/** How well four amounts explain each other: -1..2 */
function energyFit(calories: number, fat: number, carbs: number, protein: number): number {
  if (![calories, fat, carbs, protein].every(Number.isFinite) || fat + carbs + protein > 105 || calories > 950) return -1;
  const miss = Math.abs(protein * 4 + carbs * 4 + fat * 9 - calories);
  return miss <= Math.max(4, calories * 0.05) ? 2 : miss <= Math.max(8, calories * 0.12) ? 1 : miss <= Math.max(15, calories * 0.25) ? 0 : -1;
}

/** True when the row at `level` is the one of trans fat */
const lessThanHalf = (level: number, lines: OcrLine[], pitch: number) =>
  (evidence([{ level, amounts: [] }], lines, pitch)[0]!.get('transFat') ?? 0) > 0.55;

export interface NamedRows {
  /** The table as text with clean names, for `parseNutritionLabel` */
  text: string;
  /** True when the energy proves the four main amounts */
  proven: boolean;
}

/** Gives every amount of the table its nutrient, or returns null when too little speaks for it. */
export function nameRows(table: HebrewTable, lines: OcrLine[]): NamedRows | null {
  const { rows } = table;
  if (rows.length < 4 || rows.length > 24) return null;
  const gaps = rows.slice(1).map((r, i) => r.level - rows[i]!.level).sort((a, b) => a - b);
  const pitch = Math.max(table.height, gaps[gaps.length >> 2]!);
  const fits = evidence(rows, lines, Math.max(table.height, gaps[gaps.length >> 1]!));
  const hidden = [...rows, null].map((row, r) =>
    r === 0 || row === null ? 0.7 : row.level - rows[r - 1]!.level > pitch * 1.5 ? 0.4 : 1.4
  );
  const values = firstColumn(rows);

  let best: { pick: Pick; total: number; energy: number; amounts: Map<number, number> } | undefined;
  for (const [age, order] of ORDERS.entries()) {
    const main = order.filter((n) => n === 'calories' || n === 'fat' || n === 'carbs' || n === 'protein');
    const settle = (fixed: Map<Name, number>, energy: number, amounts: Map<number, number>) => {
      const pick = align(order, rows, fits, values, hidden, fixed);
      // The old order needs names that speak for it: a wrong order can fit the energy by chance
      const total = pick.score + energy - age * 0.8;
      if (!best || total > best.total) best = { pick, total, energy, amounts };
    };
    // By names and order alone, when one of the four is hidden
    settle(new Map(), 0, new Map());
    const tryRows = (at: number[]) => {
      const next = at.length === 0 ? 0 : at[at.length - 1]! + 1;
      if (at.length < 4) {
        for (let r = next; r < rows.length; r++) if ((fits[r]!.get(main[at.length]!) ?? 0) > -0.8 && values[r]! >= 0) tryRows([...at, r]);
        return;
      }
      const row = Object.fromEntries(main.map((n, i) => [n, at[i]!])) as Record<string, number>;
      const [c, f, h, p] = [row.calories!, row.fat!, row.carbs!, row.protein!];
      // A lost decimal point is the usual misread
      const options = (r: number): [number, number][] => [[values[r]!, 0], ...withPoint(values[r]!)];
      let energy = -1;
      let amounts = new Map<number, number>();
      for (const [fat, a] of options(f))
        for (const [carbs, b] of options(h))
          for (const [protein, d] of options(p)) {
            const fit = energyFit(values[c]!, fat, carbs, protein) - a - b - d;
            if (fit > energy) [energy, amounts] = [fit, new Map([[f, fat], [h, carbs], [p, protein]])];
          }
      if (energy > 0) settle(new Map(main.map((n, i) => [n, at[i]!])), energy, amounts);
    };
    tryRows([]);
  }
  if (!best) return null;
  const { pick, energy, amounts } = best;
  const readIn = (list: (Name | null)[]) => list.filter((n, r) => n && (fits[r]!.get(n) ?? 0) > 0.55).length;
  let { names } = pick;
  let read = readIn(names);
  // A label with an order of its own: then only the names count
  const own = fits.map((fit) => [...fit].reduce<Name | null>((top, [n, v]) => (v > 0.7 && v > (top ? fit.get(top)! : 0) ? n : top), null));
  const clear = own.map((n, r) => (n && own.indexOf(n) === r ? n : null));
  const free = readIn(clear) > read + 1;
  if (free) [names, read] = [clear, readIn(clear)];
  // The order alone is no proof: either the energy fits or enough names were read
  const proven = !free && energy >= 1;
  if (!proven && (read < 3 || read < rows.length * 0.3)) return null;
  if (read < 2 && energy < 1.6) return null;

  const text = names.flatMap((name, r) => {
    const title = name && TITLE[name];
    if (!title) return [];
    const value = (proven ? amounts.get(r) : undefined) ?? values[r]!;
    if (Number.isNaN(value)) return [];
    // Labels print "less than 0.5" for it, and the words before the number are not read
    return [`${title} ${name === 'transFat' && value === 0.5 ? 'פחות מ ' : ''}${value} ${rows[r]!.amounts.slice(1).join(' ')}`.trim()];
  });
  if (!text.some((line) => line.startsWith(TITLE.transFat!)) && table.halves.some((level) => lessThanHalf(level, lines, pitch))) text.push(`${TITLE.transFat} פחות מ 0.5`);
  return { text: ['ב-100 גרם', ...text].join('\n'), proven };
}
