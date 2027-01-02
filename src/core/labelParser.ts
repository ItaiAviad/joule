/**
 * Offline nutrition-label text parser (Hebrew + English).
 *
 * Takes raw OCR text from a photographed nutrition facts table and extracts
 * the values Joule tracks. Pure string logic with no DOM or OCR dependency so
 * it is fully unit-testable and works with any text recognizer.
 *
 * Results are a best-effort pre-fill: the user always reviews before saving.
 */

import { fitDailyValue, settleReadings, withoutUnit, type Reading } from '@/core/labelChecks';
import { repairNames } from '@/core/labelWords';

export type LabelField =
  | 'calories'
  | 'protein'
  | 'carbs'
  | 'fat'
  | 'fiber'
  | 'sugar'
  | 'addedSugar'
  | 'saturatedFat'
  | 'transFat'
  | 'cholesterol'
  | 'sodium'
  | 'potassium'
  | 'calcium'
  | 'iron';

export interface ParsedLabel {
  /** Values as printed for the detected basis (grams, or mg for sodium/cholesterol/minerals) */
  values: Partial<Record<LabelField, number>>;
  /** Which column the values describe */
  basis: 'per100g' | 'perServing';
  /** Serving weight in grams/ml when the label states one */
  servingGrams?: number;
  /** 0..1: how trustworthy the read is (field coverage + energy/macro consistency) */
  confidence: number;
  /** Number of nutrient rows recognized */
  matched: number;
}

interface FieldRule {
  /** 'skip': a row that holds the name of a nutrient but another value */
  field: LabelField | 'salt' | 'skip';
  match: RegExp;
  /** Skip the row when this also matches */
  reject?: RegExp;
}

// Order matters: specific rows are tested before the generic rows they contain.
const RULES: FieldRule[] = [
  {
    field: 'skip',
    match:
      /calories from|(?:poly|mono|un)\s?-?(?:un)?saturat\w*(?:\s*fat)?|other carb\w*|(?:in)?soluble fib\w*|sugar alcohols?|בלתי רווי|כפיות|כפית|teaspoon|polyols?|רב.?כהל|omega|אומגה/,
  },
  { field: 'saturatedFat', match: /רווי|רוויות|רויות|saturat|satur[eé]s|\bsa[tl][.,]?\s*[fp]a/ },
  { field: 'transFat', match: /טרנס|טראנס|trans(?!p)|\b[tr][ai]{1,2}ns(?![a-z])/ },
  { field: 'cholesterol', match: /[כט]ולסטרול|cholest/ },
  { field: 'addedSugar', match: /סוכר(?:ים)? מוס[ףפ]|added sugar|sugars? added/ },
  { field: 'sugar', match: /סוכר|sugar/, reject: /free|ללא/ },
  { field: 'carbs', match: /פ[חתה]מימ|c[ao][rt]bo?h|\bcarbs?(?![a-z])|glucides/ },
  { field: 'fiber', match: /סיבים|סיבי תזונ|fib(?:er|re)/ },
  { field: 'protein', match: /חל[בכ]ונ|חל[בכ]ון|prote[il1]n/ },
  { field: 'fat', match: /שומנ|שומן|\bfat(?![a-z])|lipid/ },
  { field: 'sodium', match: /נתרן|sodi?um/ },
  { field: 'salt', match: /מלח|\bsalt(?![a-z])/ },
  { field: 'potassium', match: /אשלגן|\bpotas/ },
  { field: 'calcium', match: /סידן|calcium/ },
  { field: 'iron', match: /ברזל|\biron\b/ },
  { field: 'calories', match: /קלוריות|אנרגיה|קק.?ל|energy|calories|\d\s*kcal\b|\bkcal\b/ },
];

/** True when the text holds the name of a nutrient */
export const namesNutrient = (text: string): boolean => RULES.some((r) => r.match.test(text));

