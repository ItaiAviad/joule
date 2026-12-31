import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { haptics } from '@/core/haptics';
import { handleBackStack } from '@/core/backStack';
import { DEFAULT_PINNED_TABS } from '@/types/dashboard';
import { lookupBarcodeUnified } from '@/providers/registry';
import { DateHeader } from '@/components/layout/DateHeader';
import { BottomNav, type AppTab } from '@/components/layout/BottomNav';
import { WidgetGrid } from '@/components/dashboard/WidgetGrid';
import { NutrientsView } from '@/components/dashboard/NutrientsView';
import { HourlyTimeline } from '@/components/log/HourlyTimeline';
import { LogNutrientsPickerSheet } from '@/components/log/LogNutrientsPickerSheet';
import { FoodSearchSheet } from '@/components/food/FoodSearchSheet';
import { BarcodeScannerSheet } from '@/components/food/BarcodeScannerSheet';
import { PortionPickerSheet } from '@/components/food/PortionPickerSheet';
import { CustomFoodSheet } from '@/components/food/CustomFoodSheet';
import { QuickAddSheet } from '@/components/log/QuickAddSheet';
import { RecipesView } from '@/components/recipes/RecipesView';
import { BodyView } from '@/components/body/BodyView';
import { EditWeightEntrySheet } from '@/components/body/EditWeightEntrySheet';
import { SettingsView, type SettingsSection } from '@/components/settings/SettingsView';
import { TargetsSheet } from '@/components/settings/TargetsSheet';
import { OnboardingModal } from '@/components/onboarding/OnboardingModal';
import { MobilePreviewFrame } from '@/components/ui/MobilePreviewFrame';
import type { TrackableNutrientKey } from '@/core/nutrientsCatalog';
import type { PlusButtonAction } from '@/types/biometric';
import type { FoodItem } from '@/types/nutrition';

