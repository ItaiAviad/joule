import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Loader2,
  Plus,
  PlusCircle,
  ScanBarcode,
  Search,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import {
  getRecentAndFrequentFoods,
  searchLocalInstant,
  searchRemoteFoods,
} from '@/providers/registry';
import { currentTimeSlot } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import type { FoodItem } from '@/types/nutrition';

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
}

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
}: FoodSearchSheetProps) {
  const { customFoods, recipes, cachedFoods, foodLogs, profile, updateProfile } = useAppStore();
  const [query, setQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<FoodItem[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [showSectionPicker, setShowSectionPicker] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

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

  const localResults = useMemo(
    () => searchLocalInstant(query, localCtx),
    [query, localCtx]
  );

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

  const combinedResults = useMemo(() => {
    const seen = new Set(localResults.map((f) => (f.barcode ? `bc:${f.barcode}` : f.id)));
    const merged = [...localResults];
    for (const r of remoteResults) {
      const k = r.barcode ? `bc:${r.barcode}` : r.id;
      if (!seen.has(k)) {
        seen.add(k);
        merged.push(r);
      }
    }
    return merged;
  }, [localResults, remoteResults]);

  const dismissSearchKeyboard = () => {
    searchInputRef.current?.blur();
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body) {
      active.blur();
    }
    (window as Window & { JouleAndroid?: { hideKeyboard?: () => void } }).JouleAndroid?.hideKeyboard?.();
  };

  const renderFoodRow = (food: FoodItem) => (
    <button
      key={food.id}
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
          {food.nameHe && (
            <span dir="rtl" className="truncate">
              {food.nameHe}
            </span>
          )}
          {food.brand && <span className="truncate">· {food.brand}</span>}
        </div>
      </div>

      <div className="shrink-0 text-right">
        <div className="tabular text-sm font-semibold text-white">
          {food.per100g.calories}
          <span className="ml-0.5 text-[0.7rem] font-normal text-zinc-500">kcal</span>
        </div>
        <div className="tabular flex items-center justify-end gap-1.5 text-[0.7rem] text-zinc-400">
          <span>
            <span className="font-medium text-[#38BDF8]/80">P</span>
            {food.per100g.protein}
          </span>
          <span>
            <span className="font-medium text-[#10E5A5]/80">C</span>
            {food.per100g.carbs}
          </span>
          <span>
            <span className="font-medium text-[#FFB82E]/80">F</span>
            {food.per100g.fat}
          </span>
        </div>
      </div>
    </button>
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
              ? 'bg-[#7C6CF6] text-white'
              : 'bg-white/[0.08] text-zinc-300 hover:bg-white/[0.14] hover:text-white'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
      }
    >
      <div className="space-y-3.5">
        {/* Horizontally scrollable search + action row (Scan visible + Quick Macros / Custom Food peeking) */}
        <div className="no-scrollbar flex snap-x snap-proximity items-center gap-2 overflow-x-auto touch-pan-x">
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

        {/* When search is empty: unified consistent food rows across Recent / Frequent / Staples */}
        {query.trim() === '' ? (
          <div className="space-y-4">
            {visibleSections.includes('recent') && recent.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[0.76rem] font-medium tracking-wider text-zinc-400 uppercase">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8]/80" />
                  <span>Recent</span>
                </div>
                <div className="space-y-1.5">{recent.slice(0, 6).map(renderFoodRow)}</div>
              </div>
            )}

            {visibleSections.includes('frequent') && frequent.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[0.76rem] font-medium tracking-wider text-zinc-400 uppercase">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#A78BFA]/80" />
                  <span>Frequent</span>
                </div>
                <div className="space-y-1.5">{frequent.map(renderFoodRow)}</div>
              </div>
            )}

            {visibleSections.includes('staples') && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[0.76rem] font-medium tracking-wider text-zinc-400 uppercase">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#FFB82E]/80" />
                  <span>Staples</span>
                </div>
                <div className="space-y-1.5">{localResults.map(renderFoodRow)}</div>
              </div>
            )}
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
