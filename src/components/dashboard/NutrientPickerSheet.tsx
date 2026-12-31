import { RotateCcw } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { IconButton } from '@/components/ui/IconButton';
import { NutrientChips } from '@/components/ui/NutrientChips';
import { haptics } from '@/core/haptics';
import {
  NUTRIENT_SECTION_ORDER,
  TRACKABLE_NUTRIENTS,
  type NutritionBarKey,
} from '@/core/nutrientsCatalog';

const MACROS: { key: NutritionBarKey; shortLabel: string; unit: string }[] = [
  { key: 'protein', shortLabel: 'Protein', unit: 'g' },
  { key: 'carbs', shortLabel: 'Carbs', unit: 'g' },
  { key: 'fat', shortLabel: 'Fat', unit: 'g' },
];

interface NutrientPickerSheetProps<K extends NutritionBarKey> {
  open: boolean;
  onClose: () => void;
  selected: K[];
  defaults: K[];
  onChange: (next: K[]) => void;
  max?: number;
  /** Offer protein, carbs and fat too */
  macros?: boolean;
}

/** Chooses the nutrients that a Home widget shows */
export function NutrientPickerSheet<K extends NutritionBarKey>({
  open,
  onClose,
  selected,
  defaults,
  onChange,
  max,
  macros = false,
}: NutrientPickerSheetProps<K>) {
  const groups = [
    ...(macros ? [{ title: 'Macros', items: MACROS }] : []),
    ...NUTRIENT_SECTION_ORDER.map((title) => ({
      title,
      items: TRACKABLE_NUTRIENTS.filter((n) => n.section === title),
    })),
  ];

  return (
    <BottomSheet open={open} onClose={onClose}>
      <div className="space-y-4 pb-2">
        <div className="flex items-center justify-between">
          <span className="tabular text-xs font-medium text-zinc-400">
            {max ? `${selected.length} / ${max}` : `${selected.length} selected`}
          </span>
          <IconButton
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            label="Reset to defaults"
            onClick={() => {
              haptics.tap();
              onChange([...defaults]);
            }}
          />
        </div>

        {groups.map(({ title, items }) => (
          <div key={title} className="space-y-2">
            <div className="section-label">{title}</div>
            <NutrientChips
              options={items as { key: K; shortLabel: string; unit: string }[]}
              selected={selected}
              max={max}
              onChange={onChange}
            />
          </div>
        ))}
      </div>
    </BottomSheet>
  );
}
