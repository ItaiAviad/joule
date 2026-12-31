# AGENTS.md — Joule Repo Map & LLM Guide

## Philosophy
- **User-all-powerful:** Zero forced workflows, zero nagging coaches. Every onboarding step, target, formula parameter, and dashboard tile is optional and user-editable.
- **OLED Precision:** True black (`#000000`) & deep charcoal surfaces, hairline borders, restrained vibrant macro accents, `tabular-nums`, 60fps spring physics.
- **Offline-first & zero bloat:** Local IndexedDB via `StorageAdapter`, instant optimistic Zustand updates, clean JSON + LLM-friendly Markdown/CSV export.
- **Open-source hygiene:** Never commit secrets, personal data, or hardcoded credentials.

## Repo Map
- `src/config/app.ts` — Single source of truth for app name, theme tokens, macro colors, portion presets, feature flags, and defaults.
- `src/types/` — Strict TypeScript domain types (`nutrition.ts`, `biometric.ts`, `dashboard.ts`, `export.ts`).
- `src/core/` — Pure, framework-free math & utilities (`nutrition.ts`, `tdee.ts`, `dates.ts`, `haptics.ts`). All unit-tested in `tests/core/`.
  - `barcode.ts` — GTIN normalization, check digits, UPC-A/EAN-13/UPC-E variants. Every barcode comparison goes through it.
  - `foodDb.ts` — Food record lifecycle: dedupe by id/barcode, merging bundled seed with user edits, cache eviction, foods-only export format.
  - `labelParser.ts` — Hebrew/English nutrition-label text parser (OCR output -> per-100g / per-serving values).
  - `portions.ts` — Last-portion resolution and log-entry building shared by the portion picker and quick-log.
- `src/storage/` — `StorageAdapter` interface (`adapter.ts`), Dexie IndexedDB implementation (`indexeddb.ts`), and JSON/Markdown/CSV export/import (`exportImport.ts`).
- `src/providers/` — Pluggable `FoodProvider` system (`registry.ts`, `localProvider.ts`, `binatProvider.ts`, `openFoodFacts.ts`, `usdaProvider.ts`, `ilProxyProvider.ts`). `registry.ts` owns the barcode lookup chain and search ranking; `net.ts` gives every request a time budget.
- `src/data/seedFoods.ts` — Offline bilingual (EN + HE) Israeli & staple starter food index.
- `src/data/collectedFoods.json` — Foods collected on-device and committed back (Settings -> Export Foods Database). Replace the file with the export; never hand-edit.
- `src/ocr/labelOcr.ts` — On-device label OCR (Tesseract WASM, Hebrew + English), lazy-loaded. Runtime files are synced to `public/ocr/` by `scripts/sync-ocr-assets.mjs` (git-ignored).
- `worker/` — Optional Cloudflare Worker: CORS proxy resolving Israeli barcodes Open Food Facts lacks (enabled via `VITE_BARCODE_PROXY_URL`).
- `src/store/useAppStore.ts` — Reactive Zustand store wired to `StorageAdapter`.
- `src/components/` — Modular UI:
  - `ui/` — Reusable OLED primitives (`BottomSheet`, `SwipeRow`, `MacroBar`, `Sparkline`).
  - `dashboard/` — Modular customizable widget grid (`WidgetGrid`, `WidgetRegistry`).
  - `log/` — Hourly food timeline, quick-add macros, copy meal/day.
  - `food/` — Search sheet (Suggested / My Foods tabs, ranked search, swipe to quick-log or edit), barcode + nutrition-label scanners sharing `CameraViewport` / `useCamera`, fast portion picker, food creator/editor.
  - `recipes/` — Multi-ingredient recipe builder (auto per-serving & per-100g).
  - `body/` — Scale vs. Trend Weight chart, Formula TDEE Breakdown (BMR/NEAT/EAT/TEF + optional BF%), Adaptive Observed TDEE.
  - `onboarding/` — Optional, fully skippable first-run setup.
  - `settings/` — Profile, manual targets + optional 1-tap presets, layout editor, data export/import.

## Coding Conventions
- Keep files small and focused (<250 lines when practical).
- Use `dir="auto"` on user-entered or bilingual food names for clean Hebrew/RTL support inside the English UI.
- Keep pure domain math in `src/core/` with zero React/DOM imports.
- Never bypass `StorageAdapter` from UI components; mutate through `useAppStore`.
- Run `npm run typecheck && npm test && npm run build` before finishing changes.
