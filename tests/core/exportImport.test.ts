import { describe, expect, it } from 'vitest';
import {
  buildFoodLogsCsv,
  buildLlmMarkdownExport,
  parseImportPayload,
} from '@/storage/exportImport';
import { DEFAULT_DASHBOARD_LAYOUT } from '@/types/dashboard';
import type { JouleExportPayload } from '@/types/export';

const SAMPLE: JouleExportPayload = {
  app: 'Joule',
  schemaVersion: 1,
  exportedAt: '2026-12-30T18:00:00.000Z',
  profile: {
    sex: 'male',
    age: 26,
    heightCm: 180,
    bmrFormula: 'auto',
    activityPreset: 'moderate',
    eatKcal: 250,
    tefPercent: 0.1,
    onboardingDismissed: true,
  },
  targets: { calories: 2200, protein: 165, carbs: 220, fat: 70, fiber: 30 },
  dashboardLayout: DEFAULT_DASHBOARD_LAYOUT,
  foodLogs: [
    {
      id: 'l1',
      date: '2026-12-30',
      hour: 9,
      minute: 15,
      foodId: 'seed:cottage-5',
      foodName: 'Cottage Cheese 5% (Tnuva)',
      foodNameHe: 'קוטג׳ 5% תנובה',
      source: 'binat',
      servingLabel: '1 container (250g)',
      quantity: 1,
      grams: 250,
      nutrients: { calories: 245, protein: 28.8, carbs: 3.8, fat: 12.5, fiber: 0 },
      createdAt: '2026-12-30T09:15:00.000Z',
    },
  ],
  weightEntries: [
    { id: 'w1', date: '2026-12-30', weightKg: 78.4, createdAt: '2026-12-30T07:00:00Z' },
  ],
  customFoods: [],
  recipes: [],
  cachedFoods: [],
};

describe('export / import portability', () => {
  it('round-trips JSON payload safely', () => {
    const parsed = parseImportPayload(JSON.stringify(SAMPLE));
    expect(parsed.foodLogs).toHaveLength(1);
    expect(parsed.targets.calories).toBe(2200);
  });

  it('builds LLM-readable Markdown and CSV exports', () => {
    const md = buildLlmMarkdownExport(SAMPLE);
    expect(md).toContain('# Joule Nutrition & Biometrics Export');
    expect(md).toContain('| 2026-12-30 | 245 | 28.8 |');

    const csv = buildFoodLogsCsv(SAMPLE);
    expect(csv).toContain('Cottage Cheese 5% (Tnuva)');
    expect(csv).toContain('2026-12-30,09:15');
  });
});
