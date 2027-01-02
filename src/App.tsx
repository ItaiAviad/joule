import { lazy, startTransition, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, SlidersHorizontal } from 'lucide-react';
import { useAppStore, useStorePick } from '@/store/useAppStore';
import { startShortcut } from '@/boot';
import { native } from '@/native';
import { handleBackStack } from '@/core/backStack';
import { currentTimeSlot, toDateKey } from '@/core/dates';
import { afterSheetExit } from '@/core/motion';
import { entriesToIngredients, lastPortionsByFood, resolveQuickPortion } from '@/core/portions';
import { foodOfEntry } from '@/providers/registry';
import { logFood } from '@/store/logActions';
import { hideToast, showToast } from '@/store/useToast';
import { Toast } from '@/components/ui/Toast';
import type { RecipeDraft } from '@/components/recipes/RecipeEditorSheet';
import { resolveNavTabs, startTab } from '@/types/navigation';
import { openCameraEarly, prepareCamera } from '@/hooks/openCamera';
import { useTabSwipe } from '@/hooks/useTabSwipe';
import { DateHeader, type HeaderAction } from '@/components/layout/DateHeader';
import { BottomNav, type AppTab } from '@/components/layout/BottomNav';
// The start page is part of the first file: it needs no second request
import { HourlyTimeline } from '@/components/log/HourlyTimeline';
import { MobilePreviewFrame } from '@/components/ui/MobilePreviewFrame';
import type { PlusButtonAction, WeightEntry } from '@/types/biometric';
import type { FoodItem, FoodLogEntry, LastPortion } from '@/types/nutrition';

const loadCopyDaySheet = () =>
  import('@/components/log/CopyDaySheet').then((m) => ({ default: m.CopyDaySheet }));
const loadNutrientsSheet = () =>
  import('@/components/log/NutrientsSheet').then((m) => ({ default: m.NutrientsSheet }));
const loadLogPreferencesSheet = () =>
  import('@/components/log/LogPreferencesSheet').then((m) => ({ default: m.LogPreferencesSheet }));
const loadFoodSearchSheet = () =>
  import('@/components/food/FoodSearchSheet').then((m) => ({ default: m.FoodSearchSheet }));
const loadBarcodeScannerSheet = () =>
  import('@/components/food/BarcodeScannerSheet').then((m) => ({ default: m.BarcodeScannerSheet }));
const loadPortionPickerSheet = () =>
  import('@/components/food/PortionPickerSheet').then((m) => ({ default: m.PortionPickerSheet }));
const loadCustomFoodSheet = () =>
  import('@/components/food/CustomFoodSheet').then((m) => ({ default: m.CustomFoodSheet }));
const loadQuickAddSheet = () =>
  import('@/components/log/QuickAddSheet').then((m) => ({ default: m.QuickAddSheet }));
const loadRecipesView = () =>
  import('@/components/recipes/RecipesView').then((m) => ({ default: m.RecipesView }));
const loadRecipeEditorSheet = () =>
  import('@/components/recipes/RecipeEditorSheet').then((m) => ({ default: m.RecipeEditorSheet }));
const loadBodyView = () =>
  import('@/components/body/BodyView').then((m) => ({ default: m.BodyView }));
const loadEditWeightEntrySheet = () =>
  import('@/components/body/EditWeightEntrySheet').then((m) => ({ default: m.EditWeightEntrySheet }));
const loadSettingsView = () =>
  import('@/components/settings/SettingsView').then((m) => ({ default: m.SettingsView }));
const loadBodyPrefsSheet = () =>
  import('@/components/body/BodyPrefsSheet').then((m) => ({ default: m.BodyPrefsSheet }));

