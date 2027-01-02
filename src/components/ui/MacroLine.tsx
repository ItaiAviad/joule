import { APP_CONFIG } from '@/config/app';
import { cellNumber, fitNumber } from '@/core/nutrition';

export interface Macros {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

const { accents } = APP_CONFIG.theme;
const MACROS = [
  { key: 'protein', letter: 'P', color: accents.protein },
  { key: 'carbs', letter: 'C', color: accents.carbs },
  { key: 'fat', letter: 'F', color: accents.fat },
] as const;

/** "P 12  C 20  F 8", as wide as the numbers */
export function MacroLetters({ nutrients }: { nutrients: Macros }) {
  return (
    <span className="tabular flex items-center gap-2 text-[0.74rem] text-zinc-300">
      {MACROS.map(({ key, letter, color }) => (
        <span key={key}>
          <span style={{ color: `${color}b3` }} className="mr-0.5 font-medium">
            {letter}
          </span>
          {cellNumber(nutrients[key])}
        </span>
      ))}
    </span>
  );
}

/** kcal P C F in fixed-width cells: rows under each other line up, whatever their values. Whole numbers only. */
export function MacroColumns({ nutrients }: { nutrients: Macros }) {
  return (
    <span className="tabular flex items-center gap-1.5 text-left text-[0.74rem] text-zinc-300">
      <span className="w-[4rem] text-right font-semibold whitespace-nowrap text-zinc-200">
        {nutrients.calories < 10_000 ? nutrients.calories : fitNumber(nutrients.calories)}
        <span className="ml-0.5 text-[0.66rem] font-normal text-zinc-500">kcal</span>
      </span>
      {MACROS.map(({ key, letter, color }) => (
        <span key={key} className="w-[2.35rem] pl-1 whitespace-nowrap">
          <span style={{ color: `${color}b3` }} className="inline-block w-[0.7rem] font-medium">
            {letter}
          </span>
          {cellNumber(nutrients[key])}
        </span>
      ))}
    </span>
  );
}
