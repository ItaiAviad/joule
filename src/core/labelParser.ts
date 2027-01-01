/**
 * Offline nutrition-label text parser (Hebrew + English).
 *
 * Takes raw OCR text from a photographed nutrition facts table and extracts
 * the values Joule tracks. Pure string logic with no DOM or OCR dependency so
 * it is fully unit-testable and works with any text recognizer.
 *
 * Results are a best-effort pre-fill: the user always reviews before saving.
 */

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
  field: LabelField | 'salt';
  match: RegExp;
  /** Skip the row when this also matches */
  reject?: RegExp;
}

// Order matters: specific rows are tested before the generic rows they contain.
const RULES: FieldRule[] = [
  { field: 'saturatedFat', match: /רווי|רוויות|saturat|satur[eé]s/ },
  { field: 'transFat', match: /טרנס|טראנס|trans/ },
  { field: 'cholesterol', match: /כולסטרול|cholesterol/ },
  { field: 'addedSugar', match: /סוכר(ים)? מוס[ףפ]|added sugar|sugars? added/ },
  {
    field: 'sugar',
    match: /סוכר|sugar/,
    reject: /כפיות|כפית|teaspoon|alcohol|polyol|רב.?כהל|free|ללא/,
  },
  { field: 'carbs', match: /פחמימ|carbohydrate|carbs?\b|glucides/ },
  { field: 'fiber', match: /סיבים|סיבי תזונ|fib(?:er|re)/ },
  { field: 'protein', match: /חלבונ|חלבון|protein/ },
  { field: 'fat', match: /שומנ|שומן|\bfat\b|lipid/ },
  { field: 'sodium', match: /נתרן|sodium/ },
  { field: 'salt', match: /מלח|\bsalt\b/ },
  { field: 'potassium', match: /אשלגן|potassium/ },
  { field: 'calcium', match: /סידן|calcium/ },
  { field: 'iron', match: /ברזל|\biron\b/ },
  { field: 'calories', match: /קלוריות|אנרגיה|קק.?ל|energy|calories|\bkcal\b/ },
];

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
  return raw
    .replace(/[\u200e\u200f\u202a-\u202e]/g, '') // bidi control marks
    .replace(/[“”״„]/g, '"')
    .replace(/[‘’׳]/g, "'")
    .replace(/[|¦]/g, ' ')
    .replace(/(\d)\s*[,،]\s*(\d)/g, '$1.$2') // decimal comma
    .replace(/(\d)[oO](?=\d|\b)/g, '$10') // 1O -> 10
    .replace(/\b[oO](?=[.,]\d)/g, '0') // O.5 -> 0.5
    .toLowerCase();
}

interface NumToken {
  value: number;
  index: number;
  lessThan: boolean;
  percent: boolean;
  unit: string;
}

const NUM_RE =
  /(<|פחות\s*מ\s*-?\s*|less than\s*)?(\d+(?:\.\d+)?)\s*(%|kcal|kj|mg|mcg|µg|g\b|מ"?ג|מק"?ג|גרם|ג'|קק"?ל|קלוריות|ק"?ג'?אול)?/g;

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