const NutrientsSheet = lazy(loadNutrientsSheet);
const LogPreferencesSheet = lazy(loadLogPreferencesSheet);
const CopyDaySheet = lazy(loadCopyDaySheet);
const FoodSearchSheet = lazy(loadFoodSearchSheet);
const BarcodeScannerSheet = lazy(loadBarcodeScannerSheet);
const PortionPickerSheet = lazy(loadPortionPickerSheet);
const CustomFoodSheet = lazy(loadCustomFoodSheet);
const QuickAddSheet = lazy(loadQuickAddSheet);
const RecipesView = lazy(loadRecipesView);
const RecipeEditorSheet = lazy(loadRecipeEditorSheet);
const BodyView = lazy(loadBodyView);
const EditWeightEntrySheet = lazy(loadEditWeightEntrySheet);
const SettingsView = lazy(loadSettingsView);
const BodyPrefsSheet = lazy(loadBodyPrefsSheet);

const SHORTCUT_SHEETS: Record<string, () => Promise<unknown>> = {
  'add-food': loadFoodSearchSheet,
  barcode: loadBarcodeScannerSheet,
  'weigh-in': loadEditWeightEntrySheet,
};
export const loadForShortcut = async (action: string | null): Promise<void> => {
  if (action) await SHORTCUT_SHEETS[action]?.();
};

function prewarmLazyChunks() {
  prepareCamera();
  void loadFoodSearchSheet();
  void loadPortionPickerSheet();
  void loadEditWeightEntrySheet();
  void loadBodyView();
  void loadSettingsView();
  void loadQuickAddSheet();
  void loadCustomFoodSheet();
  void loadBarcodeScannerSheet();
  void loadRecipesView();
  void loadNutrientsSheet();
  void loadLogPreferencesSheet();
  void loadCopyDaySheet();
}

const ALL_TABS: AppTab[] = ['log', 'body', 'recipes', 'settings'];
const PAGE_PLACE = {
  prev: 'right-[calc(100%+48px)]',
  next: 'left-[calc(100%+48px)]',
  waiting: 'invisible left-[calc(100%+48px)] h-dvh overflow-hidden',
};

const weighInOfDay = (): WeightEntry | null => {
  const { weightEntries, selectedDate } = useAppStore.getState();
  return weightEntries.find((w) => w.date === selectedDate) ?? null;
};

