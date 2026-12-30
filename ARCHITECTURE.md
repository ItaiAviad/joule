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
