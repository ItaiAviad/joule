export type MeasurementUnitId = 'g' | 'oz' | 'lb' | 'ml' | 'tsp' | 'tbsp' | 'cup';

export interface MeasurementUnit {
  id: MeasurementUnitId;
  label: string;
  gramsPerUnit: number;
  presets: number[];
}

export const MEASUREMENT_UNITS: MeasurementUnit[] = [
  { id: 'g', label: 'g', gramsPerUnit: 1, presets: [25, 50, 100, 150, 200, 250] },
  { id: 'oz', label: 'oz', gramsPerUnit: 28.3495, presets: [1, 2, 3, 4, 6, 8] },
  { id: 'lb', label: 'lb', gramsPerUnit: 453.592, presets: [0.25, 0.5, 0.75, 1, 1.5] },
  { id: 'ml', label: 'ml', gramsPerUnit: 1, presets: [50, 100, 150, 200, 250, 330] },
  { id: 'tbsp', label: 'tbsp', gramsPerUnit: 15, presets: [0.5, 1, 1.5, 2, 3] },
  { id: 'tsp', label: 'tsp', gramsPerUnit: 5, presets: [0.5, 1, 2, 3] },
  { id: 'cup', label: 'cup', gramsPerUnit: 240, presets: [0.25, 0.5, 0.75, 1, 1.5, 2] },
];

export const UNIT_BY_ID: Record<MeasurementUnitId, MeasurementUnit> = Object.fromEntries(
  MEASUREMENT_UNITS.map((u) => [u.id, u])
) as Record<MeasurementUnitId, MeasurementUnit>;

/** Convert any supported unit amount to grams */
export function toGrams(amount: number, gramsPerUnit: number): number {
  return Math.max(0, amount * gramsPerUnit);
}

/** Convert grams to another unit with clean readable precision */
export function fromGrams(grams: number, gramsPerUnit: number): number {
  if (gramsPerUnit <= 0) return 0;
  const raw = Math.max(0, grams) / gramsPerUnit;
  if (gramsPerUnit === 1) return Math.round(raw * 10) / 10;
  return Math.round(raw * 100) / 100;
}
