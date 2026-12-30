import { useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, PlusCircle, RotateCcw, ScanBarcode, Search, SlidersHorizontal, Zap } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import {
  getRecentAndFrequentFoods,
  searchLocalInstant,
  searchRemoteFoods,
} from '@/providers/registry';
import { currentTimeSlot } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import type { FoodItem, FoodLogEntry } from '@/types/nutrition';

interface FoodSearchSheetProps {
  open: boolean;
  defaultHour?: number;
  onClose: () => void;
  onSelectFood: (food: FoodItem) => void;
  onOpenBarcode: () => void;
  onOpenQuickAdd: () => void;
  onOpenCustomFood: () => void;
}

type SearchSection = 'recent' | 'frequent' | 'staples';
const DEFAULT_SEARCH_SECTIONS: SearchSection[] = ['recent', 'staples'];
const ALL_SEARCH_SECTIONS: { id: SearchSection; label: string }[] = [
  { id: 'recent', label: 'Recent' },
  { id: 'frequent', label: 'Frequent' },
  { id: 'staples', label: 'Staples' },
];

export function FoodSearchSheet({
  open,
  defaultHour,
  onClose,
  onSelectFood,
  onOpenBarcode,
  onOpenQuickAdd,
  onOpenCustomFood,
}: FoodSearchSheetProps) {
  const { customFoods, recipes, cachedFoods, foodLogs, selectedDate, addFoodLog, profile, updateProfile } =
    useAppStore();
  const [query, setQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<FoodItem[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [showSectionPicker, setShowSectionPicker] = useState(false);

  const visibleSections: SearchSection[] =
    profile.searchSections ?? DEFAULT_SEARCH_SECTIONS;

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
    () => getRecentAndFrequentFoods(foodLogs, localCtx),
    [foodLogs, localCtx]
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
      const res = await searchRemoteFoods(trimmed, controller.signal);
      if (!controller.signal.aborted) {
        setRemoteResults(res);
        setLoadingRemote(false);
      }
    }, 320);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const combinedResults = useMemo(() => {
    const seen = new Set(localResults.map((f) => f.barcode ? `bc:${f.barcode}` : f.id));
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

  const quickRepeatLog = async (entry: FoodLogEntry) => {
    haptics.success();
    const now = new Date();
    const slot = currentTimeSlot();
    await addFoodLog({
      ...entry,
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date: selectedDate,
      hour: defaultHour ?? slot.hour,
      minute: defaultHour !== undefined && defaultHour !== slot.hour ? 0 : slot.minute,
      createdAt: now.toISOString(),
    });
    onClose();
  };

  const renderFoodRow = (food: FoodItem) => (
    <button
      key={food.id}
      type="button"
      onClick={() => {
        haptics.tap();
        onSelectFood(food);
      }}
      className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white/[0.04] px-3.5 py-2.5 text-left active:scale-[0.99] hover:bg-white/[0.07]"
    >
      <div className="min-w-0 flex-1">
        <div dir="auto" className="truncate text-sm font-medium text-zinc-100">
          {food.name}
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-zinc-500">
          {food.nameHe && (
            <span dir="auto" className="truncate text-zinc-400">
              {food.nameHe}
            </span>
          )}
          {food.brand && <span>· {food.brand}</span>}
          <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[9px] uppercase text-zinc-400">
            {food.source}
          </span>
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className="tabular text-sm font-semibold text-white">
          {food.per100g.calories}
          <span className="ml-0.5 text-[10px] font-normal text-zinc-500">kcal</span>
        </div>
        <div className="tabular text-[10px] text-zinc-500">
          P{food.per100g.protein} C{food.per100g.carbs} F{food.per100g.fat}
        </div>
      </div>
    </button>
  );

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Add Food"
      tall
      headerRight={
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            setShowSectionPicker((v) => !v);
          }}
          aria-label="Customize lists"
          title="Customize lists"
          className={`flex h-9 w-9 items-center justify-center rounded-full active:scale-95 ${
            showSectionPicker
              ? 'bg-[#7C6CF6] text-white'
              : 'bg-white/[0.08] text-zinc-300 hover:text-white'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
      }
    >
      <div className="space-y-3.5">
        {/* Search input + Barcode button */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              autoFocus
              dir="auto"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search English, עברית, or brand..."
              className="w-full rounded-xl bg-white/[0.06] py-2.5 pr-9 pl-9 text-sm text-white placeholder:text-zinc-500 focus:bg-white/[0.09] focus:outline-none"
            />
            {loadingRemote && (
              <Loader2 className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-zinc-300" />
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onOpenBarcode();
            }}
            aria-label="Scan barcode"
            className="flex h-10 w-11 shrink-0 items-center justify-center rounded-xl bg-white/[0.08] text-white active:scale-95 hover:bg-white/[0.12]"
          >
            <ScanBarcode className="h-5 w-5" />
          </button>
        </div>

        {/* Fast secondary actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onOpenQuickAdd();
            }}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.05] py-2 text-xs font-medium text-zinc-200 active:scale-95 hover:bg-white/[0.08]"
          >
            <Zap className="h-3.5 w-3.5 text-zinc-300" />
            <span>Quick Macros</span>
          </button>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onOpenCustomFood();
            }}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.05] py-2 text-xs font-medium text-zinc-200 active:scale-95 hover:bg-white/[0.08]"
          >
            <PlusCircle className="h-3.5 w-3.5 text-zinc-300" />
            <span>Custom Food</span>
          </button>
        </div>

        {/* Optional section visibility picker (toggled from header icon) */}
        {showSectionPicker && (
          <div className="flex items-center gap-1.5 rounded-2xl bg-white/[0.04] p-2">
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
        )}

        {/* When search is empty: user-selected sections */}
        {query.trim() === '' ? (
          <div className="space-y-4">
            {visibleSections.includes('recent') && recent.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
                  Recent
                </div>
                <div className="space-y-1.5">
                  {recent.slice(0, 6).map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-2 rounded-2xl bg-white/[0.04] px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div dir="auto" className="truncate text-sm font-medium text-zinc-100">
                          {entry.foodName}
                        </div>
                        <div className="tabular text-[11px] text-zinc-500">
                          {entry.servingLabel} · {entry.nutrients.calories} kcal · P{entry.nutrients.protein}g
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void quickRepeatLog(entry)}
                        className="flex shrink-0 items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white active:scale-95 hover:bg-white/15"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {visibleSections.includes('frequent') && frequent.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
                  Frequent
                </div>
                <div className="space-y-1.5">{frequent.map(renderFoodRow)}</div>
              </div>
            )}

            {visibleSections.includes('staples') && (
              <div className="space-y-2">
                <div className="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
                  Staples
                </div>
                <div className="space-y-1.5">{localResults.map(renderFoodRow)}</div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span>{combinedResults.length} results</span>
              {loadingRemote && <span>Searching online...</span>}
            </div>
            {combinedResults.length === 0 && !loadingRemote ? (
              <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-400">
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
