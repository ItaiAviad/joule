import { computeAdaptiveTdee, computeFormulaTdee, computeWeightTrend } from '@/core/tdee';
import { sumLogEntries } from '@/core/nutrition';
import type { JouleExportPayload } from '@/types/export';

/** Validate an imported JSON payload safely */
export function parseImportPayload(raw: string): JouleExportPayload {
  const parsed = JSON.parse(raw) as Partial<JouleExportPayload>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid JSON structure');
  }
  if (!Array.isArray(parsed.foodLogs) && !Array.isArray(parsed.weightEntries)) {
    throw new Error('File does not appear to be a Joule backup');
  }
  return {
    app: parsed.app ?? 'Joule',
    schemaVersion: parsed.schemaVersion ?? 1,
    exportedAt: parsed.exportedAt ?? new Date().toISOString(),
    profile: parsed.profile!,
    targets: parsed.targets!,
    pastTargets: parsed.pastTargets ?? [],
    dashboardLayout: parsed.dashboardLayout ?? [],
    foodLogs: parsed.foodLogs ?? [],
    weightEntries: parsed.weightEntries ?? [],
    customFoods: parsed.customFoods ?? [],
    recipes: parsed.recipes ?? [],
    cachedFoods: parsed.cachedFoods ?? [],
    lastPortions: parsed.lastPortions ?? {},
  };
}

/**
 * Generate a clean, compact Markdown report optimized for humans AND LLMs.
 * Includes targets, TDEE breakdown, weight trend, recent daily totals, and frequent foods.
 */
export function buildLlmMarkdownExport(payload: JouleExportPayload): string {
  const trend = computeWeightTrend(payload.weightEntries);
  const latestWeight = trend.length ? trend[trend.length - 1] : undefined;
  const formula = computeFormulaTdee(payload.profile, latestWeight?.scaleKg);
  const adaptive = computeAdaptiveTdee(payload.weightEntries, payload.foodLogs);

  // Group logs by date
  const logsByDate = new Map<string, typeof payload.foodLogs>();
  for (const log of payload.foodLogs) {
    const arr = logsByDate.get(log.date) ?? [];
    arr.push(log);
    logsByDate.set(log.date, arr);
  }
  const datesDesc = Array.from(logsByDate.keys()).sort((a, b) => b.localeCompare(a));

  const lines: string[] = [
    `# ${payload.app} Nutrition & Biometrics Export`,
    `Exported: ${payload.exportedAt}`,
    '',
    '## Targets',
    `- Calories: ${payload.targets.calories} kcal`,
    `- Protein: ${payload.targets.protein} g | Carbs: ${payload.targets.carbs} g | Fat: ${payload.targets.fat} g${
      payload.targets.fiber != null && payload.targets.fiber > 0
        ? ` | Fiber: ${payload.targets.fiber} g`
        : ''
    }`,
    '',
    '## Expenditure (TDEE) & Weight',
    `- Latest Scale Weight: ${latestWeight ? `${latestWeight.scaleKg} kg (${latestWeight.date})` : 'N/A'}`,
    `- Trend Weight (EWMA): ${latestWeight ? `${latestWeight.trendKg} kg` : 'N/A'}`,
    formula
      ? `- Formula TDEE (${formula.formulaUsed}): ${formula.total} kcal (BMR ${formula.bmr} + NEAT ${formula.neat} + EAT ${formula.eat} + TEF ${formula.tef})`
      : '- Formula TDEE: N/A',
    adaptive.estimatedTdee
      ? `- Adaptive Observed TDEE (${adaptive.windowDays}d, ${adaptive.confidence}): ${adaptive.estimatedTdee} kcal (Avg intake ${adaptive.avgIntakeKcal} kcal, trend Δ ${adaptive.trendChangeKg} kg)`
      : `- Adaptive Observed TDEE: Pending (${adaptive.note})`,
    '',
    '## Daily Nutrition Log (Recent 30 Days)',
    '| Date | kcal | P (g) | C (g) | F (g) | Fiber (g) | Entries |',
    '|------|------|-------|-------|-------|-----------|---------|',
  ];

  for (const date of datesDesc.slice(0, 30)) {
    const entries = logsByDate.get(date) ?? [];
    const totals = sumLogEntries(entries);
    lines.push(
      `| ${date} | ${totals.calories} | ${totals.protein} | ${totals.carbs} | ${totals.fat} | ${totals.fiber} | ${entries.length} |`
    );
  }

  if (trend.length > 0) {
    lines.push('', '## Weight History (Recent 30 Weigh-ins)', '| Date | Scale (kg) | Trend (kg) |', '|------|------------|------------|');
    for (const pt of trend.slice(-30).reverse()) {
      lines.push(`| ${pt.date} | ${pt.scaleKg} | ${pt.trendKg} |`);
    }
  }

  if (payload.recipes.length > 0) {
    lines.push('', '## Saved Recipes');
    for (const r of payload.recipes) {
      lines.push(`- **${r.name}** (${r.servingsCount} servings, ${r.ingredients.length} ingredients)`);
    }
  }

  return lines.join('\n') + '\n';
}

/** Generate CSV of all food logs */
export function buildFoodLogsCsv(payload: JouleExportPayload): string {
  const header = 'date,time,food_name,brand,barcode,serving,quantity,grams,calories,protein_g,carbs_g,fat_g,fiber_g';
  const esc = (v: string | number | undefined) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  const rows = [...payload.foodLogs]
    .sort((a, b) => `${a.date} ${a.hour}:${a.minute}`.localeCompare(`${b.date} ${b.hour}:${b.minute}`))
    .map((e) =>
      [
        e.date,
        `${String(e.hour).padStart(2, '0')}:${String(e.minute).padStart(2, '0')}`,
        e.foodName,
        e.brand ?? '',
        e.barcode ?? '',
        e.servingLabel,
        e.quantity,
        e.grams,
        e.nutrients.calories,
        e.nutrients.protein,
        e.nutrients.carbs,
        e.nutrients.fat,
        e.nutrients.fiber,
      ]
        .map(esc)
        .join(',')
    );
  return [header, ...rows].join('\n') + '\n';
}

/** Trigger browser file download */
export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
