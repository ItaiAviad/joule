export const APP_CONFIG = {
  name: 'Joule',
  tagline: 'Precision nutrition & TDEE',
  version: '0.1.0',
  exportSchemaVersion: 1,

  theme: {
    bg: '#000000',
    surface: '#0B0D10',
    surfaceElevated: '#12151A',
    border: 'rgba(255, 255, 255, 0.08)',
    borderStrong: 'rgba(255, 255, 255, 0.16)',
    accents: {
      calories: '#F4F4F5', // crisp white-zinc
      protein: '#38BDF8',  // sky-400
      carbs: '#FBBF24',    // amber-400
      fat: '#FB7185',      // rose-400
      fiber: '#34D399',    // emerald-400
      expenditure: '#A78BFA', // violet-400
      weightTrend: '#2DD4BF', // teal-400
      weightScale: '#71717A', // zinc-500
    },
  },

  defaults: {
    targets: {
      calories: 2200,
      protein: 165,
      carbs: 220,
      fat: 70,
      fiber: 30,
    },
    gramPresets: [25, 50, 100, 150, 200, 250],
    servingPresets: [0.5, 1, 1.5, 2, 3],
    ewmaAlpha: 0.1,
    kcalPerKgBodyweight: 7700,
    adaptiveWindowDays: 14,
    tefPercent: 0.1,
  },

  api: {
    binatUrl:
      import.meta.env.VITE_BINAT_API_URL ||
      'https://data.gov.il/api/3/action/datastore_search',
    // Israel MOH Nutrition Database (BINAT / מאגר התזונה הלאומי) resource id on data.gov.il
    binatResourceId: 'c3cb0630-0650-46c1-a068-82d575c094b2',
    offUrl: import.meta.env.VITE_OFF_API_URL || 'https://world.openfoodfacts.org',
    offIlUrl: import.meta.env.VITE_OFF_IL_API_URL || 'https://il.openfoodfacts.org',
  },

  features: {
    cloudSync: false,
    accounts: false,
    coachMode: false, // intentionally disabled by default per user-all-powerful philosophy
    barcodeScanner: true,
    markdownExport: true,
  },
} as const;
