import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, SlidersHorizontal } from 'lucide-react';
import { useAppStore, useStorePick } from '@/store/useAppStore';
import { handleBackStack } from '@/core/backStack';
import { currentTimeSlot } from '@/core/dates';
import { afterSheetExit } from '@/core/motion';
import { buildLogEntry, entriesToIngredients } from '@/core/portions';
import { foodOfEntry } from '@/providers/registry';
import { hideToast, showToast, showUndo } from '@/store/useToast';
import { Toast } from '@/components/ui/Toast';
import type { RecipeDraft } from '@/components/recipes/RecipeEditorSheet';
import { resolveNavTabs, startTab } from '@/types/dashboard';
import { useTabSwipe } from '@/hooks/useTabSwipe';
import { DateHeader, type HeaderAction } from '@/components/layout/DateHeader';
import { BottomNav, type AppTab } from '@/components/layout/BottomNav';
// The start page is part of the first file: it needs no second request
import { HourlyTimeline } from '@/components/log/HourlyTimeline';
import { MobilePreviewFrame } from '@/components/ui/MobilePreviewFrame';
import type { TrackableNutrientKey } from '@/core/nutrientsCatalog';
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
const loadWidgetGrid = () =>
  import('@/components/dashboard/WidgetGrid').then((m) => ({ default: m.WidgetGrid }));
const loadSettingsView = () =>
  import('@/components/settings/SettingsView').then((m) => ({ default: m.SettingsView }));
const loadOnboardingModal = () =>
  import('@/components/onboarding/OnboardingModal').then((m) => ({ default: m.OnboardingModal }));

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
const WidgetGrid = lazy(loadWidgetGrid);
const SettingsView = lazy(loadSettingsView);
const OnboardingModal = lazy(loadOnboardingModal);

