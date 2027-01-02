import { version } from '../../package.json';
export const APP_CONFIG = {
  name: 'Joule',
  version,
  privacyUrl: 'https://github.com/ItaiAviad/joule/blob/main/PRIVACY.md',
  exportSchemaVersion: 1,

  theme: {
    accents: {
      calories: '#5EA2FF',    // Clear blue; macros follow the MacroFactor-style red / green / yellow scheme
      protein: '#FF7D6E',     // Warm coral red
      carbs: '#3DDC97',       // Fresh green
      fat: '#FFC53D',         // Golden yellow
      fiber: '#B27CFF',       // Vibrant orchid-violet
      expenditure: '#FB7299', // Rose: energy out, distinct from calories eaten
      weightTrend: '#9F8AE8', // The accent: the trend line is the app's own number
    },
  },

  defaults: {
    targets: {
      calories: 2170,
      protein: 165,
      carbs: 220,
      fat: 70,
      fiber: 30,
    },
    ewmaAlpha: 0.1,
    tefPercent: 0.1,
    /** Max cached remote foods kept locally (barcode-bound and logged foods never count against it) */
    cachedFoodsCap: 400,
    /** Foods listed under Frequent in Add Food, and the choices offered in its preferences */
    frequentLimit: 100,
    frequentLimitOptions: [50, 100, 200],
  },

  api: {
    binatUrl:
      import.meta.env.VITE_BINAT_API_URL ||
      'https://data.gov.il/api/3/action/datastore_search',
    binatResourceId: 'c3cb0630-0650-46c1-a068-82d575c094b2',
    offUrl: import.meta.env.VITE_OFF_API_URL || 'https://world.openfoodfacts.org',
    offIlUrl: import.meta.env.VITE_OFF_IL_API_URL || 'https://il.openfoodfacts.org',
    /**
     * Optional barcode fallback proxy (see `worker/`): resolves Israeli retail
     * barcodes Open Food Facts does not know. Empty = fallback disabled.
     */
    barcodeProxyUrl: (import.meta.env.VITE_BARCODE_PROXY_URL || '').replace(/\/+$/, ''),
    /** Per-request network budget so a slow provider never stalls a scan or search */
    lookupTimeoutMs: 6000,
    searchTimeoutMs: 5000,
  },
} as const;
