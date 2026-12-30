# Joule

Lightweight, offline-first, open-source calorie, macro, and adaptive TDEE tracker built as a mobile-first Android PWA.

## Features
- **OLED Precision UI:** True black surfaces, hairline borders, tabular numerals, spring bottom sheets, and swipe gestures.
- **Modular Dashboard:** Drag/reorder, hide, or resize widgets (Calories & Macros, Scale vs. Trend Weight, TDEE Expenditure, Micronutrients, Quick Actions).
- **Fast Logging:** Barcode scanner (`729...` Israeli groceries + global), recent/frequent quick-repeat, fast gram & serving preset chips, quick-add raw macros, and an hourly food timeline.
- **Bilingual Food Search:** English-first UI with full RTL-safe Hebrew & English search across Israel MOH BINAT (`data.gov.il`), Open Food Facts Israel, and local custom foods.
- **Recipes:** Multi-ingredient recipes with automatic per-serving and per-100g macro calculation.
- **Transparent Weight & TDEE Engine:** Exponentially smoothed trend weight, full Formula TDEE breakdown (BMR via Mifflin-St Jeor or Katch-McArdle with BF%, NEAT, EAT, TEF), and rolling Adaptive Observed TDEE. Manual targets with optional 1-tap presets — zero nagging coaches.
- **Portable Data:** 1-tap full JSON export/import plus human- and LLM-readable Markdown & CSV exports.

## Development
```bash
npm install
npm run dev
```

## Verification
```bash
npm run typecheck
npm test
npm run build
```

## License
MIT