/** Reference amounts for an adult, not for the food */
const REFERENCE_ROW = /average adult|reference intake|calorie diet|calorie needs|מבוגר ממוצע/;
/** From here on a US label explains the daily values and lists them again per nutrient */
const DAILY_VALUE_NOTE = /percent daily|daily values? \(|values? are based|calorie diet|calorie needs/;

const MAX_PER_100G: Record<LabelField, number> = {
  calories: 950,
  protein: 100,
  carbs: 100,
  fat: 100,
  fiber: 100,
  sugar: 100,
  addedSugar: 100,
  saturatedFat: 100,
  transFat: 100,
  cholesterol: 3000,
  sodium: 40000,
  potassium: 20000,
  calcium: 20000,
  iron: 1000,
};

/** Normalize OCR quirks that would otherwise break number or keyword matching. */
export function normalizeLabelText(raw: string): string {
  const text = raw
    .replace(/[\u200e\u200f\u202a-\u202e]/g, '') // bidi control marks
    .replace(/[“”״„]/g, '"')
    .replace(/[‘’׳]/g, "'")
    .replace(/(?<![\w.,])[lI|](?=\s?m?g\b)/g, '1') // lg -> 1g
    .replace(/[|¦]/g, ' ')
    .toLowerCase()
    .replace(/(?<![\d.,])([1-9]\d{0,2}),(\d{3})(?=\s*(?:mg|kj|k?cal|מ"ג|קק))/g, '$1$2') // 2,400 mg
    .replace(/(\d)\s*[,،]\s*(\d)/g, '$1.$2') // decimal comma
    .replace(/(\d)o(?=\d|\b|m?g\b)/g, '$10') // 1O -> 10
    .replace(/(?<![\w.])[oöüd](?=[.,]\d|\s?(?:m|rn|n)?[gq]\b|%)/g, '0') // O.5 -> 0.5, Og -> 0g
    .replace(/(?<![\w.,])[it](?=g\b)/g, '1') // tg -> 1g
    .replace(/(\d)\s?(?:rn|nn?|rm)[gq]\b/g, '$1mg') // 140ng -> 140mg
    .replace(/(\d)\s?(?:[¢€£]g?|gg)(?![\w])/g, '$1g')
    .replace(/(\d\s?m?)q\b/g, '$1g')
    .replace(/(?<![a-z])\w{0,2}(?:alo|aio|a1o|lo|o)[rn]ies(?![a-z])/g, 'calories') // the edge of the picture cut it
    .replace(/\bk[ce]a[l1i!]/g, 'kcal')
    .replace(/(\d)\s*k[ce]a[l1i!]/g, '$1 kcal')
    .replace(/\((m?)[9q]\)/g, '($1g)') // "Fat (9)"
    // "Includes 10g Added Sugars": the only row with the value before its name
    .replace(/\b\w{0,2}nc\w*[.,]?\s*(<?\s*\d[\d.]*)\s*[gq]?\s*a\w{1,3}ed\s*s\w+/g, 'added sugars $1g');
  return repairNames(text);
}

interface NumToken {
  value: number;
  index: number;
  lessThan: boolean;
  percent: boolean;
  unit: string;
}

const NUM_RE =
  /(<|פחות\s*[א-ת]?\s*-?\s*|less than\s*)?(\d+(?:\.\d+)?)\s*(%|kcal|kj|mg|mcg|µg|g\b|מ"?ג|מק"?ג|גרם|ג'|קק"?ל|קלוריות|ק"?ג'?אול)?/g;

function numbersIn(line: string): NumToken[] {
  const out: NumToken[] = [];
  NUM_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = NUM_RE.exec(line)) !== null) {
    const value = Number(m[2]);
    if (!Number.isFinite(value)) continue;
    out.push({
      value,
      index: m.index,
      lessThan: Boolean(m[1]),
      percent: m[3] === '%',
      unit: m[3] ?? '',
    });
  }
  return out;
}

const PER_100 = /(?<![\d.])100\s*(?:גרם|ג'|ג(?![א-ת])|מ"?ל|[g9q](?!\d)|ml|gr)/;

/** Position of the per-100g column among a row's numbers (0 = first number). */
function detectPer100Column(lines: string[]): { index: number; hasPer100: boolean } {
  for (const line of lines) {
    const at = line.search(PER_100);
    if (at === -1) continue;
    // Something else comes first: "per serving 40g | per 100g", "30 g | 100 g"
    const before = line.slice(0, at);
    return { index: /מנה|serving|portion|\d\s*(?:g|ml|גרם)\b/.test(before) ? 1 : 0, hasPer100: true };
  }
  return { index: 0, hasPer100: false };
}

function detectServingGrams(text: string): number | undefined {
  const patterns = [
    /serv(?:ing|\.)? size[^\n\d(]*\(?\s*(?:[\d./]+\s*[a-z]+\s*\(?\s*)?(\d+(?:\.\d+)?)\s*(?:g|ml)\b/,
    /serv(?:ing|\.)? size[^\n]*?(\d+(?:\.\d+)?)\s*(?:g|ml)\b/,
    /(?:גודל מנה|מנה מומלצת|למנה|מנה)[^\n\d]{0,24}(\d+(?:\.\d+)?)\s*(?:גרם|ג'|ג(?![א-ת])|מ"?ל)/,
    /per (?:serving|portion)[^\n\d]{0,16}(\d+(?:\.\d+)?)\s*(?:g|ml)\b/,
    /(?:tbsp|cups?|pieces?|bars?|slices?|cookies?|oz)\b[^\n\d]{0,4}(\d+(?:\.\d+)?)\s*(?:g|ml)\b/,
  ];
  for (const re of patterns) {
    const m = re.exec(text);
    // "Serv. size  Cholesterol <5mg": the amount of a neighbor in a label with two panels
    const v = m && !namesNutrient(m[0]) ? Number(m[1]) : NaN;
    if (Number.isFinite(v) && v > 0 && v <= 2000 && v !== 100) return v;
  }
  return undefined;
}

const KCAL = /(\d+(?:\.\d+)?)\s*(?:kcal|קק"?ל|קלוריות|cal\b)/g;

/** Energy of a row, and how sure its unit is: 3 = kcal, 2 = no unit, 1 = converted from kJ. */
function energyFrom(row: string, column: number): { value: number; rank: number } | undefined {
  const at = <T>(list: T[]) => list[Math.min(column, list.length - 1)];
  const kcal = at([...row.matchAll(KCAL)]);
  if (kcal) return { value: Number(kcal[1]), rank: 3 };
  const nums = numbersIn(row).filter((n) => !n.percent && !/^m?g$/.test(n.unit));
  if (nums.length === 0) return undefined;
  const isKj = /kj|ק"?ג'?אול/.test(row);
  const isKcal = /kcal|קק"?ל|קלוריות/.test(row);
  // "Energy (kJ/kcal) 1046 / 250": the smaller one of each kJ/kcal pair is kcal
  const pairs: number[] = [];
  for (let i = 1; isKj && i < nums.length; i++) {
    const [low, high] = [nums[i - 1]!.value, nums[i]!.value].sort((a, b) => a - b) as [number, number];
    if (high / Math.max(1, low) > 3.9 && high / Math.max(1, low) < 4.5) {
      pairs.push(low);
      i++;
    }
  }
  const pair = at(pairs);
  if (pair !== undefined) return { value: pair, rank: 3 };
  const value = at(nums)!.value;
  if (isKj && !isKcal) return { value: Math.round(value / 4.184), rank: 1 };
  return { value, rank: isKcal ? 3 : 2 };
}

const GRAM_UNIT = /^(?:g|גרם|ג'|מ"?ג|mg)$/;
const inGrams = (field: FieldRule['field']) => !['calories', 'sodium', 'cholesterol', 'potassium', 'calcium', 'iron', 'skip'].includes(field);

/** The decimals of a table where most amounts carry their unit: a number without one lost it there */
function decimalsWithUnit(lines: string[]): number | undefined {
  let [withUnit, bare] = [0, 0];
  const decimals = [0, 0, 0, 0];
  for (const line of lines)
    for (const { rule, text, nameEnd } of rowsOf(line)) {
      if (!inGrams(rule.field) || rule.field === 'salt') continue;
      for (const n of numbersIn(text)) {
        if (n.percent || n.index < nameEnd) continue;
        if (GRAM_UNIT.test(n.unit)) {
          withUnit++;
          decimals[Math.min(3, (String(n.value).split('.')[1] ?? '').length)]!++;
        } else if (n.value > 0) bare++;
      }
    }
  // The usual number of them
  return withUnit >= 3 && withUnit >= bare ? decimals.indexOf(Math.max(...decimals)) : undefined;
}

/** The word "Calories" was not read: the one number without a name that fits the macros is the energy. */
function provenEnergy(lines: string[], { protein, carbs, fat }: Partial<Record<LabelField, Reading>>): Reading | undefined {
  if (!protein || !carbs || !fat) return undefined;
  const expected = protein.value * 4 + carbs.value * 4 + fat.value * 9;
  const fits = lines
    .filter((line) => !REFERENCE_ROW.test(line) && rowsOf(line).every(({ rule }) => rule.field === 'skip'))
    .flatMap(numbersIn)
    .filter((n) => !n.percent && !GRAM_UNIT.test(n.unit) && Math.abs(n.value - expected) <= Math.max(6, expected * 0.1));
  const found = new Set(fits.map((n) => n.value));
  return found.size === 1 ? { value: [...found][0]! } : undefined;
}

interface Row {
  rule: FieldRule;
  text: string;
  /** End of the nutrient name in `text` */
  nameEnd: number;
}

/** The nutrients of one text line: two when a label prints two tables side by side. */
function rowsOf(line: string): Row[] {
  const hits = RULES.flatMap((rule) =>
    [...line.matchAll(new RegExp(rule.match, 'g'))].map((m) => ({ rule, from: m.index, to: m.index + m[0].length }))
  ).sort((a, b) => a.from - b.from || b.to - a.to);
  const groups: (typeof hits)[] = [];
  for (const hit of hits) {
    const group = groups[groups.length - 1];
    const last = group?.[group.length - 1];
    const sameField = group?.some((h) => h.rule.field === hit.rule.field);
    if (group && last && (sameField || numbersIn(line.slice(last.to, hit.from)).length === 0)) group.push(hit);
    else groups.push([hit]);
  }
  return groups.flatMap((group, i) => {
    const from = i === 0 ? 0 : group[0]!.from;
    const text = line.slice(from, groups[i + 1]?.[0]?.from);
    const first = RULES.find((r) => group.some((h) => h.rule === r))!;
    if (first.reject?.test(text)) return [];
    // A row naming both carbs and sugars without "of which" is the carbs row
    const carbs = group.find((h) => h.rule.field === 'carbs');
    const isCarbs = first.field === 'sugar' && carbs && !/מתוכ|of which|incl/.test(text);
    const rule = isCarbs ? carbs.rule : first;
    return [{ rule, text, nameEnd: group.find((h) => h.rule === rule)!.to - from }];
  });
}

/** Parse OCR text of a nutrition label into structured values. */
export function parseNutritionLabel(rawText: string): ParsedLabel {
  const text = normalizeLabelText(rawText);
  let lines = text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const note = lines.findIndex((l) => DAILY_VALUE_NOTE.test(l));
  // The note can only follow the table
  if (note > 0 && lines.slice(0, note).filter((l) => rowsOf(l).length > 0).length >= 3) lines = lines.slice(0, note);

  const cols = detectPer100Column(lines);
  const servingGrams = detectServingGrams(text);
  const basis: ParsedLabel['basis'] =
    cols.hasPer100 || !(servingGrams || /serving|למנה|per portion|nutrition facts|daily value|%\s?dv/.test(text))
      ? 'per100g'
      : 'perServing';
  const column = basis === 'per100g' ? cols.index : 0;

  const decimals = decimalsWithUnit(lines);
  const isUs = basis === 'perServing' && /daily va|%\s?dv|nutrition facts/.test(text);
  const values: Partial<Record<LabelField, Reading>> = {};
  let saltGrams: number | undefined;
  let energyRank = 0;

  lines.forEach((line, i) => {
    if (REFERENCE_ROW.test(line)) return;
    const rows = rowsOf(line);
    for (const { rule, text: rowText, nameEnd } of rows) {
      const { field } = rule;
      if (field === 'skip') continue;
      if (field === 'calories') {
        const energy = energyFrom(rowText, column) ?? energyFrom(wrapped(lines, i) ?? '', column);
        if (!energy || energy.rank <= energyRank) continue;
        values.calories = { value: energy.value };
        energyRank = energy.rank;
        continue;
      }
      if (field === 'salt' ? saltGrams !== undefined : values[field] !== undefined) continue;

      const all = numbersIn(rowText);
      let nums = all.filter((n) => !n.percent);
      const after = nums.filter((n) => n.index >= nameEnd);
      if (after.length > 0) nums = after;
      // Numbers may wrap onto the next OCR line when the table is split
      if (nums.length === 0 && rows.length === 1) nums = numbersIn(wrapped(lines, i) ?? '').filter((n) => !n.percent);
      const token = nums[Math.min(column, nums.length - 1)];
      if (!token) continue;
      const other = nums.length === 2 ? nums[nums.indexOf(token) === 0 ? 1 : 0] : undefined;

      let value = token.lessThan ? 0 : token.value;
      // "12.59" on a label that prints units: the last digit is the "g" itself
      if (decimals !== undefined && !token.unit && inGrams(field)) value = withoutUnit(value, decimals);
      if (isUs && field !== 'salt') value = fitDailyValue(field, value, all.find((n) => n.percent && n.index > token.index)?.value);
      // Sodium / minerals printed in grams instead of milligrams
      const inMg = field === 'sodium' || field === 'potassium' || field === 'calcium';
      if (inMg && /^(g|גרם|ג')$/.test(token.unit) && value < 20) value = Math.round(value * 1000);
      if (field === 'salt') saltGrams = value;
      else values[field] = { value, other: token.lessThan || other?.lessThan ? undefined : other?.value };
    }
  });

  const energy = values.calories ?? provenEnergy(lines, values);
  if (energy) values.calories = energy;
  const settled = settleReadings(values, basis === 'per100g' ? 100 : servingGrams);
  if (basis === 'per100g')
    for (const [field, max] of Object.entries(MAX_PER_100G) as [LabelField, number][])
      if ((settled[field] ?? 0) > max) delete settled[field];

  // Salt (g) -> sodium (mg) when sodium itself is not printed
  if (settled.sodium === undefined && saltGrams !== undefined && saltGrams < 100) {
    settled.sodium = Math.round(saltGrams * 400);
  }

  const matched = Object.keys(settled).length;
  const { calories, protein = 0, carbs = 0, fat = 0 } = settled;
  const core = (['calories', 'protein', 'carbs', 'fat'] as const).filter((k) => settled[k] !== undefined).length;
  let confidence = core / 4;
  const est = protein * 4 + carbs * 4 + fat * 9;
  if (core === 4 && est > 0 && calories) {
    const ratio = calories / est;
    // Printed energy rarely strays far from the 4/4/9 estimate
    confidence = ratio > 0.7 && ratio < 1.35 ? 1 : 0.6;
  } else if (core === 4) {
    confidence = 0.85;
  }

  return { values: settled, basis, servingGrams, confidence, matched };
}

/** The line below, when it holds only the numbers of line `i` */
function wrapped(lines: string[], i: number): string | undefined {
  const next = lines[i + 1];
  return next && rowsOf(next).length === 0 ? next : undefined;
}
