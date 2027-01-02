# Architecture — Joule

Joule is designed around four clean boundaries so v1 stays fast, offline-first, and tiny, while future expansions (cloud sync, accounts, new food APIs, Capacitor APK) require zero rewrites.

## 1. Centralized Configuration (`src/config/app.ts`)
All branding (`Joule`), macro accent colors, default targets, portion presets, EWMA constants, and feature flags live in `src/config/app.ts`.

## 2. Storage Boundary (`src/storage/adapter.ts`)
UI and state never talk directly to IndexedDB. They operate through `StorageAdapter`:
- **v1:** `IndexedDBStorageAdapter` (Dexie) for instant local persistence.
- **Future:** Drop in a `SyncStorageAdapter` (e.g., Supabase, CouchDB, or Git-backed sync) implementing the same interface.

## 3. Pluggable Food Providers (`src/providers/types.ts`)
Every food source implements `FoodProvider`:
- `localProvider`: Custom foods, saved recipes, and locally cached/recent foods (instant, offline).
- `binatProvider`: Curated offline Israeli/staple seed + live Israel Ministry of Health BINAT (`data.gov.il`) datastore query.
- `openFoodFactsProvider`: Open Food Facts Israel (`il.openfoodfacts.org`, `729...` barcodes) with global fallback.
- `FoodProviderRegistry` fans out queries, deduplicates by barcode/ID, and caches results locally.

## 4. Transparent TDEE & Weight Engine (`src/core/tdee.ts`)
- **Weight Trend:** Exponential Weighted Moving Average (EWMA, default $\alpha = 0.1$) smoothing daily scale fluctuations into a clean trend line.
- **Formula TDEE:** Explicit breakdown of `BMR` (Mifflin-St Jeor, or Katch-McArdle when BF% is set) + `NEAT` + `EAT` + `TEF`.
- **EAT:** weight × (MET − 1) × hours. BMR already holds 1 MET for those hours. `WORKOUT_INTENSITIES` holds the choices.
- **Measured expenditure** (`core/energyBalance.ts`): a Kalman filter goes through every day since the first weigh-in (at most a year, again after a break of 60 days). It starts from the formula (±300 kcal) and keeps four numbers with their errors: tissue, water, expenditure, and what is eaten on days without a full log. Each day the energy balance moves the tissue, each weigh-in corrects all four. So water swings stay water, a missing log or weigh-in only adds doubt, a typing error is ignored until a second weigh-in agrees, and the expenditure follows a change of habits.
- **Full food day** (`foodDays` in `core/tdee.ts`): not below half of the usual day or of BMR, not a light day without the usual evening food, not above three times the usual. Today never counts.
- **Energy of 1 kg** (`kcalPerKgOf`): from body fat (known, or estimated by BMI, age and sex) and protein, after Forbes and Hall, instead of a fixed 7700 kcal.
- **Logging too little:** a log that always misses the same share gives an expenditure that is lower by the same calories. Together they still say what to log to keep the weight.
- **Far from the formula:** the filter also runs with a much wider start (±810 kcal). Both runs count by how well they predicted the weigh-ins, so an unusual person, or a log that misses a third of the food, is found weeks earlier.
- **Gate and share:** needs 5 full food days and 4 weigh-ins over 7 days. `observedWeight` is the part of the formula's doubt that is gone: about 10% after 1 week, 30% after 2, 65% after 4, 80% after 6. `errorKcal` is shown as ±. NEAT takes the rest of the total. It never changes the user's targets.
- **Proof:** `tests/core/simulatedPerson.ts` is a body with more effects than the model knows (glycogen, salt, gut, weekends, slower burning in a diet) and a log with human mistakes. `tests/core/energyBalance.test.ts` holds the allowed errors; change `MODEL` only with it.
- **Weekly rate:** shown in the Weight card only when its standard error is below 0.3 kg.

## 5. Barcode Lookup Chain (`src/providers/registry.ts`)
`lookupBarcodeUnified` returns a typed result (`found | incomplete | not_found | offline | invalid`):
1. **Foods on the phone** — custom foods > cached lookups / bundled seed > the log, compared by normalized GTIN (`core/barcode.ts`), so UPC-A and EAN-13 forms of one code always match. No request; the user's own food always wins.
2. **All suitable sources at once** (`providers/barcodeLookup.ts`), one request each:
   - **Open Food Facts**, every code. Tolerant of partial entries (any-language names, kJ only, per serving only, salt without sodium). The search index answers when the product request is slow or blocked.
   - **Israeli retail catalog**, every code. The Android app calls it over native HTTP. Browsers cannot (no CORS), so the web app needs the optional Cloudflare Worker in `worker/`. Both use the parser in `src/core/ramiLevy.ts`; `npm run dev` runs the worker's code itself, so the preview needs no deploy.
   - **USDA branded**, only for codes of the US and Canada: it knows no others, and `DEMO_KEY` gives about 10 requests an hour. Its codes have 11 to 14 digits and the search compares texts, so all forms go in one query.
