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

export type BodyWeightUnitId = 'kg' | 'lb' | 'st';

export interface BodyWeightUnit {
  id: BodyWeightUnitId;
  label: string;
  kgPerUnit: number;
  step: number;
  decimals: number;
}

export const BODY_WEIGHT_UNITS: BodyWeightUnit[] = [
  { id: 'kg', label: 'kg', kgPerUnit: 1, step: 0.05, decimals: 1 },
  { id: 'lb', label: 'lb', kgPerUnit: 0.45359237, step: 0.1, decimals: 1 },
  { id: 'st', label: 'st', kgPerUnit: 6.35029318, step: 0.05, decimals: 2 },
];

export const BODY_WEIGHT_UNIT_BY_ID: Record<BodyWeightUnitId, BodyWeightUnit> = Object.fromEntries(
  BODY_WEIGHT_UNITS.map((u) => [u.id, u])
) as Record<BodyWeightUnitId, BodyWeightUnit>;

export function toKg(amount: number, unit: BodyWeightUnitId): number {
  return Math.max(0, amount * BODY_WEIGHT_UNIT_BY_ID[unit].kgPerUnit);
}

export function fromKg(kg: number, unit: BodyWeightUnitId, decimals?: number): number {
  const meta = BODY_WEIGHT_UNIT_BY_ID[unit];
  const raw = kg / meta.kgPerUnit;
  const d = decimals ?? meta.decimals;
  const factor = Math.pow(10, d);
  return Math.round(raw * factor) / factor;
}

export function formatWeightValue(kg: number, unit: BodyWeightUnitId, decimals?: number): string {
  const meta = BODY_WEIGHT_UNIT_BY_ID[unit];
  const d = decimals ?? meta.decimals;
  return (kg / meta.kgPerUnit).toFixed(d);
}

export type UnitSystem = 'metric' | 'imperial';

export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const totalInches = Math.round(cm / 2.54);
  return { feet: Math.floor(totalInches / 12), inches: totalInches % 12 };
}

export function feetInchesToCm(feet: number, inches: number): number {
  return Math.round((Math.max(0, feet) * 12 + Math.max(0, inches)) * 2.54);
}
