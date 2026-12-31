<p align="center">
  <img src="public/icon.svg" alt="Joule Icon" width="96" height="96" />
</p>

<h1 align="center">Joule</h1>

<p align="center">
  Lightweight, offline-first, open-source calorie, macro, and adaptive TDEE tracker built as a mobile-first Android PWA.
</p>

---

## Features
- **MacroFactor-Inspired Dark UI:** Deep charcoal surfaces, vibrant macro accents, tabular numerals, swipeable bottom sheets, and instant optimistic updates.
- **Modular Dashboard:** 2-column square-unit grid — tap to reorder, resize (`1×1` / `2×1`), or hide widgets (Nutrition, Weight Trend, Expenditure, Nutrients, Quick Actions).
- **Fast Logging:** Global barcode scanner (Israel `729...` + EU + US), recent/frequent quick-repeat, auto-converting units (`g`, `oz`, `lb`, `ml`, `tbsp`, `tsp`, `cup`, servings) with per-food saved presets, quick-add macros, and an hourly food timeline.
- **Bilingual Food Search:** English-first UI with RTL-safe Hebrew & English search across Israel MOH BINAT (`data.gov.il`), Open Food Facts, USDA FoodData Central, and local custom foods.
- **Full Nutrients & Recipes:** Dedicated collapsible Macros & Nutrients page plus reusable multi-ingredient recipes with automatic per-serving and per-100g calculation.
- **Transparent Weight & TDEE Engine:** Exponentially smoothed trend weight, steps/workout-based BMR/NEAT/EAT/TEF breakdown (Mifflin-St Jeor or Katch-McArdle with BF%), and confidence-blended Adaptive Observed TDEE.
- **User-All-Powerful:** Customizable bottom navigation tabs & order, configurable week start day (all 7 days), optional manual targets or 1-tap presets, and 1-tap JSON / Markdown / CSV export.

## Development
```bash
npm install
npm run dev
```

## Verification
```bash
npm run check   # typecheck, tests and build
npm run phone   # build the APK, install it over adb and launch it
```

## License
MIT
