/** The four parts of daily expenditure, in the order of the bar: one look for the page and the sheet */
export const TDEE_PARTS = [
  {
    key: 'bmr',
    label: 'BMR',
    title: 'Basal Metabolic Rate',
    about: 'Energy your body uses at rest',
    color: '#5B8DEF',
    tint: 'glass-tile-sky',
  },
  {
    key: 'neat',
    label: 'NEAT',
    title: 'Non-Exercise Activity',
    about: 'Steps and daily movement, without workouts',
    color: '#38BDF8',
    tint: 'glass-tile-sky',
  },
  {
    key: 'eat',
    label: 'EAT',
    title: 'Exercise Activity',
    about: 'Workouts, as an average for each day',
    color: '#34D399',
    tint: 'glass-tile-emerald',
  },
  {
    key: 'tef',
    label: 'TEF',
    title: 'Thermic Effect of Food',
    about: 'Energy to digest your food',
    color: '#FBBF24',
    tint: 'glass-tile-amber',
  },
] as const;

export type TdeePartKey = (typeof TDEE_PARTS)[number]['key'];
