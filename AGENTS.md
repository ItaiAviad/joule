# AGENTS.md — Joule Repo Map & LLM Guide

## Philosophy
- **User-all-powerful:** Zero forced workflows, zero nagging coaches. Every onboarding step, target, formula parameter, and dashboard tile is optional and user-editable.
- **Dark precision:** Deep navy-charcoal surfaces (tokens in `src/index.css`), hairline borders, restrained vibrant macro accents, `tabular-nums`, 60fps spring physics.
- **Offline-first & zero bloat:** Local IndexedDB via `StorageAdapter`, instant optimistic Zustand updates, clean JSON + LLM-friendly Markdown/CSV export.
- **Open-source hygiene:** Never commit secrets, personal data, or hardcoded credentials.

## Commands (quiet: one line per step, output only on failure)
- `npm run check` — typecheck + tests + build in parallel. Run once before finishing.
- `npm run phone` — check, build the APK, install over adb (keeps app data), launch.
- `npm run apk` — same without the phone. `npm run pr -- <n>` — check out a PR and test it (never merges).
- `android/` is git-ignored and local to the maintainer's machine; don't expect it in a fresh clone.

## Saving Tokens
- Use the map below to open only the files a task needs; `grep -n` first, then read line ranges in files over 400 lines (`App.tsx`, `BottomSheet.tsx`, `RecipesView.tsx`, `FoodSearchSheet.tsx`, `HourlyTimeline.tsx`, `registry.tsx`, `SettingsView.tsx`).
- Never read `dist/`, `android/`, `public/ocr/`, `package-lock.json`. Read `ARCHITECTURE.md` only for barcode, foods DB, OCR or TDEE work.
- Test one area with `npx vitest run tests/core/<name>.test.ts`; don't rerun full checks after every edit.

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
- `worker/` — Optional, web app only: Cloudflare Worker CORS proxy for Israeli barcodes (`VITE_BARCODE_PROXY_URL`). The Android app calls the catalog directly; both parse with `src/core/ramiLevy.ts`.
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

## UI/UX Rules (reuse, don't reinvent)
| Need | Use |
|---|---|
| Any modal, form or picker | `ui/BottomSheet` (`footer` for the submit button; handles keyboard, back button, stacking) |
| Swipe actions on a row | `ui/SwipeRow`: default `reveal`; `commit` only for non-destructive actions |
| On/off setting, dropdown, date, hour | `ui/ToggleRow`, `ui/FloatingSelect`, `ui/DatePickerRow`, `ui/TimeSlotPicker` |
| Progress, calories, trend line | `ui/MacroBar` / `ui/ProgressTrack`, `ui/CalorieSummary`, `ui/Sparkline` |
| Camera | `food/CameraViewport` + `hooks/useCamera` |

- **Surfaces:** `surface-card`, `surface-elevated`, `glass-tile[-coral/sky/emerald/amber/violet]`. **Controls:** `glass-btn`, `glass-btn-rose` (destructive), `glass-input`, `glass-accent-violet` (primary), `glass-pill-violet` (selected). All in `src/index.css`.
- **Color:** calories blue, protein coral, carbs green, fat yellow, fiber orchid. Macro and accent colors come from `APP_CONFIG.theme.accents`; violet `#7C6CF6` is the only interactive accent. Over-target values keep their own color (`ProgressTrack` shows the excess); never turn them red.
- **Type:** Inter (Latin) + Heebo (Hebrew), bundled in `src/fonts.css`; never load fonts from a CDN. Repeated numeric rows use fixed-width cells so columns align.
- **Shape:** `rounded-xl` controls, `rounded-2xl` cards and submit buttons. Numbers use `tabular`; logged amounts go through `displayAmount` (whole numbers, one decimal below 1).
- **Submit buttons:** icon-only `Check` with an `aria-label`, full width, `h-12 rounded-2xl glass-accent-violet active:scale-[0.98]`, in the sheet `footer`. Copy the one in `settings/TargetsSheet.tsx`.
- **Motion:** animate only `transform`/`opacity`. Reuse springs in `APP_CONFIG.motion` and keyframes in `src/index.css` (`animate-popover-in`, `animate-pane-in-left/right`); no per-frame JS. Gesture releases continue at finger speed (`flingExit` in `src/core/motion.ts`).
- **UI text:** ASD-STE100 style: simple words, active voice, present tense, one idea per sentence. `ToggleRow` hints are one short phrase (max 8 words); omit a hint that only repeats the label.
- **Toasts:** 1-3 words, no food names or codes ("Logged", "Offline"). Use one only when the screen does not already show the result, or to offer Undo.
- **Preferences:** rarely changed options go in the page's preferences sheet only, never also as a button on the page.
- **Haptics:** `haptics.tap()` on every press, `success()` on save/log, `delete()` on removal.

## Coding Conventions
- Keep files small and focused (<250 lines when practical).
- Use `dir="auto"` on user-entered or bilingual food names for clean Hebrew/RTL support inside the English UI.
- Keep pure domain math in `src/core/` with zero React/DOM imports.
- Never bypass `StorageAdapter` from UI components; mutate through `useAppStore`.
- Run `npm run check` before finishing changes.
