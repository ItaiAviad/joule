import { useEffect, useMemo, useRef, useState } from 'react';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { Segmented } from '@/components/ui/Segmented';
import {
  BookOpen,
  Loader2,
  Plus,
  PlusCircle,
  ScanBarcode,
  Search,
  SlidersHorizontal,
  Utensils,
  Zap,
} from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { IconButton } from '@/components/ui/IconButton';
import { IncrementalList } from '@/components/ui/IncrementalList';
import { SwipeRow } from '@/components/ui/SwipeRow';
import {
  getOwnFoods,
  getFrequentFoods,
  getStapleFoods,
  rankSearchResults,
  searchRemoteFoods,
} from '@/providers/registry';
import { currentTimeSlot } from '@/core/dates';
import { APP_CONFIG } from '@/config/app';
import { haptics } from '@/core/haptics';
import { scaleNutrients } from '@/core/nutrition';
import { lastPortionsByFood, resolveQuickPortion } from '@/core/portions';
import { useAppStore } from '@/store/useAppStore';
import { FoodTabs } from './FoodTabs';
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
  const { customFoods, recipes, cachedFoods, foodLogs, lastPortions: remembered, profile, updateProfile } =
    useAppStore();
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

  useEffect(() => {
    if (!open) {
      searchInputRef.current?.blur();
      return;
    }
    const focusAndShow = () => {
      const el = searchInputRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      (window as Window & { JouleAndroid?: { showKeyboard?: () => void } }).JouleAndroid?.showKeyboard?.();
    };
    const t1 = window.setTimeout(focusAndShow, 120);
    const t2 = window.setTimeout(() => {
      const el = searchInputRef.current;
      if (el && document.activeElement !== el) {
        focusAndShow();
      }
    }, 320);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [open, resetKey]);

  useEffect(() => {
    if (resetKey === undefined) return;
    setQuery('');
    setRemoteResults([]);
    setLoadingRemote(false);
    setShowPrefs(false);
  }, [resetKey]);

  const timeOfDayPrediction = profile.timeOfDayPrediction !== false;
  const frequentLimit = profile.frequentLimit ?? APP_CONFIG.defaults.frequentLimit;
  const targetHour = defaultHour ?? currentTimeSlot().hour;

  const localCtx = useMemo(
    () => ({ customFoods, recipes, cachedFoods }),
    [customFoods, recipes, cachedFoods]
  );

  const staples = useMemo(() => getStapleFoods(localCtx), [localCtx]);
  const ownFoods = useMemo(() => getOwnFoods(localCtx), [localCtx]);
  const lastPortions = useMemo(() => lastPortionsByFood(foodLogs, remembered), [foodLogs, remembered]);
  const ownCount = ownFoods.recipes.length + ownFoods.custom.length;
  const loggedIds = useMemo(() => new Set(foodLogs.map((l) => l.foodId)), [foodLogs]);

  const frequent = useMemo(
    () =>
      getFrequentFoods(foodLogs, localCtx, {
        targetHour,
        useTimeOfDay: timeOfDayPrediction,
        frequentLimit,
      }),
    [foodLogs, localCtx, targetHour, timeOfDayPrediction, frequentLimit]
  );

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

  // One ranked list: local and remote results compete on match quality + ranking
  // signals, so strong generic/global matches are not buried under local ones.
  const combinedResults = useMemo(
    () => rankSearchResults(query, localCtx, remoteResults, loggedIds),
    [query, localCtx, remoteResults, loggedIds]
  );

  const dismissSearchKeyboard = () => {
    searchInputRef.current?.blur();
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body) {
      active.blur();
    }
    (window as Window & { JouleAndroid?: { hideKeyboard?: () => void } }).JouleAndroid?.hideKeyboard?.();
  };

  // Rows read handlers from here, so the memoized lists below survive parent re-renders
  const handlersRef = useRef({ onSelectFood, onQuickLog });
  handlersRef.current = { onSelectFood, onQuickLog };

  const renderFoodRow = (food: FoodItem) => {
    // Foods logged before show the portion they were last logged with
    const last = lastPortions[food.id];
    const shown = last ? resolveQuickPortion(food, last) : null;
    const n = shown ? scaleNutrients(food.per100g, shown.grams) : food.per100g;

    const row = (
      <button
        type="button"
        onClick={() => {
          dismissSearchKeyboard();
          haptics.tap();
          handlersRef.current.onSelectFood(food);
        }}
        className="glass-tile flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left active:scale-[0.99]"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span dir="auto" className="truncate text-sm font-medium text-white">
              {food.name}
            </span>
            {food.source === 'recipe' && (
              <span className="shrink-0 rounded-md bg-violet-500/20 px-1.5 py-0.5 text-[0.65rem] font-medium text-violet-300 uppercase">
                Recipe
              </span>
            )}
            {food.source === 'custom' && (
              <span className="shrink-0 rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[0.65rem] font-medium text-emerald-300 uppercase">
                Custom
              </span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[0.76rem] text-zinc-500">
            <span dir="auto" className={`tabular shrink-0 ${shown ? 'text-zinc-300' : ''}`}>
              {shown ? shown.label : '100g'}
            </span>
            {food.nameHe && (
              <span dir="rtl" className="truncate">
                · {food.nameHe}
              </span>
            )}
            {food.brand && <span className="truncate">· {food.brand}</span>}
          </div>
        </div>

        <div className="shrink-0 text-right">
          <div className="tabular text-sm font-semibold text-white">
            {n.calories}
            <span className="ml-0.5 text-[0.7rem] font-normal text-zinc-500">kcal</span>
          </div>
          <div className="tabular flex items-center justify-end gap-1.5 text-[0.7rem] text-zinc-400">
            <span>
              <span className="font-medium text-[#FF7D6E]/80">P</span>
              {n.protein}
            </span>
            <span>
              <span className="font-medium text-[#3DDC97]/80">C</span>
              {n.carbs}
            </span>
            <span>
              <span className="font-medium text-[#FFC53D]/80">F</span>
              {n.fat}
            </span>
          </div>
        </div>
      </button>
    );

    if (!onQuickLog) return <div key={food.id}>{row}</div>;
    return (
      <SwipeRow
        key={food.id}
        mode="commit"
        start={{
          icon: <Zap className="h-4 w-4" />,
          label: 'Log',
          tone: 'emerald',
          onAction: () => {
            dismissSearchKeyboard();
            handlersRef.current.onQuickLog?.(food, resolveQuickPortion(food, last));
          },
        }}
      >
        {row}
      </SwipeRow>
    );
  };

  const sectionHeader = (label: string, dotCls: string) => (
    <div className="flex items-center gap-1.5 text-[0.76rem] font-medium tracking-wider text-zinc-400 uppercase">
      <span className={`h-1.5 w-1.5 rounded-full ${dotCls}`} />
      <span>{label}</span>
    </div>
  );

  // Opening and closing the sheet must not re-render every food row
  /* eslint-disable react-hooks/exhaustive-deps */
  const frequentList = useMemo(
    () =>
      frequent.length > 0 ? (
        <IncrementalList items={frequent} renderItem={renderFoodRow} />
      ) : (
        // No history yet: give a new user something to tap
        <div className="space-y-2">
          {sectionHeader('Staples', 'bg-[#FFB82E]/80')}
          <div className="space-y-1.5">{staples.map(renderFoodRow)}</div>
        </div>
      ),
    [frequent, staples, lastPortions, Boolean(onQuickLog)]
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
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[0.76rem] font-medium tracking-wider text-zinc-400 uppercase">
                <BookOpen className="h-3 w-3 text-accent-soft" />
                <span>Recipes</span>
              </div>
              <div className="space-y-1.5">{ownFoods.recipes.map(renderFoodRow)}</div>
            </div>
          )}
          {ownFoods.custom.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[0.76rem] font-medium tracking-wider text-zinc-400 uppercase">
                <Utensils className="h-3 w-3 text-emerald-300" />
                <span>Custom Foods</span>
              </div>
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
          className="no-scrollbar flex snap-x snap-proximity items-center gap-2 overflow-x-auto touch-pan-x"
        >
          <div className="relative w-[calc(100%-86px)] shrink-0 snap-start">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              ref={searchInputRef}
              dir="auto"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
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
              dismissSearchKeyboard();
              haptics.tap();
              onOpenBarcode();
            }}
            aria-label="Scan barcode"
            title="Scan barcode"
            className="flex h-11 w-12 shrink-0 items-center justify-center rounded-xl text-accent-pale glass-tile-violet active:scale-95"
          >
            <ScanBarcode className="h-5 w-5" />
          </button>
          {onOpenQuickAdd && (
            <button
              type="button"
              onClick={() => {
                dismissSearchKeyboard();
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
              dismissSearchKeyboard();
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

        {/* When search is empty: two swipeable tabs, Frequent and My Foods */}
        {query.trim() === '' ? (
          <FoodTabs
            resetKey={resetKey}
            mineCount={ownCount}
            action={
              <IconButton
                icon={<SlidersHorizontal className="h-4 w-4" />}
                label="List preferences"
                size="lg"
                active={showPrefs}
                onClick={() => {
                  haptics.tap();
                  setShowPrefs((v) => !v);
                }}
              />
            }
            panel={
              showPrefs && (
                <div className="surface-card divide-y divide-white/[0.07] rounded-2xl">
                  <ToggleRow
                    label="Time-of-day ranking"
                    checked={timeOfDayPrediction}
                    onChange={(v) => void updateProfile({ timeOfDayPrediction: v })}
                  />
                  <div className="flex items-center justify-between gap-3 py-2 pr-3 pl-3.5">
                    <span className="text-[0.84rem] font-medium text-white">Items shown</span>
                    <Segmented
                      label="Frequent foods shown"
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
