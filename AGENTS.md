# AGENTS.md — Joule Repo Map & LLM Guide

## Philosophy
- **User-all-powerful:** Zero forced workflows, zero nagging coaches. Every onboarding step, target and formula parameter is optional and user-editable.
- **Dark precision:** Deep navy-charcoal surfaces (tokens in `src/index.css`), hairline borders, restrained vibrant macro accents, `tabular-nums`, 60fps spring physics.
- **Offline-first & zero bloat:** Local IndexedDB via `StorageAdapter`, instant optimistic Zustand updates, clean JSON + LLM-friendly Markdown/CSV export.
- **Open-source hygiene:** Never commit secrets, personal data, or hardcoded credentials.

## Commands (quiet: one line per step, output only on failure)
- `npm run check` — typecheck + tests + build in parallel. Run once before finishing.
- `npm run phone` — check, build the APK, install over adb (keeps app data), launch.
- `npm run phone:debug`, then `node scripts/ui/phone.mjs idle | start | film` — load, start times and pictures of the real phone (end with `npm run phone`).
- `npm run apk` — same without the phone. `npm run pr -- <n>` — check out a PR and test it (never merges).
- `node scripts/unused.mjs` — lists exports nothing uses.
- `scripts/ui/chrome.mjs` — drives the app in headless Chrome with sample data (`open`, `tap`, `shot`) for UI checks.
- `android/` holds the Android app (`app/src/main/java/app/joule/tracker`); its build output and copied web files are git-ignored.

## Saving Tokens
- Use the map below to open only the files a task needs; `grep -n` first, then read line ranges in files over 400 lines (`App.tsx`, `BottomSheet.tsx`, `RecipesView.tsx`, `FoodSearchSheet.tsx`, `HourlyTimeline.tsx`).
- Never read `dist/`, `android/`, `public/ocr/`, `package-lock.json`. Read `ARCHITECTURE.md` only for barcode, foods DB, OCR or TDEE work.
- Test one area with `npx vitest run tests/core/<name>.test.ts`; don't rerun full checks after every edit.

## Repo Map
- `src/config/app.ts` — Single source of truth for app name, theme tokens, macro colors, portion presets, feature flags, and defaults.
- `src/types/` — Strict TypeScript domain types (`nutrition.ts`, `biometric.ts`, `navigation.ts`, `export.ts`).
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
- `src/boot.ts` — Android shortcut that started the app; `src/native.ts` — typed bridge to `MainActivity`.
- `src/store/useAppStore.ts` — Reactive Zustand store wired to `StorageAdapter`.
- `src/components/` — Modular UI:
  - `ui/` — Reusable OLED primitives (`BottomSheet`, `SwipeRow`, `MacroBar`).
  - `nutrients/` — Nutrient popup with its foods and its target (`NutrientBreakdownSheet`, `TargetField`).
  - `layout/` — `DateHeader` and `BottomNav`. `resolveNavTabs` / `startTab` in `types/navigation.ts` decide the dock and the opening page (first tab). The old Home widget page is gone from the app; commit `7d95cf1` is the last one with it.
  - `log/` — Hourly food timeline, pinned nutrients (`NutrientStrip`), all nutrients (`NutrientsSheet`), Log preferences, quick-add macros, copy meal/day.
  - `food/` — Search sheet (Frequent / My Foods tabs, ranked search, swipe right to quick-log), barcode + nutrition-label scanners sharing `CameraViewport` / `useCamera`, fast portion picker, food creator/editor.
  - `recipes/` — Multi-ingredient recipe builder (auto per-serving & per-100g).
  - `body/` — Body preferences (`BodyPrefsSheet`, no first-run prompt), Scale vs. Trend Weight chart, Formula TDEE Breakdown (BMR/NEAT/EAT/TEF + optional BF%), Adaptive Observed TDEE.
  - `settings/` — More page, data export/import (`DataPage`).