export function App() {
  const { hydrated, hydrate, profile, customFoods, recipes, cachedFoods, cacheFood } = useAppStore();
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const tabHistoryRef = useRef<AppTab[]>([]);
  const [editingGrid, setEditingGrid] = useState(false);
  const [editingNav, setEditingNav] = useState(false);

  // Interactive finger-tracking horizontal swipe state
  const mainRef = useRef<HTMLElement | null>(null);
  const [dragX, setDragX] = useState(0);
  const [swipeNeighbor, setSwipeNeighbor] = useState<AppTab | null>(null);
  const [swipeDir, setSwipeDir] = useState<'left' | 'right' | null>(null);
  const [swipeSettling, setSwipeSettling] = useState(false);
  const swipeState = useRef<{
    startX: number;
    startY: number;
    lastX: number;
    lastT: number;
    vx: number;
    locked: 'none' | 'horizontal' | 'vertical';
    ignored: boolean;
    width: number;
  } | null>(null);

  const orderedTabs = useMemo<AppTab[]>(() => {
    const base = profile.pinnedNavTabs?.length ? [...profile.pinnedNavTabs] : [...DEFAULT_PINNED_TABS];
    if (!base.includes('dashboard')) base.unshift('dashboard');
    if (!base.includes('settings')) base.push('settings');
    return Array.from(new Set<AppTab>(base));
  }, [profile.pinnedNavTabs]);

  // Sheets state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [customFoodOpen, setCustomFoodOpen] = useState(false);
  const [customFoodBarcode, setCustomFoodBarcode] = useState('');
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [portionReturnToSearch, setPortionReturnToSearch] = useState(false);
  const [logHour, setLogHour] = useState<number | undefined>(undefined);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [logNutrientsOpen, setLogNutrientsOpen] = useState(false);
  const [quickWeighInOpen, setQuickWeighInOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('root');
  const [settingsResetTick, setSettingsResetTick] = useState(0);
  const [focusNutrient, setFocusNutrient] = useState<TrackableNutrientKey | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const activePaneRef = useRef<HTMLDivElement>(null);
  const neighborPaneRef = useRef<HTMLDivElement>(null);
  const dragXRef = useRef(0);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (hydrated && !profile.onboardingDismissed) {
      setOnboardingOpen(true);
    }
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
    setSettingsSection('root');
    if (tab === 'settings') setSettingsResetTick((n) => n + 1);
    if (tab !== 'nutrients') setFocusNutrient(null);
    setActiveTab(tab);
  };

  useEffect(() => {
    const win = window as Window & { __jouleHandleBack?: () => boolean };
    win.__jouleHandleBack = () => {
      if (handleBackStack()) return true;
      if (editingGrid) {
        setEditingGrid(false);
        return true;
      }
      if (editingNav) {
        setEditingNav(false);
        return true;
      }
      if (tabHistoryRef.current.length > 0) {
        const prev = tabHistoryRef.current.pop()!;
        navigateTab(prev, false);
        return true;
      }
      if (activeTab !== 'dashboard') {
        navigateTab('dashboard', false);
        return true;
      }
      return false;
    };
    return () => {
      delete win.__jouleHandleBack;
    };
  });

  const anySheetOpen =
    searchOpen ||
    barcodeOpen ||
    quickAddOpen ||
    customFoodOpen ||
    Boolean(selectedFood) ||
    onboardingOpen ||
    targetsOpen ||
    logNutrientsOpen ||
    quickWeighInOpen;

  const resetSwipe = () => {
    swipeState.current = null;
    dragXRef.current = 0;
    if (activePaneRef.current) {
      activePaneRef.current.style.transition = '';
      activePaneRef.current.style.transform = '';
    }
    if (neighborPaneRef.current) {
      neighborPaneRef.current.style.transition = '';
      neighborPaneRef.current.style.transform = '';
    }
    setDragX(0);
    setSwipeNeighbor(null);
    setSwipeDir(null);
    setSwipeSettling(false);
  };

  const onMainPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (!e.isPrimary || editingGrid || editingNav || anySheetOpen || swipeSettling) return;
    const el = e.target as HTMLElement | null;
    const ignored = Boolean(
      el?.closest(
        'input, textarea, select, [data-no-tab-swipe="true"], .no-scrollbar, [role="slider"]'
      )
    );
    const width = mainRef.current?.clientWidth || window.innerWidth || 390;
    const now = performance.now();
    swipeState.current = {
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastT: now,
      vx: 0,
      locked: 'none',
      ignored,
      width,
    };
  };

  const onMainPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const s = swipeState.current;
    if (!s || s.ignored || s.locked === 'vertical' || !e.isPrimary) return;

    const dx = e.clientX - s.startX;
    const dy = e.clientY - s.startY;

    if (s.locked === 'none') {
      // Strict vertical-vs-horizontal guard so normal scrolling NEVER triggers accidental tab swipes
      if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx) * 0.8) {
        s.locked = 'vertical';
        return;
      }
      if (Math.abs(dx) >= 16 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        const idx = orderedTabs.indexOf(activeTab);
        if (idx === -1) {
          s.locked = 'vertical';
          return;
        }
        const dir: 'left' | 'right' = dx < 0 ? 'left' : 'right';
        const neighbor =
          dir === 'left'
            ? orderedTabs[idx + 1] ?? null
            : orderedTabs[idx - 1] ?? null;
        if (!neighbor) {
          s.locked = 'vertical';
          return;
        }
        s.locked = 'horizontal';
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore if pointer capture is unavailable
        }
        setSwipeDir(dir);
        setSwipeNeighbor(neighbor);
      } else {
        return;
      }
    }

    const now = performance.now();
    const dt = Math.max(1, now - s.lastT);
    s.vx = (e.clientX - s.lastX) / dt;
    s.lastX = e.clientX;
    s.lastT = now;

    // Clamp drag to valid direction only and update GPU transforms directly (zero React re-renders)
    const clamped =
      dx < 0 ? Math.max(-s.width, dx) : Math.min(s.width, dx);
    dragXRef.current = clamped;
    if (activePaneRef.current) {
      activePaneRef.current.style.transition = 'none';
      activePaneRef.current.style.transform = `translate3d(${clamped}px, 0, 0)`;
    }
    if (neighborPaneRef.current) {
      const offset = clamped + (dx < 0 ? s.width : -s.width);
      neighborPaneRef.current.style.transition = 'none';
      neighborPaneRef.current.style.transform = `translate3d(${offset}px, 0, 0)`;
    }
  };

  const onMainPointerEnd = () => {
    const s = swipeState.current;
    swipeState.current = null;
    if (!s || s.locked !== 'horizontal' || !swipeNeighbor || !swipeDir) {
      if (dragXRef.current !== 0 || dragX !== 0) resetSwipe();
      return;
    }

    const finalDx = s.lastX - s.startX;
    const crossedDistance = Math.abs(finalDx) >= s.width * 0.28;
    const crossedVelocity =
      (swipeDir === 'left' && s.vx < -0.4) || (swipeDir === 'right' && s.vx > 0.4);
    const shouldCommit =
      (crossedDistance || crossedVelocity) &&
      ((swipeDir === 'left' && finalDx < 0) || (swipeDir === 'right' && finalDx > 0));

    setSwipeSettling(true);
    const targetX = shouldCommit ? (swipeDir === 'left' ? -s.width : s.width) : 0;
    const neighborTargetX = targetX + (swipeDir === 'left' ? s.width : -s.width);
    if (activePaneRef.current) {
      activePaneRef.current.style.transition = 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)';
      activePaneRef.current.style.transform = `translate3d(${targetX}px, 0, 0)`;
    }
    if (neighborPaneRef.current) {
      neighborPaneRef.current.style.transition = 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)';
      neighborPaneRef.current.style.transform = `translate3d(${neighborTargetX}px, 0, 0)`;
    }

    if (shouldCommit) {
      haptics.tap();
      const targetTab = swipeNeighbor;
      window.setTimeout(() => {
        navigateTab(targetTab);
        resetSwipe();
      }, 180);
    } else {
      window.setTimeout(() => {
        resetSwipe();
      }, 180);
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  };

  const handlePlusAction = (action: PlusButtonAction) => {
    if (action === 'log_food') {
      setLogHour(undefined);
      setSearchOpen(true);
    } else if (action === 'weigh_in') {
      setQuickWeighInOpen(true);
    } else if (action === 'quick_add') {
      setLogHour(undefined);
      setQuickAddOpen(true);
    } else if (action === 'barcode') {
      setBarcodeOpen(true);
    }
  };

  const handleBarcodeDetected = async (code: string) => {
    setBarcodeOpen(false);
    showToast(`Looking up ${code}...`);
    const found = await lookupBarcodeUnified(code, { customFoods, recipes, cachedFoods });
    if (found) {
      await cacheFood(found);
      setPortionReturnToSearch(false);
      setSelectedFood(found);
      setToast(null);
    } else {
      setCustomFoodBarcode(code);
      setCustomFoodOpen(true);
      showToast(`Barcode ${code} not found`);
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
            onOpenCustomFood: () => {
              setCustomFoodBarcode('');
              setCustomFoodOpen(true);
            },
            onOpenWeighIn: () => setQuickWeighInOpen(true),
            onOpenNutrients: (key) => {
              setFocusNutrient(key ?? null);
              navigateTab('nutrients');
            },
            onNavigateTab: navigateTab,
          }}
        />
      );
    }
    if (tab === 'nutrients') {
      return (
        <NutrientsView
          focusNutrient={focusNutrient}
          onBack={() => navigateTab('dashboard')}
          onEditTargets={() => setTargetsOpen(true)}
        />
      );
    }
    if (tab === 'log') {
      return (
        <HourlyTimeline
          onAddAtHour={(h) => {
            setLogHour(h);
            setSearchOpen(true);
          }}
          onOpenNutrients={(key) => {
            setFocusNutrient(key ?? null);
            navigateTab('nutrients');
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
      return <BodyView />;
    }
    return (
      <SettingsView
        initialSection={settingsSection}
        resetKey={settingsResetTick}
        onOpenOnboarding={() => setOnboardingOpen(true)}
        onOpenTargets={() => setTargetsOpen(true)}
        onNavigateTab={navigateTab}
        onStartEditNav={() => {
          setEditingGrid(false);
          setEditingNav(true);
        }}
      />
    );
  };

  if (!hydrated) {
    return (
      <div className="flex h-dvh items-center justify-center bg-[#1B1F2B] text-xs text-zinc-400">
        Loading Joule...
      </div>
    );
  }

  const isSwiping = Boolean(swipeNeighbor && swipeDir);
  const swipeWidth = swipeState.current?.width || mainRef.current?.clientWidth || 390;

  return (
    <MobilePreviewFrame>
      <div className="min-h-dvh bg-[#1B1F2B] text-zinc-100">
        <DateHeader
          activeTab={activeTab}
          editingGrid={editingGrid}
          onToggleEditGrid={() => setEditingGrid((v) => !v)}
          onEditLogNutrients={() => setLogNutrientsOpen(true)}
        />

        <main
          ref={mainRef}
          onPointerDown={onMainPointerDown}
          onPointerMove={onMainPointerMove}
          onPointerUp={onMainPointerEnd}
          onPointerCancel={onMainPointerEnd}
          className="relative mx-auto min-h-[calc(100dvh-140px)] max-w-2xl touch-pan-y overflow-x-clip px-3.5 pt-3.5 pb-28"
        >
          <div
            ref={activePaneRef}
            style={{
              transform: isSwiping ? `translate3d(${dragXRef.current}px, 0, 0)` : undefined,
              willChange: isSwiping ? 'transform' : undefined,
            }}
          >
            {renderTab(activeTab)}
          </div>

          {/* Adjacent tab rendered live side-by-side while dragging */}
          {isSwiping && swipeNeighbor && (
            <div
              ref={neighborPaneRef}
              aria-hidden="true"
              style={{
                transform: `translate3d(${
                  dragXRef.current + (swipeDir === 'left' ? swipeWidth : -swipeWidth)
                }px, 0, 0)`,
                willChange: 'transform',
              }}
              className="pointer-events-none absolute inset-x-3.5 top-3.5"
            >
              {renderTab(swipeNeighbor)}
            </div>
          )}
        </main>

        <BottomNav
          activeTab={activeTab}
          editing={editingNav}
          onSelectTab={navigateTab}
          onDoneEditing={() => setEditingNav(false)}
          onPlusAction={handlePlusAction}
        />

        {/* Click-to-dismiss Global Toast */}
        {toast && (
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              setToast(null);
            }}
            className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#2B3144] px-4 py-2 text-xs font-medium text-zinc-100 shadow-[0_10px_28px_rgba(0,0,0,0.6)] ring-1 ring-white/10 active:scale-95"
          >
            {toast}
          </button>
        )}

        {/* Bottom Sheets */}
        <FoodSearchSheet
          open={searchOpen}
          defaultHour={logHour}
          resetKey={searchResetKey}
          onClose={() => {
            setSearchOpen(false);
            setSearchResetKey((k) => k + 1);
          }}
          onSelectFood={(food) => {
            setSearchOpen(false);
            setPortionReturnToSearch(true);
            setSelectedFood(food);
          }}
          onOpenBarcode={() => {
            setSearchOpen(false);
            setBarcodeOpen(true);
          }}
          onOpenQuickAdd={() => {
            setSearchOpen(false);
            setQuickAddOpen(true);
          }}
          onOpenCustomFood={() => {
            setSearchOpen(false);
            setCustomFoodBarcode('');
            setCustomFoodOpen(true);
          }}
        />

        <BarcodeScannerSheet
          open={barcodeOpen}
          onClose={() => setBarcodeOpen(false)}
          onDetected={(code) => void handleBarcodeDetected(code)}
        />

        <PortionPickerSheet
          food={selectedFood}
          defaultHour={logHour}
          onBack={
            portionReturnToSearch
              ? () => {
                  setSelectedFood(null);
                  setSearchOpen(true);
                }
              : undefined
          }
          onClose={() => {
            setSelectedFood(null);
            setPortionReturnToSearch(false);
            setSearchResetKey((k) => k + 1);
          }}
          onLogged={() => {
            setSelectedFood(null);
            setPortionReturnToSearch(false);
            setSearchResetKey((k) => k + 1);
            showToast('Logged');
          }}
        />

        <QuickAddSheet
          open={quickAddOpen}
          defaultHour={logHour}
          onClose={() => setQuickAddOpen(false)}
        />

        <CustomFoodSheet
          open={customFoodOpen}
          initialBarcode={customFoodBarcode}
          onClose={() => setCustomFoodOpen(false)}
          onSaved={(food) => {
            setCustomFoodOpen(false);
            showToast(`Saved ${food.name}`);
          }}
          onSaveAndLog={(food) => {
            setCustomFoodOpen(false);
            setPortionReturnToSearch(false);
            setSelectedFood(food);
          }}
        />

        <OnboardingModal
          open={onboardingOpen}
          onClose={() => setOnboardingOpen(false)}
        />

        <TargetsSheet open={targetsOpen} onClose={() => setTargetsOpen(false)} />

        <LogNutrientsPickerSheet
          open={logNutrientsOpen}
          onClose={() => setLogNutrientsOpen(false)}
        />

        <EditWeightEntrySheet
          open={quickWeighInOpen}
          entry={null}
          onClose={() => setQuickWeighInOpen(false)}
        />
      </div>
    </MobilePreviewFrame>
  );
}
