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