## UI/UX Rules (reuse, don't reinvent)
| Need | Use |
|---|---|
| Any modal, form or picker | `ui/BottomSheet` (`footer` for the submit button; handles keyboard, back button, stacking) |
| Pick one of a few options, tabs | `ui/Segmented` (selected fill covers the whole segment, no inner padding) |
| Save a sheet | `ui/SubmitButton` in the sheet `footer` (icon-only check; `children` only when the text carries a number) |
| Icon-only button (preferences, add, arrows, reset) | `ui/IconButton` (`lg` beside a `Segmented`, `active` for on/off) |
| List that rows are added to or deleted from | `ui/AnimatedRows` + `AnimatedRow`, in an `AnimatedCard` when the card ends with the list (transforms only; never animate height) |
| "kcal P C F" line under a food name | `ui/MacroLine` |
| Heading above a group | `section-label` class |
| Any number field | `ui/NumberField` (name inside), `ui/NumberInput` (no style); never `type="number"` |
| Card that opens, key numbers, calculation | `ui/Collapsible`, `ui/StatTile`, `ui/Formula` |
| Tap and hold on one element | `hooks/useLongPress` (hold pins a nutrient); its motion is `hooks/holdMotion`, for every hold |
| Target of a nutrient | `nutrients/TargetField`, in the nutrient's popup only |
| Row on the More page | `settings/SettingsRow` |
| Nutrient name, unit, section, target | `core/nutrientsCatalog.ts` (`nutrientTarget` = the user's number, else the reference); never list nutrients again |
| Delete / copy / edit in a sheet | `ui/FooterIconButton` beside the submit button (destructive left, others right), never in the header |
| Amount + unit, portion text | `food/PortionField` with `portionUnits` / `portionText` in `core/portions.ts` (keeps the last unit) |
| Aligned kcal P C F columns | `MacroColumns` in `ui/MacroLine` |
| Food or recipe row in any list, recipe form | `food/FoodRow`, `recipes/RecipeEditorSheet` |
| Hold to select or drag a log row, bar in place of the nav | `hooks/useHoldDrag` + `log/SelectionBar`, `log/BottomDock` |
| Swipe actions on a row | `ui/SwipeRow`: default `reveal`; `commit` only for non-destructive actions |
| Any on/off (never "On"/"Off" text), dropdown, date, hour | `ui/ToggleRow`, `ui/FloatingSelect`, `ui/DatePickerRow`, `ui/TimeSlotPicker` |
| Progress, calories, trend line | `ui/MacroBar` / `ui/ProgressTrack`, `ui/CalorieSummary` |
| List over ~30 rows | `ui/IncrementalList` |
| Any camera screen, shutter and library buttons, barcode reading | `food/CameraSheet`, `food/CaptureBar` + `hooks/useCamera`, `hooks/useBarcodeReader` |
| Anything that floats over a sheet (menu, calendar) | `ui/Popover` (never `absolute` inside a sheet) |
| Focus a field when a sheet opens | `hooks/useFocusOnOpen` |
| Open a camera stream (main back camera, flashlight) | `hooks/openCamera` |
| List of nutrients (food popup, day) | `nutrients/NutrientSections`: one card, always open, only what is reported. `ui/ShowAllButton` only in the day's sheet, where targets are set |
| Order of foods by hour and day of the week | `RankingMoment` in `providers/registry.ts` (the hour and day that is logged, not now) |
| Two panes of a sheet, swiped like the pages | `hooks/usePaneSwipe` (rows keep the side they have an action on); the gesture is `hooks/sideDrag`, as for the pages |
| Close what was opened inside a sheet | `hooks/useOnSheetClosed` |
| kcal and macros of one portion | `ui/MacroPreview` |
| Targets of the selected day | `useDayTargets` (old days keep old targets, `core/targets.ts`) |

- **Surfaces:** `surface-card`, `surface-elevated`, `glass-tile[-coral/sky/emerald/amber/violet]`. **Controls:** `glass-btn`, `glass-btn-rose` (destructive), `glass-input`, `glass-accent-violet` (primary), `glass-pill-violet` (selected). All in `src/index.css`.
- **Day totals:** calories and macros use `ui/MacroTiles`, always with their glossy color tints, and a tap opens `NutrientBreakdownSheet`. Expanders use one `ChevronDown` that rotates. Lists delete by swipe, not with a bin on each row.
- **Color:** calories blue, protein coral, carbs green, fat yellow, fiber orchid. Macro and accent colors come from `APP_CONFIG.theme.accents`; the deep violet of `glass-accent-violet` / `bg-accent` is the only interactive accent. Over-target values keep their own color (full bar, "+8" label); never turn them red.
- **Type:** Inter (Latin) + Heebo (Hebrew), bundled in `src/fonts.css`; never load fonts from a CDN. Letter spacing follows font size through one rule in `src/index.css`, and `uppercase` labels get wider spacing from it: never add `tracking-tight`. Repeated numeric rows use fixed-width cells so columns align.
- **Shape:** `rounded-xl` controls, `rounded-2xl` cards and submit buttons. Numbers use `tabular`; logged amounts go through `displayAmount` (whole numbers, one decimal below 1).
- **Accent classes:** `accent`, `accent-soft`, `accent-pale`, `accent-light` (e.g. `text-accent-soft`) are set once in `@theme` in `src/index.css`; never write their hex in a class.
- **Sheet titles:** only for content (a food name), never to repeat the button that opened the sheet. Title and subtitle share one line when they fit; long names wrap, never cut.
- **Screen bottom:** the page lies behind the system bar. Use `var(--safe-bottom)`, never `env()`, and let the background reach the edge.
- **Motion:** animate only `transform`/`opacity`. Nothing may move while hidden: sheets stay mounted, and one hidden endless animation keeps the processor busy all day. Reuse springs in `APP_CONFIG.motion` and keyframes in `src/index.css` (`animate-popover-in`); no per-frame JS. Gesture releases continue at finger speed (`flingExit` in `src/core/motion.ts`).
- **UI text:** ASD-STE100 style: simple words, active voice, present tense, one idea per sentence. `ToggleRow` hints are one short phrase (max 8 words); omit a hint that only repeats the label.
- **No redundant controls:** no ✕, back arrows, "Open…" links or close-only Done buttons. Sheets close by swipe (from anywhere while the body is at its top), backdrop tap or system back; settings save on tap. Pages use the nav bar and system back.
- **Page actions:** go in the `DateHeader` `actions` group beside the month, not in a row on the page.
- **Toasts:** 1-3 words, no food names or codes ("Logged", "Offline"). Use one only when the screen does not already show the result, or to offer Undo. A tap on the message dismisses it; only the Undo button undoes. Every save, edit and delete of a record shows one with Undo ("Logged", "Updated", "Saved", "Deleted") through `store/logActions.ts` or `store/recordActions.ts`.
- **Preferences:** rarely changed options go in the page's preferences sheet only, never also as a button on the page. Add food opens its own by a hold on Frequent / My Foods.
- **Camera:** nothing with `backdrop-filter` over a live picture; `hooks/steadyExposure` sets the exposure of every camera screen itself (never longer than one picture), so it keeps 30 pictures a second from the first one; readers rest as long as they work.
- **Haptics:** only real moments vibrate: `success()` on save/log, `delete()` on removal, `scan()` on a read code, `pick()` on hold, `tick()` on a drag step. `tap()` is silent on purpose.
- **Undo:** every delete, copy and move offers Undo. Log entries go through `store/logActions.ts`; other records call `showUndo`.
- **Page scroll:** use `pageScroller()` / `pageViewport()` from `hooks/pageScroller`, never `window` (the desktop web app scrolls inside a phone frame). When layout shifts, change it at once and use `glideFrom` from `hooks/glide`.
- **Smooth commits:** close a sheet first, then write to the store in `afterSheetExit`. Read the store with `useStorePick`; heavy hidden pages use `useSettledStore`.

## Coding Conventions
- Keep files small and focused (<250 lines when practical).
- Use `dir="auto"` on user-entered or bilingual food names for clean Hebrew/RTL support inside the English UI.
- Keep pure domain math in `src/core/` with zero React/DOM imports.
- Never bypass `StorageAdapter` from UI components; mutate through `useAppStore`.
- Run `npm run check` before finishing changes.
