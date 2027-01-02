import type { ReactNode } from 'react';
import { NUTRIENT_SECTION_ORDER, type NutrientMeta } from '@/core/nutrientsCatalog';

interface NutrientSectionsProps {
  /** What to list; a section without any of them does not show */
  nutrients: readonly NutrientMeta[];
  renderRow: (nutrient: NutrientMeta) => ReactNode;
}

/** The one card that lists nutrients, in their sections and always open. */
export function NutrientSections({ nutrients, renderRow }: NutrientSectionsProps) {
  return (
    <div className="surface-card space-y-3 overflow-hidden rounded-2xl pt-3.5 pb-2">
      {NUTRIENT_SECTION_ORDER.map((section) => {
        const items = nutrients.filter((n) => n.section === section);
        if (items.length === 0) return null;
        return (
          <div key={section}>
            <div className="section-label px-4">{section}</div>
            <div className="divide-y divide-white/[0.05]">{items.map(renderRow)}</div>
          </div>
        );
      })}
    </div>
  );
}

/** The element of a row: a plain line, a button or the label of a field */
export const NUTRIENT_ROW = 'flex h-10 w-full items-center gap-2 px-4 text-left text-xs';

interface NutrientLineProps {
  nutrient: NutrientMeta;
  /** Behind the name, such as a pin */
  badge?: ReactNode;
  /** The value, or the input for it */
  children: ReactNode;
}

/** What is in a row: name, value, unit. One look in the food popup, the day and every form. */
export function NutrientLine({ nutrient, badge, children }: NutrientLineProps) {
  return (
    <>
      <span className="flex min-w-0 items-center gap-1.5 text-zinc-300">
        <span className="truncate">{nutrient.label}</span>
        {badge}
      </span>
      <span className="tabular flex h-full shrink-0 grow items-center justify-end font-semibold text-white">
        {children}
        <span className="ml-0.5 font-normal text-zinc-500">{nutrient.unit}</span>
      </span>
    </>
  );
}