function prewarmLazyChunks() {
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
  const [editingGrid, setEditingGrid] = useState(false);
  const [editingNav, setEditingNav] = useState(false);

  const orderedTabs = useMemo<AppTab[]>(() => resolveNavTabs(profile.pinnedNavTabs), [profile.pinnedNavTabs]);

  // Sheets state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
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
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [nutrientsOpen, setNutrientsOpen] = useState(false);
  const [logPrefsOpen, setLogPrefsOpen] = useState(false);
  const [copyDayOpen, setCopyDayOpen] = useState(false);
  const [quickWeighInOpen, setQuickWeighInOpen] = useState(false);
  const [weighInEntry, setWeighInEntry] = useState<WeightEntry | null>(null);
  const [weighInResetKey, setWeighInResetKey] = useState(0);
  const [settingsResetTick, setSettingsResetTick] = useState(0);
  const [focusNutrient, setFocusNutrient] = useState<TrackableNutrientKey | null>(null);
  const [recipeDraft, setRecipeDraft] = useState<RecipeDraft | null>(null);
  const [prewarmReady, setPrewarmReady] = useState(false);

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
        const bridge = (window as Window & { JouleAndroid?: { notifyReady?: () => void } }).JouleAndroid;
        bridge?.notifyReady?.();
      });
    });
    const timer = window.setTimeout(() => {
      prewarmLazyChunks();
      setPrewarmReady(true);
    }, 120);
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.clearTimeout(timer);
    };
  }, [readyToRender]);

  useEffect(() => {
    if (!hydrated) return;
    // Restored data can also end the setup
    setOnboardingOpen(!profile.onboardingDismissed);
  }, [hydrated, profile.onboardingDismissed]);

  const navigateTab = (tab: AppTab, recordHistory = true) => {
    if (recordHistory && tab !== activeTab) {
      const hist = tabHistoryRef.current;
      if (hist[hist.length - 1] !== activeTab) {
        hist.push(activeTab);
        if (hist.length > 20) hist.shift();
      }
    }
    setEditingGrid(false);
    setEditingNav(false);
    if (tab === 'settings') setSettingsResetTick((n) => n + 1);
    setPendingTab(null);
    setActiveTab(tab);
  };

  /** One weigh-in per day: a day that has one opens it */
  const openWeighIn = (entry?: WeightEntry) => {
    const { weightEntries, selectedDate } = useAppStore.getState();
    setWeighInEntry(entry ?? weightEntries.find((w) => w.date === selectedDate) ?? null);
    setWeighInResetKey((k) => k + 1);
    setQuickWeighInOpen(true);
  };

  useEffect(() => {
    const win = window as Window & {
      __jouleShortcut?: (action: string) => void;
      JouleAndroid?: { consumePendingShortcut?: () => string | null };
    };
    const runShortcut = (action: string) => {
      if (action === 'add-food') {
        setBarcodeOpen(false);
        setQuickWeighInOpen(false);
        setLogHour(undefined);
        setSearchResetKey((k) => k + 1);
        setSearchOpen(true);
      } else if (action === 'barcode') {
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
    const pending = win.JouleAndroid?.consumePendingShortcut?.();
    if (pending) {
      runShortcut(pending);
    }
    return () => {
      delete win.__jouleShortcut;
    };
  }, []);

  const headerActions: Partial<Record<AppTab, HeaderAction[]>> = {
    log: [
      { icon: SlidersHorizontal, label: 'Log preferences', onPress: () => setLogPrefsOpen(true) },
      { icon: Copy, label: 'Copy from another day', onPress: () => setCopyDayOpen(true) },
    ],
    body: [{ icon: SlidersHorizontal, label: 'Body preferences', onPress: () => setOnboardingOpen(true) }],
  };

  const backHandlerRef = useRef<() => boolean>(() => false);
  backHandlerRef.current = () => {
    if (handleBackStack()) return true;
    if (editingGrid) {
      setEditingGrid(false);
      return true;
    }
    if (editingNav) {
      setEditingNav(false);
      return true;
    }
    const home = startTab(orderedTabs);
    if (activeTab === home) {
      return false;
    }
    if (tabHistoryRef.current.length > 0) {
      const prev = tabHistoryRef.current.pop()!;
      navigateTab(prev, false);
      return true;
    }
    navigateTab(home, false);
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
    onboardingOpen ||
    nutrientsOpen ||
    logPrefsOpen ||
    copyDayOpen ||
    Boolean(recipeDraft) ||
    quickWeighInOpen;

  const activeTabIndex = orderedTabs.indexOf(activeTab);
  const prevTab = activeTabIndex > 0 ? (orderedTabs[activeTabIndex - 1] ?? null) : null;
  const nextTab = activeTabIndex >= 0 ? (orderedTabs[activeTabIndex + 1] ?? null) : null;
  const { mainRef, trackRef } = useTabSwipe({
    ready: hydrated,
    activeTab,
    prevTab,
    nextTab,
    disabled: anySheetOpen || editingGrid || editingNav,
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

  /** Swipe-right quick log. It has no confirm step, so it is the only log action with a toast and Undo. */
  const quickLogFood = (food: FoodItem, portion: LastPortion) => {
    const store = useAppStore.getState();
    const slot = currentTimeSlot();
    const entry = buildLogEntry(food, portion, {
      date: store.selectedDate,
      hour: logHour ?? slot.hour,
      minute: logHour !== undefined && logHour !== slot.hour ? 0 : slot.minute,
    });
    void store.addFoodLog(entry);
    void store.cacheFood(food);
    void store.rememberPortion(food.id, portion);
    showUndo('Logged', () => void store.deleteFoodLogs([entry.id]));
  };

  const openNutrients = (focus: TrackableNutrientKey | null = null) => {
    setFocusNutrient(focus);
    setNutrientsOpen(true);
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
      const result = await lookupBarcodeUnified(code, useAppStore.getState());
      hideToast();
      if (result.status === 'found' && result.food) {
        // Persist remote hits so the next scan of this product is instant and offline
        await useAppStore.getState().cacheFood(result.food);
        setPortionReturnToSearch(searchOpen);
        setSelectedFood(result.food);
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
    if (tab === 'dashboard') {
      return (
        <WidgetGrid
          editing={editingGrid}
          handlers={{
            onOpenSearch: () => {
              setLogHour(undefined);
              setSearchOpen(true);
            },
            onOpenBarcode: () => setBarcodeOpen(true),
            onOpenQuickAdd: () => {
              setLogHour(undefined);
              setQuickAddOpen(true);
            },
            onOpenCustomFood: () => openNewFood(),
            onOpenWeighIn: () => openWeighIn(),
            onOpenNutrients: openNutrients,
            onNavigateTab: navigateTab,
          }}
        />
      );
    }
    if (tab === 'log') {
      return (
        <HourlyTimeline
          active={activeTab === 'log'}
          onOpenNutrients={() => openNutrients()}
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
        onNavigateTab={navigateTab}
        onStartEditNav={() => {
          setEditingGrid(false);
          setEditingNav(true);
        }}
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
          editingGrid={editingGrid}
          onToggleEditGrid={() => setEditingGrid((v) => !v)}
          actions={headerActions[pendingTab ?? activeTab]}
        />

        <main
          ref={mainRef}
          // `overflow-clip`: a longer page waiting beside this one must not make this one scroll further
          className="relative mx-auto w-full max-w-2xl flex-1 overflow-clip px-3.5 pt-3.5 pb-28"
        >
          <div ref={trackRef} className="relative will-change-transform">
            {prewarmReady && prevTab && (
              <div
                key={prevTab}
                data-page={prevTab}
                aria-hidden="true"
                className="pointer-events-none absolute top-[var(--neighbor-top,0px)] right-[calc(100%+48px)] w-full overflow-x-clip"
                style={{ contain: 'layout style', transform: 'translateZ(0)' }}
              >
                <Suspense fallback={null}>{renderTab(prevTab)}</Suspense>
              </div>
            )}

            <div key={activeTab} data-page={activeTab} className="w-full">
              <Suspense fallback={null}>{renderTab(activeTab)}</Suspense>
            </div>

            {prewarmReady && nextTab && (
              <div
                key={nextTab}
                data-page={nextTab}
                aria-hidden="true"
                className="pointer-events-none absolute top-[var(--neighbor-top,0px)] left-[calc(100%+48px)] w-full overflow-x-clip"
                style={{ contain: 'layout style', transform: 'translateZ(0)' }}
              >
                <Suspense fallback={null}>{renderTab(nextTab)}</Suspense>
              </div>
            )}
          </div>
        </main>

        <BottomNav
          activeTab={pendingTab ?? activeTab}
          editing={editingNav}
          onSelectTab={navigateTab}
          onDoneEditing={() => setEditingNav(false)}
          onPlusAction={handlePlusAction}
        />

        <Toast />

        {/* Bottom Sheets (code-split & deferred until after first Home paint, unless already open e.g. via shortcut) */}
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
              setPortionReturnToSearch(searchOpen);
              setSelectedFood(food);
            }}
          />
        )}

        {(prewarmReady || onboardingOpen) && (
          <OnboardingModal
            open={onboardingOpen}
            onClose={() => setOnboardingOpen(false)}
          />
        )}

        {(prewarmReady || recipeDraft) && (
          <RecipeEditorSheet
            draft={recipeDraft}
            onClose={() => setRecipeDraft(null)}
            onSaved={() => showToast('Recipe saved')}
          />
        )}

        {(prewarmReady || nutrientsOpen) && (
          <NutrientsSheet
            open={nutrientsOpen}
            focus={focusNutrient}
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
