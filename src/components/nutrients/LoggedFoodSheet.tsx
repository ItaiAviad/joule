import { useRef } from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { MacroPreview } from '@/components/ui/MacroPreview';
import { FoodNutrients } from './FoodNutrients';
import type { FoodGroup } from './foodGroups';

/** What a food gave on a day, all its entries together. To read only: the Log changes entries. */
export function LoggedFoodSheet({ food, onClose }: { food: FoodGroup | null; onClose: () => void }) {
  // Keeps its content while it slides away
  const last = useRef<FoodGroup | null>(null);
  if (food) last.current = food;
  const shown = food ?? last.current;

  const count = shown?.entries.length ?? 0;
  return (
    <BottomSheet
      open={Boolean(food)}
      onClose={onClose}
      size="tall"
      title={shown?.name}
      subtitle={[...(shown?.subtitles ?? []), count > 1 && `${count}×`, shown?.portion].filter(Boolean).join(' · ')}
    >
      {shown && (
        <div className="space-y-3.5">
          <MacroPreview nutrients={shown.nutrients} />
          <FoodNutrients nutrients={shown.nutrients} />
        </div>
      )}
    </BottomSheet>
  );
}