export function App() {
  // Only what the shell shows: a logged food must not re-render every sheet
  const { hydrated, bootCached, hydrate, profile } = useStorePick(
    'hydrated',
    'bootCached',
    'hydrate',
    'profile'
  );
  const [activeTab, setActiveTab] = useState<AppTab>(() =>
    startTab(resolveNavTabs(useAppStore.getState().profile.pinnedNavTabs))
  );
  const [pendingTab, setPendingTab] = useState<AppTab | null>(null);
  const tabHistoryRef = useRef<AppTab[]>([]);
  const [editingNav, setEditingNav] = useState(false);

  const orderedTabs = useMemo<AppTab[]>(() => resolveNavTabs(profile.pinnedNavTabs), [profile.pinnedNavTabs]);

  // Sheets state
  const [searchOpen, setSearchOpen] = useState(startShortcut === 'add-food');
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [barcodeOpen, setBarcodeOpen] = useState(startShortcut === 'barcode');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [customFoodOpen, setCustomFoodOpen] = useState(false);
  const [customFoodBarcode, setCustomFoodBarcode] = useState('');
  const [customFoodPrefill, setCustomFoodPrefill] =
    useState<Pick<FoodItem, 'name' | 'nameHe' | 'brand'> | null>(null);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);
  const barcodeBusyRef = useRef<string | null>(null);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [portionReturnToSearch, setPortionReturnToSearch] = useState(false);
  const [logHour, setLogHour] = useState<number | undefined>(undefined);
  const [bodyPrefsOpen, setBodyPrefsOpen] = useState(false);
  const [nutrientsOpen, setNutrientsOpen] = useState(false);
  const [logPrefsOpen, setLogPrefsOpen] = useState(false);
  const [copyDayOpen, setCopyDayOpen] = useState(false);
  const [quickWeighInOpen, setQuickWeighInOpen] = useState(startShortcut === 'weigh-in');
  const [weighInEntry, setWeighInEntry] = useState<WeightEntry | null>(() =>
    startShortcut === 'weigh-in' ? weighInOfDay() : null
  );
  const [weighInResetKey, setWeighInResetKey] = useState(0);
  const [settingsResetTick, setSettingsResetTick] = useState(0);
  const [recipeDraft, setRecipeDraft] = useState<RecipeDraft | null>(null);
  const [prewarmReady, setPrewarmReady] = useState(false);
  const [allPages, setAllPages] = useState(false);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const readyToRender = hydrated || bootCached;

  useEffect(() => {
    if (!readyToRender) return;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        native()?.notifyReady?.();
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [readyToRender]);

  // Started from the barcode shortcut: nothing else may draw until the scanner closes
  const scanFirst = startShortcut === 'barcode' && barcodeOpen && !prewarmReady;
  useEffect(() => {
    if (!readyToRender) return;
    if (scanFirst) {
      const chunks = window.setTimeout(prewarmLazyChunks, 2500);
      return () => window.clearTimeout(chunks);
    }
    // The other pages and sheets get ready later, in small steps: never against the keyboard
    const timer = window.setTimeout(
      () => {
        prewarmLazyChunks();
        startTransition(() => setPrewarmReady(true));
      },
      startShortcut ? 1500 : 250
    );
    // Then every page that is not beside this one, so none of them has to appear after a tap
    const pagesTimer = window.setTimeout(() => startTransition(() => setAllPages(true)), startShortcut ? 4500 : 2000);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(pagesTimer);
    };
  }, [readyToRender, scanFirst]);

  const navigateTab = (tab: AppTab, recordHistory = true) => {
    if (recordHistory && tab !== activeTab) {
      const hist = tabHistoryRef.current;
      if (hist[hist.length - 1] !== activeTab) {
        hist.push(activeTab);
        if (hist.length > 20) hist.shift();
      }
    }
    setEditingNav(false);
    if (tab === 'settings') setSettingsResetTick((n) => n + 1);
    setPendingTab(null);
    setActiveTab(tab);
  };

  /** One weigh-in per day: a day that has one opens it */
  const openWeighIn = (entry?: WeightEntry) => {
    setWeighInEntry(entry ?? weighInOfDay());
    setWeighInResetKey((k) => k + 1);
    setQuickWeighInOpen(true);
  };

  useEffect(() => {
    const win = window as Window & {
      __jouleShortcut?: (action: string) => void;
    };
    const runShortcut = (action: string) => {
      // As at a fresh start: a shortcut means now, whatever day was open last
      useAppStore.getState().setSelectedDate(toDateKey());
      if (action === 'add-food') {
        setBarcodeOpen(false);
        setQuickWeighInOpen(false);
        setLogHour(undefined);
        setSearchResetKey((k) => k + 1);
        setSearchOpen(true);
      } else if (action === 'barcode') {
        // The camera needs the most time: it opens while the page comes to the front and the sheet draws
        openCameraEarly();
        setSearchOpen(false);
        setQuickWeighInOpen(false);
        setBarcodeOpen(true);
      } else if (action === 'weigh-in') {
        setSearchOpen(false);
        setBarcodeOpen(false);
        openWeighIn();
      }
    };
    win.__jouleShortcut = runShortcut;
    return () => {
      delete win.__jouleShortcut;
    };
  }, []);

  const headerActions: Partial<Record<AppTab, HeaderAction[]>> = {
    log: [
      { icon: SlidersHorizontal, label: 'Log preferences', onPress: () => setLogPrefsOpen(true) },
      { icon: Copy, label: 'Copy from another day', onPress: () => setCopyDayOpen(true) },
    ],
    body: [{ icon: SlidersHorizontal, label: 'Body preferences', onPress: () => setBodyPrefsOpen(true) }],
  };

  const backHandlerRef = useRef<() => boolean>(() => false);
  backHandlerRef.current = () => {
    if (handleBackStack()) return true;
    if (editingNav) {
      setEditingNav(false);
      return true;
    }
    const home = startTab(orderedTabs);
    if (activeTab === home) {
      return false;
    }
    if (tabHistoryRef.current.length > 0) {
      slideTo(tabHistoryRef.current.pop()!, false);
      return true;
    }
    slideTo(home, false);
    return true;
  };

  useEffect(() => {
    const win = window as Window & { __jouleHandleBack?: () => boolean };
    win.__jouleHandleBack = () => backHandlerRef.current();
    return () => {
      delete win.__jouleHandleBack;
    };
  }, []);

  const anySheetOpen =
    searchOpen ||
    barcodeOpen ||
    quickAddOpen ||
    customFoodOpen ||
    Boolean(selectedFood) ||
    bodyPrefsOpen ||
    nutrientsOpen ||
    logPrefsOpen ||
    copyDayOpen ||
    Boolean(recipeDraft) ||
    quickWeighInOpen;

  const { mainRef, trackRef, prevTab, nextTab, slideTo } = useTabSwipe({
    ready: hydrated && prewarmReady,
    activeTab,
    tabs: orderedTabs,
    disabled: anySheetOpen || editingNav,
    onPending: setPendingTab,
    onNavigate: navigateTab,
  });

  /** The search is cleared only after its sheet is gone, so the list never changes during the exit */
  const closeSearch = () => {
    setSearchOpen(false);
    afterSheetExit(() => setSearchResetKey((k) => k + 1));
  };

  const openNewFood = (barcode = '', prefill: typeof customFoodPrefill = null) => {
    setEditingFood(null);
    setCustomFoodBarcode(barcode);
    setCustomFoodPrefill(prefill);
    setCustomFoodOpen(true);
  };

  const openEditFood = (food: FoodItem) => {
    setCustomFoodBarcode('');
    setCustomFoodPrefill(null);
    setEditingFood(food);
    setCustomFoodOpen(true);
  };

  /** Log without a portion step: a swipe in the food list, or "Log" in the food form */
  const quickLogFood = (food: FoodItem, portion: LastPortion) => {
    const slot = currentTimeSlot();
    logFood(food, portion, {
      date: useAppStore.getState().selectedDate,
      hour: logHour ?? slot.hour,
      minute: logHour !== undefined && logHour !== slot.hour ? 0 : slot.minute,
    });
  };

  const createRecipeFrom = (entries: FoodLogEntry[]) => {
    const store = useAppStore.getState();
    setRecipeDraft({ ingredients: entriesToIngredients(entries, (id) => {
      const entry = entries.find((e) => e.foodId === id);
      return entry && foodOfEntry(entry, store);
    }) });
  };

  const handlePlusAction = (action: PlusButtonAction) => {
    if (action === 'log_food') {
      setSelectedFood(null);
      setPortionReturnToSearch(false);
      setLogHour(undefined);
      setSearchOpen(true);
    } else if (action === 'weigh_in') {
      openWeighIn();
    } else if (action === 'quick_add') {
      setLogHour(undefined);
      setQuickAddOpen(true);
    } else if (action === 'barcode') {
      setBarcodeOpen(true);
    }
  };

  const handleBarcodeDetected = async (code: string) => {
    // Scanners can report the same code several times before the sheet closes
    if (barcodeBusyRef.current === code) return;
    barcodeBusyRef.current = code;
    setBarcodeOpen(false);
    showToast('Searching…');
    try {
      const { lookupBarcodeUnified } = await import('@/providers/registry');
      // Right after the start the user's own foods can still be loading
      await useAppStore.getState().hydrate().catch(() => undefined);
      const result = await lookupBarcodeUnified(code, useAppStore.getState());
      hideToast();
      if (result.status === 'found' && result.food) {
        // Persist remote hits so the next scan of this product is instant and offline
        await useAppStore.getState().cacheFood(result.food);
        setPortionReturnToSearch(searchOpen);
        setSelectedFood(result.food);
        // A digit was put right, or the values do not fit together
        if (result.correctedFrom) showToast('Check product');
        else if (result.doubtful) showToast('Check values');
      } else if (result.status === 'invalid') {
        showToast('Barcode not valid');
      } else {
        // Unknown or partial product: create it once (label scan pre-fills the values)
        // and it stays bound to this barcode locally.
        openNewFood(
          result.barcode,
          result.food
            ? { name: result.food.name, nameHe: result.food.nameHe, brand: result.food.brand }
            : null
        );
        // "Not found" needs no toast: the New Food form that opens says so
        if (result.status === 'offline') showToast('Offline');
        else if (result.status === 'incomplete') showToast('No nutrition data');
      }
    } finally {
      barcodeBusyRef.current = null;
    }
  };

  const renderTab = (tab: AppTab) => {
    if (tab === 'log') {
      return (
        <HourlyTimeline
          active={activeTab === 'log'}
          onOpenNutrients={() => setNutrientsOpen(true)}
          onCreateRecipe={createRecipeFrom}
          onAddAtHour={(h) => {
            setLogHour(h);
            setSearchOpen(true);
          }}
        />
      );
    }
    if (tab === 'recipes') {
      return (
        <RecipesView
          active={activeTab === 'recipes'}
          onLogRecipe={(food) => {
            setLogHour(undefined);
            setPortionReturnToSearch(false);
            setSelectedFood(food);
          }}
        />
      );
    }
    if (tab === 'body') {
      return <BodyView onOpenWeighIn={openWeighIn} />;
    }
    return (
      <SettingsView
        active={activeTab === 'settings'}
        resetKey={settingsResetTick}
        onNavigateTab={slideTo}
        onEditNav={() => setEditingNav((v) => !v)}
      />
    );
  };

  if (!readyToRender) {
    return (
      <div className="min-h-dvh bg-[#161A25] bg-[radial-gradient(110%_380px_at_50%_0%,rgba(124,108,246,0.09),transparent_72%)]" />
    );
  }

  return (
    <MobilePreviewFrame>
      <div className="flex min-h-[var(--page-height,100dvh)] flex-col bg-[#161A25] bg-[radial-gradient(110%_380px_at_50%_0%,rgba(124,108,246,0.09),transparent_72%)] text-zinc-100">
        <DateHeader
          activeTab={pendingTab ?? activeTab}
          actions={headerActions[pendingTab ?? activeTab]}
        />

        <main
          ref={mainRef}
          // `overflow-clip`: a longer page waiting beside this one must not make this one scroll further
          className="relative mx-auto w-full max-w-2xl flex-1 overflow-clip px-3.5 pt-3.5 pb-[calc(7rem+var(--safe-bottom))]"
        >
          <div ref={trackRef} className="relative will-change-transform">
            {/* One element per page for the whole session: a page keeps its state wherever it lies */}
            {ALL_TABS.map((tab) => {
              const place =
                tab === activeTab ? 'active' : tab === prevTab ? 'prev' : tab === nextTab ? 'next' : 'waiting';
              if (place === 'active') {
                return (
                  <div key={tab} data-page={tab} data-active className="w-full">
                    <Suspense fallback={null}>{renderTab(tab)}</Suspense>
                  </div>
                );
              }
              if (place === 'waiting' ? !allPages : !prewarmReady) return null;
              return (
                <div
                  key={tab}
                  data-page={tab}
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-0 w-full overflow-x-clip ${PAGE_PLACE[place]}`}
                  style={{ contain: 'layout style', transform: 'translateZ(0)' }}
                >
                  <Suspense fallback={null}>{renderTab(tab)}</Suspense>
                </div>
              );
            })}
          </div>
        </main>

        <BottomNav
          activeTab={pendingTab ?? activeTab}
          editing={editingNav}
          onSelectTab={slideTo}
          onDoneEditing={() => setEditingNav(false)}
          onPlusAction={handlePlusAction}
        />

        <Toast />

        {/* Bottom Sheets (code-split & deferred until after first paint, unless already open e.g. via shortcut) */}
        <Suspense fallback={null}>
        {(prewarmReady || searchOpen) && (
          <FoodSearchSheet
            open={searchOpen}
            defaultHour={logHour}
            resetKey={searchResetKey}
            onClose={() => {
              closeSearch();
            }}
            onSelectFood={(food) => {
              setPortionReturnToSearch(true);
              setSelectedFood(food);
            }}
            onOpenBarcode={() => {
              setBarcodeOpen(true);
            }}
            onOpenQuickAdd={() => {
              setQuickAddOpen(true);
            }}
            onOpenCustomFood={() => openNewFood()}
            onQuickLog={quickLogFood}
          />
        )}

        {(prewarmReady || barcodeOpen) && (
          <BarcodeScannerSheet
            open={barcodeOpen}
            onClose={() => setBarcodeOpen(false)}
            onDetected={(code) => void handleBarcodeDetected(code)}
          />
        )}

        {(prewarmReady || Boolean(selectedFood)) && (
          <PortionPickerSheet
            food={selectedFood}
            defaultHour={logHour}
            onBack={
              portionReturnToSearch
                ? () => {
                    setSelectedFood(null);
                    setPortionReturnToSearch(false);
                  }
                : undefined
            }
            onClose={() => {
              setSelectedFood(null);
              setPortionReturnToSearch(false);
            }}
            onLogged={() => {
              setSelectedFood(null);
              setSearchOpen(false);
              setPortionReturnToSearch(false);
              setSearchResetKey((k) => k + 1);
            }}
            onEditFood={openEditFood}
          />
        )}

        {(prewarmReady || quickAddOpen) && (
          <QuickAddSheet
            open={quickAddOpen}
            defaultHour={logHour}
            onClose={() => setQuickAddOpen(false)}
            onLogged={() => {
              setQuickAddOpen(false);
              closeSearch();
            }}
          />
        )}

        {(prewarmReady || customFoodOpen) && (
          <CustomFoodSheet
            open={customFoodOpen}
            initialBarcode={customFoodBarcode}
            initialFood={editingFood}
            prefill={customFoodPrefill}
            onClose={() => {
              setCustomFoodOpen(false);
              setEditingFood(null);
            }}
            onSaved={(food) => {
              setCustomFoodOpen(false);
              if (editingFood) {
                // Editing in place: stay where the user was, with the corrected food
                setEditingFood(null);
                if (selectedFood?.id === food.id) setSelectedFood(food);
              } else {
                closeSearch();
              }
            }}
            onSaveAndLog={(food) => {
              setCustomFoodOpen(false);
              setEditingFood(null);
              setSelectedFood(null);
              closeSearch();
              const { foodLogs, lastPortions } = useAppStore.getState();
              const portion = resolveQuickPortion(food, lastPortionsByFood(foodLogs, lastPortions)[food.id]);
              afterSheetExit(() => quickLogFood(food, portion));
            }}
          />
        )}

        {(prewarmReady || bodyPrefsOpen) && (
          <BodyPrefsSheet
            open={bodyPrefsOpen}
            onClose={() => setBodyPrefsOpen(false)}
          />
        )}

        {(prewarmReady || recipeDraft) && (
          <RecipeEditorSheet
            draft={recipeDraft}
            onClose={() => setRecipeDraft(null)}
          />
        )}

        {(prewarmReady || nutrientsOpen) && (
          <NutrientsSheet
            open={nutrientsOpen}
            onClose={() => setNutrientsOpen(false)}
          />
        )}

        {(prewarmReady || copyDayOpen) && (
          <CopyDaySheet
            open={copyDayOpen}
            onClose={() => setCopyDayOpen(false)}
          />
        )}

        {(prewarmReady || logPrefsOpen) && (
          <LogPreferencesSheet open={logPrefsOpen} onClose={() => setLogPrefsOpen(false)} />
        )}

        {(prewarmReady || quickWeighInOpen) && (
          <EditWeightEntrySheet
            open={quickWeighInOpen}
            entry={weighInEntry}
            resetKey={weighInResetKey}
            onClose={() => setQuickWeighInOpen(false)}
          />
        )}
        </Suspense>
      </div>
    </MobilePreviewFrame>
  );
}