3. **Repair of a wrong digit** (`core/barcodeRepair.ts`) when nobody knows the code.

**Time** (`core/lookupRace.ts`): a credible answer waits at most 300 ms for the other fast sources and never for USDA; a doubtful or incomplete one waits up to 2 s for something better.

**One product from several answers** (`core/combineProducts.ts`):
- Each source is scored by its own numbers (`core/foodCredibility.ts`): energy against the macros, sums, parts larger than the whole. Score × trust in the source (Israeli label data 1, USDA 0.9, Open Food Facts 0.8) + agreement with the others picks the base.
- Only sources that agree with the base fill its gaps, so dry and cooked pasta never mix.
- `core/profileRepair.ts` changes a value only when exactly one usual mistake explains it: kJ as kcal, a lost decimal point, macros of one serving beside the energy of 100 g, sodium in the wrong unit. Otherwise the value stays and the result is `doubtful`, or an impossible detail is left out.
- What is still missing is worked out only from the energy: one macro, zeros when no energy is left (oil), or the energy from three macros. Such a value is `doubtful` ("Check values") unless the energy confirms it. Nothing comes from similar products.

Every remote hit is written to the local foods database (`cacheFood`), so a product costs at most one network round-trip per device. Definitive misses are remembered for a few minutes and concurrent lookups of one code share a single request chain. A miss opens the New Food form bound to that barcode, where the label scanner can pre-fill it.

## 6. Foods Database Lifecycle (`src/core/foodDb.ts`)
- **Identity:** normalized barcode when present, else id. One barcode maps to exactly one food.
- **Layers:** custom foods (user-owned) > recipes > cached lookups vs bundled seed. Between a cached copy and a seed record the user-edited or fresher one wins, so corrected seed data in a new build is never shadowed by a stale cache and user edits are never overwritten.
- **Editing any food** (cached, barcode-bound, seed) saves a custom copy with the *same id*: existing logs, recipes and remembered portions keep pointing at it, and it shadows the original. Deleting the copy restores the original.
- **Provenance:** `FoodItem.origin` (`seed`, `off`, `usda`, `binat`, `il-proxy`, `label-scan`, `manual`, `import`) and `userEdited`.
- **Cache:** capped (`defaults.cachedFoodsCap`); barcode-bound, edited and logged foods are never evicted, and evictions are deleted from IndexedDB too.
- **Foods-only export/import:** Settings exports `collectedFoods.json` (custom + cached foods merged over the already-bundled ones, sorted for clean diffs). Commit it to `src/data/` to ship those foods in the next build; importing the same file merges foods without touching logs.

## 7. Offline Nutrition Label Scan (`src/ocr/readLabel.ts`, `src/core/label*.ts`)
Everything runs on the device. Results only fill the form, for review.
- **Android:** ML Kit (`PhoneReader.java`, Latin model inside the app, about 150 ms) gives words with their places. `labelRows` puts them back into rows of a turned or curved pack. A Latin label is parsed at once. ML Kit does not know Hebrew, so a Hebrew label takes more steps: `labelTable` finds the columns of amounts, a straightened close-up goes to ML Kit again and its names to Tesseract (`heb`), and `labelOrder` gives each amount its nutrient from the names, the usual order of Israeli labels and the 4/4/9 energy.
- **Live picture:** `hooks/useLabelReader` repeats this while the user aims, `labelVotes` joins the looks, and the scan ends when two looks agree on values that fit the energy.
- **Browser:** Tesseract (WASM, 7 MB in `public/ocr/`, loaded on first use, not in the PWA precache) reads Hebrew and English, `labelMerge` joins both.
- `labelParser` turns the text into values, basis and serving size; `labelChecks` repairs misread digits only where another value proves it (energy, daily value, ratio of the columns).
- ML Kit's usage statistics are removed in `AndroidManifest.xml`.

## 8. Barcode Reading (`src/hooks/useBarcodeReader.ts`)
The phone's own decoder reads clear codes at once. After half a second without a read, `barcodeFit` (with `barcodeShapes`, `barcodePlaces`, `barcodeLevels`) helps in a worker: it compares the picture with every possible EAN-13 / UPC-A code, blurred like the picture, and adds up several pictures, so that dark, blurred and shiny codes are read. It answers only when the best code fits far better than the second best. `barcodeDecode` (zxing) serves browsers without a decoder.