/** Position of the per-100g column among a row's numbers (0 = first number). */
function detectPer100Column(lines: string[]): { index: number; hasPer100: boolean; hasServing: boolean } {
  for (const line of lines) {
    const p100 = line.search(/100\s*(?:גרם|ג'|ג(?![א-ת])|מ"?ל|g\b|ml|gr)/);
    if (p100 === -1) continue;
    const pServ = line.search(/מנה|serving|portion/);
    if (pServ === -1) return { index: 0, hasPer100: true, hasServing: false };
    return { index: p100 < pServ ? 0 : 1, hasPer100: true, hasServing: true };
  }
  return { index: 0, hasPer100: false, hasServing: false };
}

function detectServingGrams(text: string): number | undefined {
  const patterns = [
    /serving size[^\n\d(]*\(?\s*(?:[\d./]+\s*[a-z]+\s*\(?\s*)?(\d+(?:\.\d+)?)\s*(?:g|ml)\b/,
    /serving size[^\n]*?(\d+(?:\.\d+)?)\s*(?:g|ml)\b/,
    /(?:גודל מנה|מנה מומלצת|למנה|מנה)[^\n\d]{0,24}(\d+(?:\.\d+)?)\s*(?:גרם|ג'|ג(?![א-ת])|מ"?ל)/,
    /per (?:serving|portion)[^\n\d]{0,16}(\d+(?:\.\d+)?)\s*(?:g|ml)\b/,
  ];
  for (const re of patterns) {
    const m = re.exec(text);
    const v = m ? Number(m[1]) : NaN;
    if (Number.isFinite(v) && v > 0 && v <= 2000 && v !== 100) return v;
  }
  return undefined;
}

function energyFromLine(line: string, column: number): number | undefined {
  // Explicit kcal wins when both kJ and kcal are printed ("1046 kJ / 250 kcal")
  const kcal = [...line.matchAll(/(\d+(?:\.\d+)?)\s*(?:kcal|קק"?ל|קלוריות|cal\b)/g)];
  if (kcal.length > 0) {
    const pick = kcal[Math.min(column, kcal.length - 1)]!;
    return Number(pick[1]);
  }
  const kj = [...line.matchAll(/(\d+(?:\.\d+)?)\s*(?:kj|ק"?ג'?אול)/g)];
  const nums = numbersIn(line).filter((n) => !n.percent);
  if (kj.length > 0 && nums.length === kj.length) {
    const pick = kj[Math.min(column, kj.length - 1)]!;
    return Math.round(Number(pick[1]) / 4.184);
  }
  // "Energy (kJ/kcal) 1046 / 250": the smaller of a kJ/kcal pair is kcal
  if (/kj/.test(line) && nums.length >= 2) {
    const [a, b] = [nums[0]!.value, nums[1]!.value];
    const ratio = Math.max(a, b) / Math.max(1, Math.min(a, b));
    if (ratio > 3.8 && ratio < 4.6) return Math.min(a, b);
  }
  const pick = nums[Math.min(column, nums.length - 1)];
  return pick?.value;
}

export interface OcrLine {
  text: string;
  /** Vertical extent of the line in image pixels */
  y0: number;
  y1: number;
  /** The words with their horizontal extent, when the recognizer gives them */
  words?: { text: string; x0: number; x1: number }[];
}

const HEBREW_CHARS = /[\u0590-\u05FF]/;
const DIGIT_TOKEN = /\d+(?:[.,]\d+)?\s*%?/g;
// Standalone numbers only: digits glued to letters ("01125N", "M1%P") are the
// Latin model's misreadings of Hebrew glyphs, not values.
const STANDALONE_NUMBER = /(?<![\w'"%.,-])\d+(?:[.,]\d+)?\s*%?(?![\w'"-])/g;

/** True when at least two rows carry a Hebrew nutrient name (the Hebrew model also "reads" Latin text). */
export const isHebrewLabel = (lines: OcrLine[]): boolean =>
  lines.filter(({ text }) => {
    const hebrew = normalizeLabelText(text).replace(/[a-z]+/g, ' ');
    return HEBREW_CHARS.test(hebrew) && RULES.some((r) => r.match.test(hebrew));
  }).length >= 2;

/**
 * Combine two OCR passes over the same label image.
 *
 * A Hebrew model reads the row labels but often drops decimal points and
 * misreads digits; a Latin model reads the numbers reliably but not the
 * Hebrew. For every Hebrew nutrient row, the numbers are taken from the
 * vertically matching line of the digits pass. Numbers are reversed into
 * reading order (right-to-left: the column next to the label comes first).
 */
export function mergeOcrPasses(primary: OcrLine[], digits: OcrLine[]): string {
  const out: string[] = [];
  for (const line of primary) {
    const text = line.text.trim();
    if (!text) continue;
    const norm = normalizeLabelText(text);
    const isRow = RULES.some((r) => r.match.test(norm));
    if (!isRow || !HEBREW_CHARS.test(text) || /פחות|less than|</.test(norm)) {
      out.push(text);
      continue;
    }
    const mid = (line.y0 + line.y1) / 2;
    const height = Math.max(1, line.y1 - line.y0);
    let best: OcrLine | undefined;
    let bestDist = height * 0.6;
    for (const d of digits) {
      const dist = Math.abs((d.y0 + d.y1) / 2 - mid);
      if (dist < bestDist) {
        best = d;
        bestDist = dist;
      }
    }
    // Hebrew letters look like digits to the Latin model: skip what it read on top of a Hebrew word
    const names = (line.words ?? []).filter((w) => HEBREW_CHARS.test(w.text));
    const digitText = best?.words
      ? best.words
          .filter((d) => !names.some((n) => (d.x0 + d.x1) / 2 > n.x0 && (d.x0 + d.x1) / 2 < n.x1))
          .map((d) => d.text)
          .join(' ')
      : best?.text;
    const nums = digitText ? (digitText.match(STANDALONE_NUMBER) ?? []).map((n) => n.trim()) : [];
    if (nums.length === 0) {
      out.push(text);
      continue;
    }
    out.push(`${text.replace(DIGIT_TOKEN, ' ').replace(/\s+/g, ' ').trim()} ${nums.reverse().join(' ')}`);
  }
  return out.join('\n');
}

/** Parse OCR text of a nutrition label into structured values. */
export function parseNutritionLabel(rawText: string): ParsedLabel {
  const text = normalizeLabelText(rawText);
  const lines = text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const cols = detectPer100Column(lines);
  const servingGrams = detectServingGrams(text);
  const basis: ParsedLabel['basis'] =
    cols.hasPer100 || !(servingGrams || /serving|למנה|per portion/.test(text))
      ? 'per100g'
      : 'perServing';
  const column = basis === 'per100g' ? cols.index : 0;

  const values: Partial<Record<LabelField, number>> = {};
  let saltGrams: number | undefined;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const rule = RULES.find((r) => r.match.test(line) && !(r.reject && r.reject.test(line)));
    if (!rule) continue;

    // A row naming both carbs and sugars without "of which" is the carbs row
    let field = rule.field;
    if (field === 'sugar' && /פחמימ|carbohydrate/.test(line) && !/מתוכ|of which|incl/.test(line)) {
      field = 'carbs';
    }
    if (field !== 'salt' && values[field] !== undefined) continue;
    if (field === 'salt' && saltGrams !== undefined) continue;

    // Numbers may wrap onto the next OCR line when the table is split
    let source = line;
    let labelEnd = (rule.match.exec(line)?.index ?? 0) + (rule.match.exec(line)?.[0].length ?? 0);
    let nums = numbersIn(line).filter((n) => !n.percent);
    if (nums.length === 0) {
      const next = lines[i + 1];
      if (next && !RULES.some((r) => r.match.test(next))) {
        source = next;
        labelEnd = 0;
        nums = numbersIn(next).filter((n) => !n.percent);
      }
    }
    if (nums.length === 0) continue;

    let value: number | undefined;
    if (field === 'calories') {
      value = energyFromLine(source, column);
    } else {
      const after = nums.filter((n) => n.index >= labelEnd);
      const ordered = after.length > 0 ? after : nums;
      const tok = ordered[Math.min(column, ordered.length - 1)]!;
      value = tok.lessThan ? 0 : tok.value;

      // Sodium / minerals printed in grams instead of milligrams
      if (
        (field === 'sodium' || field === 'potassium' || field === 'calcium') &&
        /^(g|גרם|ג')$/.test(tok.unit) &&
        value < 20
      ) {
        value = Math.round(value * 1000);
      }
    }
    if (value === undefined || !Number.isFinite(value)) continue;

    if (field === 'salt') {
      saltGrams = value;
      continue;
    }
    if (basis === 'per100g' && value > MAX_PER_100G[field]) continue;
    values[field] = value;
  }

  // Salt (g) -> sodium (mg) when sodium itself is not printed
  if (values.sodium === undefined && saltGrams !== undefined && saltGrams < 100) {
    values.sodium = Math.round(saltGrams * 400);
  }

  const matched = Object.keys(values).length;
  const core = (['calories', 'protein', 'carbs', 'fat'] as const).filter(
    (k) => values[k] !== undefined
  ).length;
  let confidence = core / 4;
  const est = (values.protein ?? 0) * 4 + (values.carbs ?? 0) * 4 + (values.fat ?? 0) * 9;
  if (core === 4 && est > 0 && values.calories) {
    const ratio = values.calories / est;
    // Printed energy rarely strays far from the 4/4/9 estimate
    confidence = ratio > 0.7 && ratio < 1.35 ? 1 : 0.6;
  } else if (core === 4) {
    confidence = 0.85;
  }

  return { values, basis, servingGrams, confidence, matched };
}
