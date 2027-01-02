import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Segmented } from '@/components/ui/Segmented';
import {
  BookOpen,
  Loader2,
  Plus,
  PlusCircle,
  ScanBarcode,
  Search,
  Utensils,
  Zap,
} from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { IncrementalList } from '@/components/ui/IncrementalList';
import { glideFrom } from '@/hooks/glide';
import { useFocusOnOpen } from '@/hooks/useFocusOnOpen';
import { useSettledStore } from '@/hooks/useSettledStore';
import {
  getOwnFoods,
  getFrequentFoods,
  getUsualFoods,
  rankSearchResults,
  searchRemoteFoods,
} from '@/providers/registry';
import { foodOrderOf } from '@/core/foodPrediction';
import { currentTimeSlot } from '@/core/dates';
import { APP_CONFIG } from '@/config/app';
import { closeKeyboard } from '@/native';
import { haptics } from '@/core/haptics';
import { lastPortionsByFood } from '@/core/portions';
import { useStorePick } from '@/store/useAppStore';
import { FoodRow } from './FoodRow';
import { FOOD_ORDERS, FoodTabs } from './FoodTabs';
import type { FoodItem, LastPortion } from '@/types/nutrition';

interface FoodSearchSheetProps {
  open: boolean;
  defaultHour?: number;
  resetKey?: number;
  onClose: () => void;
  onSelectFood: (food: FoodItem) => void;
  onOpenBarcode: () => void;
  onOpenQuickAdd?: () => void;
  onOpenCustomFood: () => void;
  /**
   * Swipe a row right to log it immediately with its last/default portion.
   * Omit to disable quick-logging (e.g. when picking recipe ingredients).
   */
  onQuickLog?: (food: FoodItem, portion: LastPortion) => void;
}


/**
 * High enough for a thumb: here a swipe to the right goes back to Frequent. Its pressed color also
 * keeps the browser from giving a touch near the edge to the row below.
 */
const GroupHeading = ({ children }: { children: ReactNode }) => (
  <div className="flex h-10 items-center gap-2 text-[0.84rem] font-medium tracking-wider text-zinc-300 uppercase active:text-zinc-100">
    {children}
  </div>
);

