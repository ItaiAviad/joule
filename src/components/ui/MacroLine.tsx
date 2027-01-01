import type { ReactNode } from 'react';
import { APP_CONFIG } from '@/config/app';
import { fitNumber } from '@/core/nutrition';

interface Macros {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

interface MacroLineProps {
  nutrients: Macros;
  /** How to print protein, carbs and fat; the plain number by default */
  format?: (value: number) => ReactNode;
}

const { accents } = APP_CONFIG.theme;
const MACROS = [
  { key: 'protein', letter: 'P', color: accents.protein },
  { key: 'carbs', letter: 'C', color: accents.carbs },
  { key: 'fat', letter: 'F', color: accents.fat },
] as const;

/** "210 kcal  P 12  C 20  F 8" under a food name in a list */
export function MacroLine({ nutrients, format = (v) => v }: MacroLineProps) {
  return (
    <div className="tabular mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[0.76rem]">
      <span className="font-semibold text-zinc-200">
        {nutrients.calories}
        <span className="ml-0.5 text-[0.7rem] font-normal text-zinc-500">kcal</span>
      </span>
      {MACROS.map(({ key, letter, color }) => (
        <span key={key} className="text-zinc-300">
          <span style={{ color: `${color}b3` }} className="mr-0.5 font-medium">
            {letter}
          </span>
          {format(nutrients[key])}
        </span>
      ))}
    </div>
  );
}

/** The same line in fixed-width cells: rows under each other line up, whatever their values. */
export function MacroColumns({ nutrients, format = (v) => v }: MacroLineProps) {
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
          {format(nutrients[key])}
        </span>
      ))}
    </span>
  );
}
