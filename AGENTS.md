# Joule: guide for agents

Offline calorie, macro and weight tracker. React 19, TypeScript, Vite, Tailwind 4, Zustand, Dexie; Android through Capacitor 7. Public repository: never commit secrets or personal data.

**The user is in charge:** no forced steps, no nagging, every target and formula can be changed. Dark, exact, 60 pictures a second, works offline, no bloat.

## Read little
- Open only the files that the map names. `grep -n` first, then a range of lines; whole files only under 200 lines.
- Never read `dist/`, `node_modules/`, `package-lock.json`, `public/ocr/`, `src/data/`, `store/graphics/`, Android build output.
- Interface work: `docs/UI.md` (shared parts and rules). Barcodes, food sources, label reading, expenditure: the section in `ARCHITECTURE.md`. Google Play: `store/README.md`.
- Test one area: `npx vitest run tests/core/<name>.test.ts`. `npm run check` once, at the end.

## Commands (one line per step, output only on failure)
- `npm run check`: types, tests, build. `npm run dev`: web version.
- `npm run phone`: check, build, install over adb (keeps the data), start. `npm run apk`: without the phone. `npm run aab`: bundle for Google Play. `npm run pr -- <n>`: test a pull request.
- `npm run phone:debug`, then `node scripts/ui/phone.mjs idle | start | film`: measure on the phone. End with `npm run phone`.
- `scripts/ui/chrome.mjs`: drives the app in headless Chrome with sample data (`open`, `tap`, `shot`). `scripts/ui/store.mjs`: store pictures. `scripts/unused.mjs`: unused exports.

## Map
- `src/App.tsx` pages, sheets, shortcuts. `src/boot.ts` the shortcut that started the app. `src/native.ts` bridge to `MainActivity.java`.
- `src/config/app.ts` names, colors, motion, defaults. `src/index.css` design tokens and classes. `src/types/` domain types.
- `src/core/` pure math without React or DOM, tested in `tests/core/`: `nutrition`, `nutrientsCatalog`, `nutrientForm` (typed nutrients), `targets`, `portions`, `tdee` with `energyBalance` (expenditure from food and weight), `dates`, `units`, `foodDb`, `foodPrediction`, `fuzzySearch`; `barcode*` and `scanGate` (codes), `combineProducts`, `foodCredibility`, `profileRepair` (one product from several sources), `label*` (nutrition labels).
- `src/providers/` food sources. `registry.ts` search and ranking, `barcodeLookup.ts` lookup of a code, `net.ts` time limits.
- `src/store/useAppStore.ts` state, tested in `tests/store/`. `logActions.ts`, `recordActions.ts` changes with Undo. `quietWork.ts` what runs when the app leaves the screen: `autoBackup.ts`, check of old foods (`core/foodRefresh`). `widget.ts` numbers for `DayWidget.java`. `src/storage/` database, export and import.
- `src/hooks/` gestures, camera, barcode and label readers. `src/ocr/` label reading on the device.
- `src/components/` by page: `log/`, `food/` (add food, scanners, portion), `recipes/`, `body/`, `nutrients/`, `settings/` (More page), `layout/` (date header, dock), `ui/` (shared parts).
- `android/app/src/main/java/app/joule/tracker/` Android app. `worker/` optional proxy for the web version.

## Rules
- Components change data only through `useAppStore` and the store actions, never through the storage.
- Every delete, copy and move offers Undo. Numbers use `ui/NumberField`, modals `ui/BottomSheet`, both described in `docs/UI.md`.
- Every barcode comparison goes through `core/barcode.ts`, every list of nutrients through `core/nutrientsCatalog.ts`.
- Texts: simple words, active voice, one idea per sentence. Toasts 1-3 words.
- Files under 250 lines when practical; few comments, each says why.
- `src/data/collectedFoods.json` comes from the app's export; do not edit it by hand.
