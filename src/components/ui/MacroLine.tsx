import type { ReactNode } from 'react';
import { APP_CONFIG } from '@/config/app';

interface MacroLineProps {
  nutrients: { calories: number; protein: number; carbs: number; fat: number };
  /** How to print protein, carbs and fat; the plain number by default */
  format?: (value: number) => ReactNode;
  /** Small text after the values, such as "/ 100g" */
  children?: ReactNode;
}

const { accents } = APP_CONFIG.theme;
const MACROS = [
  { key: 'protein', letter: 'P', color: accents.protein },
  { key: 'carbs', letter: 'C', color: accents.carbs },
  { key: 'fat', letter: 'F', color: accents.fat },
] as const;

/** "210 kcal  P 12  C 20  F 8" under a food name in a list */
export function MacroLine({ nutrients, format = (v) => v, children }: MacroLineProps) {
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
      {children}
    </div>
  );
}