export function FoodSearchSheet({
  open,
  defaultHour,
  resetKey,
  onClose,
  onSelectFood,
  onOpenBarcode,
  onOpenQuickAdd,
  onOpenCustomFood,
  onQuickLog,
}: FoodSearchSheetProps) {
  const { profile, updateProfile, selectedDate } = useStorePick('profile', 'updateProfile', 'selectedDate');
  const { customFoods, recipes, cachedFoods, lastPortions: remembered, foodLogs } = useSettledStore([
    'customFoods',
    'recipes',
    'cachedFoods',
    'lastPortions',
    'foodLogs',
  ]);
  // The ranking waits while the list is open, so rows never move under the finger
  const { foodLogs: rankingLogs } = useSettledStore(['foodLogs'], open);
  const [query, setQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<FoodItem[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const actionRowRef = useRef<HTMLDivElement | null>(null);

  // The search + actions row scrolls sideways; always present it from its leftmost
  // position when the sheet opens or closes instead of wherever it was left.
  useEffect(() => {
    const el = actionRowRef.current;
    if (el) el.scrollLeft = 0;
  }, [open, resetKey]);

  /** Where the row was as the finger came down: the browser can move it before the field has the focus */
  const pressedAt = useRef(0);
  /** While typing, the field shows in full. The row is at its start at once and only glides there. */
  const showField = () => {
    const row = actionRowRef.current;
    if (!row) return;
    const from = Math.max(row.scrollLeft, pressedAt.current);
    pressedAt.current = 0;
    row.scrollLeft = 0;
    if (from > 1) for (const el of row.children) glideFrom(el, `translate3d(${-from}px, 0, 0)`);
  };

  useFocusOnOpen(searchInputRef, open, resetKey);

  useEffect(() => {
    if (resetKey === undefined) return;
    setQuery('');
    setRemoteResults([]);
    setLoadingRemote(false);
    setShowPrefs(false);
  }, [resetKey]);

  const order = foodOrderOf(profile);
  const frequentLimit = profile.frequentLimit ?? APP_CONFIG.defaults.frequentLimit;
  const targetHour = defaultHour ?? currentTimeSlot().hour;

  const localCtx = useMemo(
    () => ({ customFoods, recipes, cachedFoods }),
    [customFoods, recipes, cachedFoods]
  );

  // The hour and day that the food goes to, which is not always now
  const moment = useMemo(
    () => ({ targetHour, targetDate: selectedDate, order }),
    [targetHour, selectedDate, order]
  );
  const ownFoods = useMemo(() => getOwnFoods(localCtx, rankingLogs, moment), [localCtx, rankingLogs, moment]);
  const lastPortions = useMemo(() => lastPortionsByFood(foodLogs, remembered), [foodLogs, remembered]);
  const ownCount = ownFoods.recipes.length + ownFoods.custom.length;
  const frequent = useMemo(
    () => getFrequentFoods(rankingLogs, localCtx, { ...moment, frequentLimit }),
    [rankingLogs, localCtx, moment, frequentLimit]
  );
  const usual = useMemo(() => getUsualFoods(rankingLogs, localCtx, moment), [rankingLogs, localCtx, moment]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setRemoteResults([]);
      setLoadingRemote(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingRemote(true);
      const res = await searchRemoteFoods(trimmed, controller.signal, (partial) => {
        if (!controller.signal.aborted) {
          setRemoteResults(partial);
        }
      });
      if (!controller.signal.aborted) {
        setRemoteResults(res);
        setLoadingRemote(false);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  // Foods the user eats come first. Then local and remote results compete on match quality +
  // ranking signals, so strong generic/global matches are not buried under local ones.
  const combinedResults = useMemo(
    () => rankSearchResults(query, localCtx, remoteResults, usual),
    [query, localCtx, remoteResults, usual]
  );

  // Rows are memoized: give them handlers that never change
  const handlersRef = useRef({ onSelectFood, onQuickLog });
  handlersRef.current = { onSelectFood, onQuickLog };
  const selectFood = useCallback((food: FoodItem) => {
    closeKeyboard();
    handlersRef.current.onSelectFood(food);
  }, []);
  const quickLog = useCallback((food: FoodItem, portion: LastPortion) => {
    handlersRef.current.onQuickLog?.(food, portion);
  }, []);

  const renderFoodRow = (food: FoodItem) => (
    <FoodRow
      key={food.id}
      food={food}
      last={lastPortions[food.id]}
      onSelect={selectFood}
      onQuickLog={onQuickLog ? quickLog : undefined}
    />
  );

  // Opening and closing the sheet must not re-render every food row
  /* eslint-disable react-hooks/exhaustive-deps */
  const frequentList = useMemo(
    () =>
      frequent.length > 0 ? (
        <IncrementalList items={frequent} renderItem={renderFoodRow} />
      ) : (
        <p className="py-6 text-center text-xs text-zinc-500">Foods you log show here</p>
      ),
    [frequent, lastPortions, Boolean(onQuickLog)]
  );
  const mineList = useMemo(
    () =>
      ownCount === 0 ? (
        <div className="rounded-2xl bg-white/[0.03] p-6 text-center text-xs text-zinc-400">
          <Utensils className="mx-auto h-6 w-6 text-zinc-600" />
          <p className="mt-2">Your foods and recipes appear here</p>
          <button
            type="button"
            onClick={onOpenCustomFood}
            className="mt-3 inline-flex items-center gap-1 glass-btn rounded-xl px-3 py-2 text-xs font-medium text-white active:scale-95"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Food</span>
          </button>
        </div>
      ) : (
        <>
          {ownFoods.recipes.length > 0 && (
            <div className="-mt-1 space-y-1">
              <GroupHeading>
                <BookOpen className="h-4 w-4 text-accent-soft" />
                <span>Recipes</span>
              </GroupHeading>
              <IncrementalList items={ownFoods.recipes} renderItem={renderFoodRow} />
            </div>
          )}
          {ownFoods.custom.length > 0 && (
            <div className="-mt-1 space-y-1">
              <GroupHeading>
                <Utensils className="h-4 w-4 text-emerald-300" />
                <span>Custom Foods</span>
              </GroupHeading>
              <IncrementalList items={ownFoods.custom} renderItem={renderFoodRow} />
            </div>
          )}
        </>
      ),
    [ownFoods, lastPortions, Boolean(onQuickLog)]
  );
  /* eslint-enable react-hooks/exhaustive-deps */

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      size="full"
      expandable
      keepMounted
    >
      <div className="space-y-3.5">
        {/* Horizontally scrollable search + action row (Scan visible + Quick Macros / Custom Food peeking) */}
        <div
          ref={actionRowRef}
          onPointerDown={(e) => {
            const field = e.target === searchInputRef.current && document.activeElement !== e.target;
            pressedAt.current = field ? e.currentTarget.scrollLeft : 0;
          }}
          // Reaches both edges of the sheet, with room for the shadows, so nothing is cut in a box
          className="no-scrollbar -mx-3.5 -mt-3 mb-0.5 flex snap-x snap-proximity scroll-px-3.5 items-center gap-2 overflow-x-auto px-3.5 py-3 touch-pan-x"
        >
          <div className="relative w-[calc(100%-86px)] shrink-0 snap-start">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              ref={searchInputRef}
              dir="auto"
              value={query}
              onFocus={showField}
              onBeforeInput={() => {
                pressedAt.current = actionRowRef.current?.scrollLeft ?? 0;
              }}
              onChange={(e) => {
                setQuery(e.target.value);
                // After the browser, which scrolls only as far as the caret
                requestAnimationFrame(showField);
              }}
              placeholder="Search foods or brand"
              className="glass-input h-11 w-full rounded-xl pr-9 pl-9 text-sm text-white placeholder:text-zinc-400"
            />
            {loadingRemote && (
              <Loader2 className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-zinc-300" />
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              closeKeyboard();
              haptics.pick();
              onOpenBarcode();
            }}
            aria-label="Scan barcode"
            title="Scan barcode"
            className="flex h-11 w-12 shrink-0 items-center justify-center rounded-xl text-white glass-accent-violet active:scale-95"
          >
            <ScanBarcode className="h-5 w-5" />
          </button>
          {onOpenQuickAdd && (
            <button
              type="button"
              onClick={() => {
                closeKeyboard();
                haptics.tap();
                onOpenQuickAdd();
              }}
              aria-label="Quick Macros"
              title="Quick Macros"
              className="flex h-11 w-11 shrink-0 snap-end items-center justify-center rounded-xl text-[#FCD34D] glass-tile-amber active:scale-95"
            >
              <Zap className="h-4.5 w-4.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              closeKeyboard();
              haptics.tap();
              onOpenCustomFood();
            }}
            aria-label="Custom Food"
            title="Custom Food"
            className="flex h-11 w-11 shrink-0 snap-end items-center justify-center rounded-xl text-[#7DD3FC] glass-tile-sky active:scale-95"
          >
            <PlusCircle className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* When search is empty: two swipeable tabs, Frequent or Recent and My Foods */}
        {query.trim() === '' ? (
          <FoodTabs
            resetKey={resetKey}
            order={order}
            mineCount={ownCount}
            onHold={() => setShowPrefs((v) => !v)}
            panel={
              showPrefs && (
                <div className="surface-card divide-y divide-white/[0.07] rounded-2xl">
                  <div className="flex items-center justify-between gap-3 py-2 pr-3 pl-3.5">
                    <span className="text-[0.84rem] font-medium text-white">Order</span>
                    <Segmented
                      label="Order of foods"
                      size="sm"
                      options={FOOD_ORDERS}
                      value={order}
                      onChange={(next) => void updateProfile({ foodOrder: next })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2 pr-3 pl-3.5">
                    <span className="text-[0.84rem] font-medium text-white">Items shown</span>
                    <Segmented
                      label="Foods shown"
                      size="sm"
                      options={APP_CONFIG.defaults.frequentLimitOptions.map((n) => ({ id: n, label: String(n) }))}
                      value={frequentLimit}
                      onChange={(n) => void updateProfile({ frequentLimit: n })}
                    />
                  </div>
                </div>
              )
            }
            frequent={frequentList}
            mine={mineList}
          />
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[0.76rem] text-zinc-500">
              <span>{combinedResults.length} results</span>
              {loadingRemote && <span>Searching online...</span>}
            </div>
            {combinedResults.length === 0 && !loadingRemote ? (
              <div className="rounded-2xl bg-white/[0.03] p-6 text-center text-xs text-zinc-400">
                <p>No matches found</p>
                <button
                  type="button"
                  onClick={onOpenCustomFood}
                  className="mt-3 inline-flex items-center gap-1 glass-btn rounded-xl px-3 py-2 text-xs font-medium text-white active:scale-95"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New Food</span>
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">{combinedResults.map(renderFoodRow)}</div>
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
