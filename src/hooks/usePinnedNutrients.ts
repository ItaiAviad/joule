import { DEFAULT_LOG_PINS, type TrackableNutrientKey } from '@/core/nutrientsCatalog';
import { useStorePick } from '@/store/useAppStore';

/** The nutrients on the line under the macros, in the order the user pinned them. */
export function usePinnedNutrients() {
  const { profile, updateProfile } = useStorePick('profile', 'updateProfile');
  const pinned = profile.pinnedLogNutrients ?? DEFAULT_LOG_PINS;
  const togglePin = (key: TrackableNutrientKey) =>
    void updateProfile({
      pinnedLogNutrients: pinned.includes(key) ? pinned.filter((k) => k !== key) : [...pinned, key],
    });
  return { pinned, togglePin };
}
