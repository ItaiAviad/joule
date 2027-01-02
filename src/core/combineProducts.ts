/** Puts the answers of several sources for one barcode together into the most credible product. */
import type { NutrientProfile } from '../types/nutrition';
import { isUpcCode } from './barcode';
import { assessProfile, profilesAgree, type Assessment } from './foodCredibility';
import { dropImpossible, type Profile, type ProfileHints } from './profileRepair';
import type { RetailProduct } from './retailProduct';

/**
 * How much a source is trusted. The supermarkets show the label data of the manufacturer (GS1);
 * anyone can write in Open Food Facts.
 */
const SOURCE_WEIGHT: Record<string, number> = {
  'rami-levy': 1,
  shufersal: 0.97,
  usda: 0.9,
  off: 0.8,
};
const weightOf = (p: RetailProduct) => SOURCE_WEIGHT[p.source ?? ''] ?? 0.7;

/** Above this the values are consistent enough to log without a second opinion */
const CREDIBLE = 0.8;
const AGREEMENT_BONUS = 0.25;

export interface CombinedProduct {
  product: RetailProduct;
  /** Consistency of the values, 0 to 1 (see `assessProfile`) */
  score: number;
  /** Energy and macros are complete, consistent and not contradicted: no need to ask longer */
  credible: boolean;
  /** Nothing that matters is missing, so a slower source could not add much */
  full: boolean;
}

interface Candidate extends Assessment {
  from: RetailProduct;
  rank: number;
}

const hintsOf = (p: RetailProduct): ProfileHints => ({
  servingGrams: p.servingGrams,
  polyols: p.polyols,
  // The Israeli supermarkets show the local label of an American product
  fiberInCarbs: isUpcCode(p.barcode) && (p.source === 'off' || p.source === 'usda'),
});

const HEBREW = /[\u0590-\u05FF]/;
const LATIN = /[a-z]/i;

/** How well a text works as the name of a food: words, not a code, a weight or the brand alone */
export function nameQuality(name: string | undefined, brand?: string): number {
  const text = (name ?? '').trim();
  const words = text.split(/[\s,\-–]+/).filter((w) => /\p{L}{2,}/u.test(w));
  if (words.length === 0 || /\uFFFD|&[a-z#0-9]+;/i.test(text)) return 0;
  let score = Math.min(words.length, 4);
  if (brand && text.toLowerCase() === brand.trim().toLowerCase()) score -= 2;
  if (text.length > 70) score -= 1;
  // A name in French or German helps less than an English or Hebrew one
  if (/[À-ÖØ-öø-ÿ]/.test(text)) score -= 1.5;
  // Shouted or never capitalized: written for a stock list, not for people
  if (!HEBREW.test(text) && text.length > 8 && text === text.toUpperCase()) score -= 0.5;
  if (!HEBREW.test(text) && words.length > 2 && text === text.toLowerCase()) score -= 2;
  return Math.max(0.1, score);
}

function pickNames(ordered: RetailProduct[]): Pick<RetailProduct, 'name' | 'nameHe'> {
  const best = (names: { text?: string; brand?: string }[]) =>
    names
      .filter((n) => n.text?.trim())
      .map((n, i) => ({ text: n.text!.trim(), score: nameQuality(n.text, n.brand) - i * 0.3 }))
      .sort((a, b) => b.score - a.score)[0];
  const all = ordered.flatMap((p) => [p.name, p.nameHe].map((text) => ({ text, brand: p.brand })));
  const hebrew = best(all.filter((n) => HEBREW.test(n.text ?? '')));
  const inLatin = (text?: string) => LATIN.test(text ?? '') && !HEBREW.test(text ?? '');
  const other = best(all.filter((n) => inLatin(n.text)));
  if (!hebrew && !other) return { name: best(all)?.text, nameHe: undefined };
  if (!other || (hebrew && hebrew.score - other.score >= 1.5)) {
    return { name: hebrew?.text, nameHe: undefined };
  }
  return { name: other.text, nameHe: hebrew?.text };
}

/** When two sources differ by 1000 times, one of them has grams: the larger value is in milligrams */
function checkedSodium(own: number | undefined, others: (number | undefined)[]): number | undefined {
  if (!own) return own;
  const inMilligrams = others.find((v) => v && Math.abs(v / own / 1000 - 1) < 0.3);
  return inMilligrams ?? own;
}

/**
 * One product from all answers, or null without any. The best one is the base: its own consistency,
 * the trust in its source and the sources that agree with it decide. Only sources that agree with
 * the base fill what it does not list, so values of two different foods never mix.
 */
export function combineProducts(products: RetailProduct[]): CombinedProduct | null {
  if (products.length === 0) return null;
  // Two answers of one source are one opinion: the later one counts
  const bySource = new Map(products.map((p) => [p.source ?? p, p]));
  const candidates: Candidate[] = [...bySource.values()].map((from) => {
    const a = assessProfile(from.per100g, hintsOf(from));
    return { ...a, from, listed: dropImpossible(a.listed), rank: a.score * weightOf(from) };
  });
  const agreeing = (c: Candidate) =>
    candidates.filter((o) => o !== c && o.score >= 0.5 && profilesAgree(c.per100g, o.per100g));
  for (const c of candidates) {
    const support = agreeing(c).reduce((sum, o) => sum + weightOf(o.from) * o.score, 0);
    if (c.score > 0) c.rank += AGREEMENT_BONUS * support + (c.complete ? 0.2 : 0);
  }
  const ordered = [...candidates].sort((a, b) => b.rank - a.rank);
  const base = ordered[0]!;
  const friends = agreeing(base).sort((a, b) => b.rank - a.rank);

  const per100g: Profile = { ...base.listed };
  for (const friend of friends) {
    for (const [key, value] of Object.entries(friend.listed) as [keyof NutrientProfile, number | undefined][]) {
      if (per100g[key] === undefined && value !== undefined) per100g[key] = value;
    }
  }
  per100g.sodium = checkedSodium(per100g.sodium, friends.map((f) => f.listed.sodium));

  const sources = [base, ...friends, ...ordered.filter((c) => c !== base && !friends.includes(c))].map((c) => c.from);
  const serving = sources.find((p) => p.servingGrams && p.servingGrams >= 3 && p.servingGrams <= 500);
  const names = pickNames(sources);
  // What is still missing follows from the energy, if it does
  const final = assessProfile(dropImpossible(per100g), hintsOf(base.from));
  // A source alone stays as doubtful as it was before its repairs
  const score = friends.length > 0 ? final.score : Math.min(final.score, base.score);
  const credible = final.complete && (score >= CREDIBLE || (friends.length > 0 && score >= 0.6));
  return {
    product: {
      ...base.from,
      ...names,
      brand: sources.find((p) => p.brand?.trim())?.brand?.trim(),
      per100g: final.per100g,
      servingGrams: serving?.servingGrams,
      servingLabel: serving?.servingLabel,
    },
    score,
    credible,
    full: credible && weightOf(base.from) >= 0.9 && per100g.fiber !== undefined && per100g.sodium !== undefined,
  };
}
