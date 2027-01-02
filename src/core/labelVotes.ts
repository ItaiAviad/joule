/** Joins what several pictures of one label say, so that no single bad picture decides. */
import type { LabelField, ParsedLabel } from '@/core/labelParser';

const MAIN = ['calories', 'protein', 'carbs', 'fat'] as const;

/** The reading that most pictures support. One seen only once among many is a misread and stays out. */
export function voteLabels(looks: ParsedLabel[]): ParsedLabel | null {
  const count = (basis: ParsedLabel['basis']) => looks.filter((l) => l.basis === basis).reduce((sum, l) => sum + l.confidence, 0);
  const basis = count('perServing') > count('per100g') ? 'perServing' : 'per100g';
  const same = looks.filter((l) => l.basis === basis && l.matched > 0);
  if (same.length === 0) return null;
  const best = same.reduce((a, b) => (b.confidence * 10 + b.matched >= a.confidence * 10 + a.matched ? b : a));
  const values: ParsedLabel['values'] = {};
  for (const field of new Set(same.flatMap((l) => Object.keys(l.values) as LabelField[]))) {
    const votes = new Map<number, number>();
    for (const { values: v, confidence } of same) {
      const value = v[field];
      if (value !== undefined) votes.set(value, (votes.get(value) ?? 0) + 0.5 + confidence);
    }
    const [value, weight] = [...votes].sort((a, b) => b[1] - a[1])[0]!;
    if (same.length < 4 || weight > 1.5) values[field] = value;
  }
  // The four main values belong together: take them from the picture where they fit the energy
  if (best.confidence === 1) for (const field of MAIN) values[field] = best.values[field];
  return { ...best, values, matched: Object.keys(values).length, servingGrams: best.servingGrams ?? same.find((l) => l.servingGrams)?.servingGrams };
}

/** True when two pictures agree on the four main values and these fit the energy. */
export function agreed(looks: ParsedLabel[]): boolean {
  const sure = looks.filter((l) => l.confidence === 1);
  return sure.some((a, i) => sure.slice(i + 1).some((b) => a.basis === b.basis && MAIN.every((f) => a.values[f] === b.values[f])));
}
