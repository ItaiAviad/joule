export const APP_CONFIG = {
  name: 'Joule',
  tagline: 'Precision nutrition & TDEE',
  version: '0.2.0',
  exportSchemaVersion: 1,

  theme: {
    bg: '#121318',
    surface: '#1C1E26',
    surfaceElevated: '#252834',
    border: 'rgba(255, 255, 255, 0.09)',
    borderStrong: 'rgba(255, 255, 255, 0.18)',
    accents: {
      primary: '#7C6CF6',     // MacroFactor indigo-violet interactive accent
      interactive: '#7C6CF6',
      calories: '#FF8A3D',    // MacroFactor vibrant energy orange
      protein: '#F45D7B',     // Vibrant coral-rose
      carbs: '#2DD4BF',       // Vibrant teal-mint
      fat: '#FBBF24',         // Rich golden amber
      fiber: '#818CF8',       // Crisp periwinkle
      expenditure: '#FF8A3D', // Signature warm orange expenditure
      weightTrend: '#9D7BFF', // Signature rich violet weight trend
      weightScale: '#7E8299', // Soft slate scale dots
    },
  },

  motion: {
    sheetSpring: { type: 'spring' as const, stiffness: 620, damping: 42, mass: 0.55 },
    rowSpring: { type: 'spring' as const, stiffness: 650, damping: 44, mass: 0.5 },
    tabTransition: { duration: 0.08, ease: 'easeOut' as const },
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
    binatResourceId: 'c3cb0630-0650-46c1-a068-82d575c094b2',
    offUrl: import.meta.env.VITE_OFF_API_URL || 'https://world.openfoodfacts.org',
    offIlUrl: import.meta.env.VITE_OFF_IL_API_URL || 'https://il.openfoodfacts.org',
  },

  features: {
    cloudSync: false,
    accounts: false,
    coachMode: false,
    barcodeScanner: true,
    markdownExport: true,
  },
} as const;
