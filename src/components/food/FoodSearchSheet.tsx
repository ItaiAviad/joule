import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Clock,
  Loader2,
  Pencil,
  Plus,
  PlusCircle,
  ScanBarcode,
  Search,
  SlidersHorizontal,
  Utensils,
  Zap,
} from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { SwipeRow } from '@/components/ui/SwipeRow';
import {
  getOwnFoods,
  getRecentAndFrequentFoods,
  getStapleFoods,
  rankSearchResults,
  searchRemoteFoods,
} from '@/providers/registry';
import { currentTimeSlot } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { scaleNutrients } from '@/core/nutrition';
import { resolveQuickPortion } from '@/core/portions';
import { useAppStore } from '@/store/useAppStore';
import type { FoodItem, LastPortion } from '@/types/nutrition';

interface FoodSearchSheetProps {
  open: boolean;
  defaultHour?: number;
  title?: string;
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
  /** Swipe a row left to edit the food. Omit to disable. */
  onEditFood?: (food: FoodItem) => void;
}

type Pane = 'suggested' | 'mine';
const PANES: { id: Pane; label: string }[] = [
  { id: 'suggested', label: 'Suggested' },
  { id: 'mine', label: 'My Foods' },
];

type SearchSection = 'recent' | 'frequent' | 'staples';
const DEFAULT_SEARCH_SECTIONS: SearchSection[] = ['recent', 'frequent', 'staples'];
const ALL_SEARCH_SECTIONS: { id: SearchSection; label: string }[] = [
  { id: 'recent', label: 'Recent' },
  { id: 'frequent', label: 'Frequent' },
  { id: 'staples', label: 'Staples' },
];

