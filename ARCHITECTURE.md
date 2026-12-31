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

## 4. Modular Dashboard Widget Registry (`src/components/dashboard/registry.tsx`)
Dashboard tiles are registered in a declarative map (`WidgetDefinition`) with `id`, `title`, `defaultSpan` (`1 | 2`), and `component`. The user's layout (`WidgetLayoutItem[]`) is stored as plain JSON so reordering, hiding, or resizing tiles is trivial and extensible.

## 5. Transparent TDEE & Weight Engine (`src/core/tdee.ts`)
- **Weight Trend:** Exponential Weighted Moving Average (EWMA, default $\alpha = 0.1$) smoothing daily scale fluctuations into a clean trend line.
- **Formula TDEE:** Explicit breakdown of `BMR` (Mifflin-St Jeor, or Katch-McArdle when BF% is set) + `NEAT` + `EAT` + `TEF`.
- **Adaptive Observed TDEE:** Rolling window (7–28 days) combining average logged intake with trend weight velocity ($\approx 7700\text{ kcal/kg}$). Shown as transparent data — never overrides manual user targets automatically.

## 6. Barcode Lookup Chain (`src/providers/registry.ts`)
`lookupBarcodeUnified` returns a typed result (`found | incomplete | not_found | offline | invalid`) and resolves in order:
1. **Local foods database** — custom foods > cached lookups / bundled seed, compared by normalized GTIN (`core/barcode.ts`), so UPC-A and EAN-13 forms of one code always match. Zero network.
2. **Open Food Facts** — tolerant mapping of partial community entries (any-language names, kJ-only energy, per-serving-only values, salt without sodium). Entries with a name but no nutrition are `incomplete`, never a 0 kcal hit.
3. **Israeli retail catalog** — the Android app calls it directly over native HTTP. Browsers cannot (no CORS), so the web app needs the optional Cloudflare Worker in `worker/`. Both use the parser in `src/core/ramiLevy.ts`.
4. **USDA branded** — for non-Israeli codes.

Every remote hit is written to the local foods database (`cacheFood`), so a product costs at most one network round-trip per device. Definitive misses are remembered for a few minutes and concurrent lookups of one code share a single request chain. A miss opens the New Food form bound to that barcode, where the label scanner can pre-fill it.

## 7. Foods Database Lifecycle (`src/core/foodDb.ts`)
- **Identity:** normalized barcode when present, else id. One barcode maps to exactly one food.
- **Layers:** custom foods (user-owned) > recipes > cached lookups vs bundled seed. Between a cached copy and a seed record the user-edited or fresher one wins, so corrected seed data in a new build is never shadowed by a stale cache and user edits are never overwritten.
- **Editing any food** (cached, barcode-bound, seed) saves a custom copy with the *same id*: existing logs, recipes and remembered portions keep pointing at it, and it shadows the original. Deleting the copy restores the original.
- **Provenance:** `FoodItem.origin` (`seed`, `off`, `usda`, `binat`, `il-proxy`, `label-scan`, `manual`, `import`) and `userEdited`.
- **Cache:** capped (`defaults.cachedFoodsCap`); barcode-bound, edited and logged foods are never evicted, and evictions are deleted from IndexedDB too.
- **Foods-only export/import:** Settings exports `collectedFoods.json` (custom + cached foods merged over the already-bundled ones, sorted for clean diffs). Commit it to `src/data/` to ship those foods in the next build; importing the same file merges foods without touching logs.

## 8. Offline Nutrition Label Scan (`src/ocr/`, `src/core/labelParser.ts`)
The New Food form can read a photographed nutrition table entirely on-device: Tesseract (WASM) runs a Hebrew + English pass for row labels and an English pass for digits, the two are merged line by line, and a pure parser extracts the values, basis (per 100 g / per serving) and serving size. Results only pre-fill the form — highlighted until reviewed — and a 4/4/9 energy check lowers confidence when numbers look inconsistent. The OCR runtime (~7 MB) lives in `public/ocr/`, is excluded from the PWA precache, and loads only on first use. Models ship uncompressed because Android packaging strips `.gz` from asset names.
