import { memo } from 'react';
import { Zap } from 'lucide-react';
import { foodDetail } from '@/core/foodDb';
import { haptics } from '@/core/haptics';
import { scaleNutrients } from '@/core/nutrition';
import { portionShort, resolveQuickPortion } from '@/core/portions';
import { FoodLine } from './FoodLine';
import { SwipeRow } from '@/components/ui/SwipeRow';
import type { FoodItem, LastPortion } from '@/types/nutrition';

interface FoodRowProps {
  food: FoodItem;
  /** The portion it was last logged with */
  last?: LastPortion;
  /** Both must be stable, or every row of the list renders again */
  onSelect: (food: FoodItem) => void;
  /** Swipe right to log at once; omit where foods are only picked */
  onQuickLog?: (food: FoodItem, portion: LastPortion) => void;
  /** Swipe left, then tap, to delete */
  onDelete?: (food: FoodItem) => void;
  /** Short text after the name, such as the number of ingredients */
  note?: string;
}

/** The user's own foods have a colored name; the same colors mark the groups in My Foods */
const NAME_COLOR: Partial<Record<FoodItem['source'], string>> = {
  recipe: 'text-accent-pale',
  custom: 'text-emerald-200',
};

function FoodRowContent({ food, last, onSelect, onQuickLog, onDelete, note }: FoodRowProps) {
  // Foods logged before, and the user's own, show the portion a swipe would log
  const own = food.isRecipe || food.isCustom || food.source === 'recipe' || food.source === 'custom';
  const quick = resolveQuickPortion(food, last);
  const shown = last || own ? quick : null;
  const n = shown ? scaleNutrients(food.per100g, shown.grams) : food.per100g;

  const row = (
    <button
      type="button"
      onClick={() => {
        haptics.tap();
        onSelect(food);
      }}
      className="glass-tile block w-full rounded-2xl px-3 py-2.5 text-left active:brightness-110"
    >
      <FoodLine
        name={food.name}
        tone={NAME_COLOR[food.source]}
        detail={food.isRecipe ? note : foodDetail(food)}
        portion={shown ? portionShort(shown.label, shown.grams) : '100g'}
        faint={!shown}
        nutrients={n}
      />
    </button>
  );

  if (!onQuickLog) return row;
  return (
    <SwipeRow
      mode="commit"
      onDelete={onDelete && (() => onDelete(food))}
      start={{
        icon: <Zap className="h-4 w-4" />,
        label: 'Log',
        tone: 'emerald',
        onAction: () => onQuickLog(food, quick),
      }}
    >
      {row}
    </SwipeRow>
  );
}

/**
 * One food in the Add Food lists and on the Recipes page. After a log, only the row whose
 * portion changed renders again.
 */
export const FoodRow = memo(
  FoodRowContent,
  (a, b) =>
    a.food === b.food &&
    a.onSelect === b.onSelect &&
    a.onQuickLog === b.onQuickLog &&
    a.onDelete === b.onDelete &&
    a.note === b.note &&
    a.last?.label === b.last?.label &&
    a.last?.unitKey === b.last?.unitKey &&
    a.last?.grams === b.last?.grams
);