export function FoodSearchSheet({
  open,
  defaultHour,
  title = 'Add Food',
  resetKey,
  onClose,
  onSelectFood,
  onOpenBarcode,
  onOpenQuickAdd,
  onOpenCustomFood,
  onQuickLog,
  onEditFood,
}: FoodSearchSheetProps) {
  const { customFoods, recipes, cachedFoods, foodLogs, lastPortions, profile, updateProfile } =
    useAppStore();
  const [query, setQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<FoodItem[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [showSectionPicker, setShowSectionPicker] = useState(false);
  const [pane, setPane] = useState<Pane>('suggested');
  const [paneDir, setPaneDir] = useState<'left' | 'right'>('left');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const actionRowRef = useRef<HTMLDivElement | null>(null);
  const paneSwipe = useRef<{ x: number; y: number } | null>(null);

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
    setShowSectionPicker(false);
    setPane('suggested');
  }, [resetKey]);

  const visibleSections: SearchSection[] =
    profile.searchSections ?? DEFAULT_SEARCH_SECTIONS;
  const timeOfDayPrediction = profile.timeOfDayPrediction !== false;
  const targetHour = defaultHour ?? currentTimeSlot().hour;

  const toggleSection = (id: SearchSection) => {
    haptics.tap();
    const next = visibleSections.includes(id)
      ? visibleSections.filter((s) => s !== id)
      : [...visibleSections, id];
    void updateProfile({ searchSections: next });
  };

  const localCtx = useMemo(
    () => ({ customFoods, recipes, cachedFoods }),
    [customFoods, recipes, cachedFoods]
  );

  const staples = useMemo(() => getStapleFoods(localCtx), [localCtx]);
  const ownFoods = useMemo(() => getOwnFoods(localCtx), [localCtx]);
  const loggedIds = useMemo(() => new Set(foodLogs.map((l) => l.foodId)), [foodLogs]);

  const { recent, frequent } = useMemo(
    () =>
      getRecentAndFrequentFoods(foodLogs, localCtx, {
        targetHour,
        useTimeOfDay: timeOfDayPrediction,
      }),
    [foodLogs, localCtx, targetHour, timeOfDayPrediction]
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

  const switchPane = (next: Pane) => {
    if (next === pane) return;
    haptics.tap();
    setPaneDir(next === 'mine' ? 'left' : 'right');
    setPane(next);
  };

  const dismissSearchKeyboard = () => {
    searchInputRef.current?.blur();
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body) {
      active.blur();
    }
    (window as Window & { JouleAndroid?: { hideKeyboard?: () => void } }).JouleAndroid?.hideKeyboard?.();
  };

  const renderFoodRow = (food: FoodItem) => {
    // Foods logged before show the portion they were last logged with
    const last = lastPortions[food.id];
    const shown = last ? resolveQuickPortion(food, last) : null;
    const n = shown ? scaleNutrients(food.per100g, shown.grams) : food.per100g;
    const canEdit = Boolean(onEditFood) && !food.isRecipe && food.source !== 'recipe';

    const row = (
      <button
        type="button"
        onClick={() => {
          dismissSearchKeyboard();
          haptics.tap();
          onSelectFood(food);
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
              <span className="font-medium text-[#38BDF8]/80">P</span>
              {n.protein}
            </span>
            <span>
              <span className="font-medium text-[#10E5A5]/80">C</span>
              {n.carbs}
            </span>
            <span>
              <span className="font-medium text-[#FFB82E]/80">F</span>
              {n.fat}
            </span>
          </div>
        </div>
      </button>
    );

    if (!onQuickLog && !canEdit) return <div key={food.id}>{row}</div>;
    return (
      <SwipeRow
        key={food.id}
        mode="commit"
        start={
          onQuickLog
            ? {
                icon: <Zap className="h-4 w-4" />,
                label: 'Log',
                tone: 'emerald',
                onAction: () => {
                  dismissSearchKeyboard();
                  onQuickLog(food, resolveQuickPortion(food, last));
                },
              }
            : undefined
        }
        end={
          canEdit
            ? {
                icon: <Pencil className="h-4 w-4" />,
                label: 'Edit',
                tone: 'violet',
                onAction: () => {
                  dismissSearchKeyboard();
                  onEditFood?.(food);
                },
              }
            : undefined
        }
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

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      size="full"
      expandable
      keepMounted
      title={title}
      headerRight={
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            setShowSectionPicker((v) => !v);
          }}
          aria-label="Customize lists"
          title="Customize lists"
          className={`flex h-9 w-9 items-center justify-center rounded-xl active:scale-95 ${
            showSectionPicker
              ? 'glass-pill-violet text-[#D4CCFF]'
              : 'glass-btn text-zinc-300 hover:text-white'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
      }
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
            className="flex h-11 w-12 shrink-0 items-center justify-center rounded-xl bg-[#2B2542] text-[#C4B5FD] shadow-sm shadow-black/20 active:scale-95 hover:bg-[#352E52]"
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
              className="flex h-11 w-11 shrink-0 snap-end items-center justify-center rounded-xl bg-[#312B1E] text-[#FCD34D] shadow-sm shadow-black/20 active:scale-95 hover:bg-[#3D3525]"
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
            className="flex h-11 w-11 shrink-0 snap-end items-center justify-center rounded-xl bg-[#1E2C3B] text-[#7DD3FC] shadow-sm shadow-black/20 active:scale-95 hover:bg-[#25374A]"
          >
            <PlusCircle className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Section visibility & smart time-of-day prediction preferences */}
        {showSectionPicker && (
          <div className="space-y-2 rounded-2xl bg-white/[0.04] p-2.5">
            <div className="flex items-center gap-1.5">
              {ALL_SEARCH_SECTIONS.map((s) => {
                const active = visibleSections.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleSection(s.id)}
                    className={`flex-1 rounded-xl py-2 text-xs font-medium transition-colors duration-100 active:scale-95 ${
                      active
                        ? 'bg-[#7C6CF6] text-white'
                        : 'bg-white/[0.05] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                void updateProfile({ timeOfDayPrediction: !timeOfDayPrediction });
              }}
              className="glass-btn flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs text-zinc-200 active:scale-[0.99]"
            >
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#A78BFA]" />
                <span>
                  Time-of-day ranking <span className="text-zinc-500">· Frequent</span>
                </span>
              </span>
              <span
                className={`text-[0.76rem] font-semibold ${
                  timeOfDayPrediction ? 'text-[#A78BFA]' : 'text-zinc-500'
                }`}
              >
                {timeOfDayPrediction ? 'On' : 'Off'}
              </span>
            </button>
          </div>
        )}

        {/* When search is empty: two swipeable tabs, Suggested (Recent / Frequent / Staples) and My Foods */}
        {query.trim() === '' ? (
          <div
            className="space-y-3"
            onTouchStart={(e) => {
              const t = e.touches[0];
              // Food rows own horizontal swipes (quick-log / edit); everything else switches tabs
              const onRow = (e.target as HTMLElement).closest('[data-no-tab-swipe="true"]');
              paneSwipe.current = t && !onRow ? { x: t.clientX, y: t.clientY } : null;
            }}
            onTouchEnd={(e) => {
              const startPt = paneSwipe.current;
              paneSwipe.current = null;
              const t = e.changedTouches[0];
              if (!startPt || !t) return;
              const dx = t.clientX - startPt.x;
              const dy = t.clientY - startPt.y;
              if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
              switchPane(dx < 0 ? 'mine' : 'suggested');
            }}
          >
            <div role="tablist" className="grid grid-cols-2 gap-1 rounded-xl bg-white/[0.04] p-1">
              {PANES.map((p) => {
                const active = pane === p.id;
                const count =
                  p.id === 'mine' ? ownFoods.recipes.length + ownFoods.custom.length : 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchPane(p.id)}
                    className={`flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors duration-100 ${
                      active ? 'bg-white/15 text-white' : 'text-zinc-400'
                    }`}
                  >
                    <span>{p.label}</span>
                    {count > 0 && (
                      <span className={`tabular text-[0.7rem] ${active ? 'text-white/70' : 'text-zinc-500'}`}>
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div
              key={pane}
              role="tabpanel"
              className={`min-h-[40dvh] space-y-4 ${
                paneDir === 'left' ? 'animate-pane-in-left' : 'animate-pane-in-right'
              }`}
            >
              {pane === 'suggested' ? (
                <>
                  {visibleSections.includes('recent') && recent.length > 0 && (
                    <div className="space-y-2">
                      {sectionHeader('Recent', 'bg-[#38BDF8]/80')}
                      <div className="space-y-1.5">{recent.slice(0, 6).map(renderFoodRow)}</div>
                    </div>
                  )}

                  {visibleSections.includes('frequent') && frequent.length > 0 && (
                    <div className="space-y-2">
                      {sectionHeader('Frequent', 'bg-[#A78BFA]/80')}
                      <div className="space-y-1.5">{frequent.map(renderFoodRow)}</div>
                    </div>
                  )}

                  {visibleSections.includes('staples') && (
                    <div className="space-y-2">
                      {sectionHeader('Staples', 'bg-[#FFB82E]/80')}
                      <div className="space-y-1.5">{staples.map(renderFoodRow)}</div>
                    </div>
                  )}
                </>
              ) : ownFoods.recipes.length + ownFoods.custom.length === 0 ? (
                <div className="rounded-2xl bg-white/[0.03] p-6 text-center text-xs text-zinc-400">
                  <Utensils className="mx-auto h-6 w-6 text-zinc-600" />
                  <p className="mt-2">Your recipes and custom foods appear here</p>
                  <button
                    type="button"
                    onClick={onOpenCustomFood}
                    className="mt-3 inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-medium text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Create Custom Food</span>
                  </button>
                </div>
              ) : (
                <>
                  {ownFoods.recipes.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-[0.76rem] font-medium tracking-wider text-zinc-400 uppercase">
                        <BookOpen className="h-3 w-3 text-[#A78BFA]" />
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
                      <div className="space-y-1.5">{ownFoods.custom.map(renderFoodRow)}</div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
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
                  className="mt-3 inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-medium text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Custom Food</span>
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
