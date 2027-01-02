/** Repairs nutrient names with one or two misread letters ("מלסטרול", "carbohvdrate"). */
const HEBREW =
  'שומנים שומן רוויות פחמימות חלבונים סוכרים סיבים כולסטרול נתרן סידן אנרגיה קלוריות טראנס'.split(' ');
const LATIN = 'saturated saturates cholesterol sodium carbohydrate carbohydrates protein sugars calories calcium potassium'.split(' ');

/** Letters that look alike in print: a swap costs half a letter */
const ALIKE = ['תחהם', 'מתטס', 'כבנגפ', 'וןזיר', 'דרך', 'םס', 'ilt1', 'eco0', 'vy', 'nhru', 'mn'];
/** Thin letters that melt into the next one */
const THIN = /[ויil]/;

const swapCost = (a: string, b: string) =>
  a === b ? 0 : ALIKE.some((set) => set.includes(a) && set.includes(b)) ? 0.5 : 1;
const dropCost = (letter: string) => (THIN.test(letter) ? 0.5 : 1);

/** Edit distance where likely misreads cost less. */
function distance(a: string, b: string): number {
  let row = [0];
  for (const letter of b) row.push(row[row.length - 1]! + dropCost(letter));
  for (const from of a) {
    const next = [row[0]! + dropCost(from)];
    for (let j = 0; j < b.length; j++)
      next.push(Math.min(row[j]! + swapCost(from, b[j]!), row[j + 1]! + dropCost(from), next[j]! + dropCost(b[j]!)));
    row = next;
  }
  return row[b.length]!;
}

/** 0..1: how well a misread word matches a name; short words have to match better */
export function likeness(word: string, name: string): number {
  if (Math.abs(name.length - word.length) > 3) return 0;
  return Math.max(0, 1 - (distance(word, name) * 1.15) / Math.min(name.length, Math.max(4, word.length)));
}

/** The nutrient name that a misread word stands for, or the word itself. */
function nearest(word: string, names: string[]): string {
  if (names.includes(word)) return word;
  let best = word;
  let least = word.length < 5 ? 0.51 : 1.01;
  for (const name of names) {
    if (Math.abs(name.length - word.length) > 2) continue;
    // A longer name has more letters that prove it
    const cost = name.length >= 8 ? distance(word, name) / 1.5 : distance(word, name);
    if (cost < least) [best, least] = [name, cost];
  }
  return best;
}

/** Expects lower-case text. Words that are right, short or far from every name stay. */
export function repairNames(text: string): string {
  return text
    .replace(/[א-ת]{4,}/g, (word) => {
      const bare = word.length > 5 && word.startsWith('ה') ? word.slice(1) : word;
      return nearest(bare, HEBREW);
    })
    .replace(/[a-z01]{6,}/g, (word) => (/^(un|poly|mono|calori|saturat)/.test(word) || !/[a-z]{3}/.test(word) ? word : nearest(word, LATIN)));
}
