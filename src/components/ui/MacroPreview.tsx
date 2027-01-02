import type { ReactNode } from 'react';
import { APP_CONFIG } from '@/config/app';
import { fitNumber } from '@/core/nutrition';
import type { NutrientProfile } from '@/types/nutrition';
import { nutrientTint } from './MacroTiles';
import { NumberInput } from './NumberInput';

const ITEMS = [
  { key: 'calories', label: 'kcal', unit: '', max: 9999 },
  { key: 'protein', label: 'Protein', unit: 'g', max: 999.9 },
  { key: 'carbs', label: 'Carbs', unit: 'g', max: 999.9 },
  { key: 'fat', label: 'Fat', unit: 'g', max: 999.9 },
] as const;
type Item = (typeof ITEMS)[number];
export type MacroKey = Item['key'];

const TILE = 'min-w-0 rounded-2xl px-1 pt-3 pb-2.5 text-center whitespace-nowrap';
const numberClass = (text: string) =>
  `tabular leading-5 font-semibold text-white ${
    text.length > 7 ? 'text-[0.72rem]' : text.length > 5 ? 'text-[0.9rem]' : 'text-[1.12rem]'
  }`;

/** What stands in every tile: the number, its unit, and the colored name below */
function TileText({ item, children }: { item: Item; children: ReactNode }) {
  return (
    <>
      {children}
      {item.unit && <span className="ml-px text-[0.72rem] font-normal text-zinc-400">{item.unit}</span>}
      <span
        className="mt-2 block text-[0.72rem] leading-none font-semibold"
        style={{ color: APP_CONFIG.theme.accents[item.key] }}
      >
        {item.label}
      </span>
    </>
  );
}

/** Calories and macros of one portion in a single line. Every other nutrient is in the Nutrients list. */
export function MacroPreview({ nutrients }: { nutrients: NutrientProfile }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {ITEMS.map((item) => {
        const amount = Math.round(nutrients[item.key]);
        const text = amount < 1000 ? String(amount) : fitNumber(amount);
        return (
          <div key={item.key} className={`${nutrientTint(item.key)} ${TILE}`}>
            <TileText item={item}>
              <span className={numberClass(text)}>{text}</span>
            </TileText>
          </div>
        );
      })}
    </div>
  );
}

interface MacroFieldsProps {
  values: Record<MacroKey, string>;
  onChange: (key: MacroKey, value: string) => void;
  /** Shown while the calories are empty: what the macros give */
  kcalHint?: number;
  /** Values that need a check */
  marked?: ReadonlySet<string>;
}

/** The same four tiles for typing: a tap anywhere on a tile starts */
export function MacroFields({ values, onChange, kcalHint = 0, marked }: MacroFieldsProps) {
  return (
    // Its own layer: a tab that moves just above would make Chrome draw these again, a hair higher or lower
    <div className="grid grid-cols-4 gap-2 will-change-transform">
      {ITEMS.map((item) => {
        const value = values[item.key];
        const hint = item.key === 'calories' && kcalHint > 0 ? String(Math.round(kcalHint)) : '–';
        return (
          <label
            key={item.key}
            className={`${nutrientTint(item.key)} ${TILE} block cursor-text -outline-offset-1 focus-within:outline-2 focus-within:outline-white/35 ${
              marked?.has(item.key) ? 'outline-2 outline-accent-soft/80' : ''
            }`}
          >
            <TileText item={item}>
              {/* The hidden copy gives the field the width of its number, so the unit follows it */}
              <span className={`${numberClass(value || hint)} relative inline-block min-w-[1ch]`}>
                <span aria-hidden className="invisible">{value || hint}</span>
                <NumberInput
                  aria-label={item.unit ? `${item.label} (${item.unit})` : 'Calories (kcal)'}
                  whole={item.key === 'calories'}
                  max={item.max}
                  value={value}
                  onChange={(v) => onChange(item.key, v)}
                  placeholder={hint}
                  className="absolute -inset-x-2 inset-y-0 bg-transparent text-center text-inherit outline-none placeholder:text-zinc-500"
                />
              </span>
            </TileText>
          </label>
        );
      })}
    </div>
  );
}
