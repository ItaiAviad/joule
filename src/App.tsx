import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { haptics } from '@/core/haptics';
import { handleBackStack } from '@/core/backStack';
import { currentTimeSlot } from '@/core/dates';
import { buildLogEntry } from '@/core/portions';
import { DEFAULT_PINNED_TABS } from '@/types/dashboard';
import { DateHeader } from '@/components/layout/DateHeader';
import { BottomNav, type AppTab } from '@/components/layout/BottomNav';
import { WidgetGrid } from '@/components/dashboard/WidgetGrid';
import { MobilePreviewFrame } from '@/components/ui/MobilePreviewFrame';
import type { SettingsSection } from '@/components/settings/SettingsView';
import type { TrackableNutrientKey } from '@/core/nutrientsCatalog';
import type { PlusButtonAction } from '@/types/biometric';
import type { FoodItem, LastPortion } from '@/types/nutrition';

const loadNutrientsView = () =>
  import('@/components/dashboard/NutrientsView').then((m) => ({ default: m.NutrientsView }));
const loadHourlyTimeline = () =>
  import('@/components/log/HourlyTimeline').then((m) => ({ default: m.HourlyTimeline }));
const loadLogNutrientsPickerSheet = () =>
  import('@/components/log/LogNutrientsPickerSheet').then((m) => ({ default: m.LogNutrientsPickerSheet }));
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
const loadBodyView = () =>
  import('@/components/body/BodyView').then((m) => ({ default: m.BodyView }));
const loadEditWeightEntrySheet = () =>
  import('@/components/body/EditWeightEntrySheet').then((m) => ({ default: m.EditWeightEntrySheet }));
const loadSettingsView = () =>
  import('@/components/settings/SettingsView').then((m) => ({ default: m.SettingsView }));
const loadTargetsSheet = () =>
  import('@/components/settings/TargetsSheet').then((m) => ({ default: m.TargetsSheet }));
const loadOnboardingModal = () =>
  import('@/components/onboarding/OnboardingModal').then((m) => ({ default: m.OnboardingModal }));

const NutrientsView = lazy(loadNutrientsView);
const HourlyTimeline = lazy(loadHourlyTimeline);
const LogNutrientsPickerSheet = lazy(loadLogNutrientsPickerSheet);
const FoodSearchSheet = lazy(loadFoodSearchSheet);
const BarcodeScannerSheet = lazy(loadBarcodeScannerSheet);
const PortionPickerSheet = lazy(loadPortionPickerSheet);
const CustomFoodSheet = lazy(loadCustomFoodSheet);
const QuickAddSheet = lazy(loadQuickAddSheet);
const RecipesView = lazy(loadRecipesView);
const BodyView = lazy(loadBodyView);
const EditWeightEntrySheet = lazy(loadEditWeightEntrySheet);
const SettingsView = lazy(loadSettingsView);
const TargetsSheet = lazy(loadTargetsSheet);
const OnboardingModal = lazy(loadOnboardingModal);

function prewarmLazyChunks() {
  void loadHourlyTimeline();
  void loadFoodSearchSheet();
  void loadPortionPickerSheet();
  void loadEditWeightEntrySheet();
  void loadBodyView();
  void loadSettingsView();
  void loadQuickAddSheet();
  void loadCustomFoodSheet();
  void loadBarcodeScannerSheet();
  void loadNutrientsView();
  void loadRecipesView();
  void loadTargetsSheet();
  void loadLogNutrientsPickerSheet();
}

export function App() {
  const {
    hydrated,
    bootCached,
    hydrate,
    profile,
    selectedDate,
    customFoods,
    recipes,
    cachedFoods,
    cacheFood,
    addFoodLog,
    deleteFoodLog,
    rememberPortion,
  } = useAppStore();
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [pendingTab, setPendingTab] = useState<AppTab | null>(null);
  const tabHistoryRef = useRef<AppTab[]>([]);
  const [editingGrid, setEditingGrid] = useState(false);
  const [editingNav, setEditingNav] = useState(false);

  // Interactive finger-tracking horizontal swipe state (100% ref-driven, zero re-renders during drag)
  const mainRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const settlingRef = useRef(false);
  const settleTimerRef = useRef<number | null>(null);
  const swipeState = useRef<{
    startX: number;
    startY: number;
    lastX: number;
    lastT: number;
    vx: number;
    locked: 'none' | 'horizontal' | 'vertical';
    ignored: boolean;
    width: number;
    step: number;
    canLeft: boolean;
    canRight: boolean;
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
  const [customFoodPrefill, setCustomFoodPrefill] =
    useState<Pick<FoodItem, 'name' | 'nameHe' | 'brand'> | null>(null);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);
  const barcodeBusyRef = useRef<string | null>(null);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [portionReturnToSearch, setPortionReturnToSearch] = useState(false);
  const [logHour, setLogHour] = useState<number | undefined>(undefined);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [logNutrientsOpen, setLogNutrientsOpen] = useState(false);
  const [quickWeighInOpen, setQuickWeighInOpen] = useState(false);
  const [weighInResetKey, setWeighInResetKey] = useState(0);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('root');
  const [settingsResetTick, setSettingsResetTick] = useState(0);
  const [focusNutrient, setFocusNutrient] = useState<TrackableNutrientKey | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [toastAction, setToastAction] = useState<{ label: string; run: () => void } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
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
    if (!profile.onboardingDismissed) {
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
    setPendingTab(null);
    setActiveTab(tab);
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
        setWeighInResetKey((k) => k + 1);
        setQuickWeighInOpen(true);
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
    if (activeTab === 'dashboard') {
      return false;
    }
    if (tabHistoryRef.current.length > 0) {
      const prev = tabHistoryRef.current.pop()!;
      navigateTab(prev, false);
      return true;
    }
    navigateTab('dashboard', false);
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
    targetsOpen ||
    logNutrientsOpen ||
    quickWeighInOpen;

  // Synchronously reset track transform in the same paint frame when activeTab commits
  useLayoutEffect(() => {
    if (trackRef.current) {
      trackRef.current.style.transition = 'none';
      trackRef.current.style.transform = '';
    }
    settlingRef.current = false;
  }, [activeTab]);

  const activeTabIndex = orderedTabs.indexOf(activeTab);
  const prevTab = activeTabIndex > 0 ? orderedTabs[activeTabIndex - 1] : null;
  const nextTab =
    activeTabIndex >= 0 && activeTabIndex < orderedTabs.length - 1
      ? orderedTabs[activeTabIndex + 1]
      : null;

  const swipeContextRef = useRef({
    editingGrid,
    editingNav,
    anySheetOpen,
    prevTab,
    nextTab,
    navigateTab,
  });
  swipeContextRef.current = {
    editingGrid,
    editingNav,
    anySheetOpen,
    prevTab,
    nextTab,
    navigateTab,
  };

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;

    const resetTrack = () => {
      if (settleTimerRef.current) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      settlingRef.current = false;
      swipeState.current = null;
      setPendingTab(null);
      if (trackRef.current) {
        trackRef.current.style.transition = '';
        trackRef.current.style.transform = '';
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      const ctx = swipeContextRef.current;
      if (
        e.touches.length !== 1 ||
        ctx.editingGrid ||
        ctx.editingNav ||
        ctx.anySheetOpen ||
        settlingRef.current
      ) {
        return;
      }
      if (!ctx.prevTab && !ctx.nextTab) return;
      const target = e.target as HTMLElement | null;
      const ignored = Boolean(
        target?.closest(
          'input, textarea, select, [data-no-tab-swipe="true"], .no-scrollbar, [role="slider"]'
        )
      );
      const touch = e.touches[0];
      if (!touch) return;
      const now = performance.now();
      swipeState.current = {
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        lastT: now,
        vx: 0,
        locked: 'none',
        ignored,
        width: 0,
        step: 0,
        canLeft: Boolean(ctx.nextTab),
        canRight: Boolean(ctx.prevTab),
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      const s = swipeState.current;
      if (!s || s.ignored || s.locked === 'vertical' || e.touches.length !== 1) return;
      const touch = e.touches[0];
      if (!touch) return;
      const dx = touch.clientX - s.startX;
      const dy = touch.clientY - s.startY;

      if (s.locked === 'none') {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx) * 0.85) {
          s.locked = 'vertical';
          return;
        }
        if (Math.abs(dx) >= 12 && Math.abs(dx) > Math.abs(dy) * 1.35) {
          if ((dx < 0 && !s.canLeft) || (dx > 0 && !s.canRight)) {
            s.locked = 'vertical';
            return;
          }
          const trackWidth = trackRef.current?.clientWidth || el.clientWidth || window.innerWidth || 390;
          s.width = trackWidth;
          s.step = trackWidth + 48;
          s.locked = 'horizontal';
          s.startX = touch.clientX;
          s.lastX = touch.clientX;
          s.lastT = performance.now();
          return;
        } else {
          return;
        }
      }

      // Prevent browser vertical scroll / gesture cancellation once locked horizontal
      if (e.cancelable) e.preventDefault();

      const now = performance.now();
      const dt = Math.max(1, now - s.lastT);
      const instVx = (touch.clientX - s.lastX) / dt;
      s.vx = s.vx * 0.4 + instVx * 0.6;
      s.lastX = touch.clientX;
      s.lastT = now;

      let clamped = dx;
      if (!s.canLeft && clamped < 0) clamped = 0;
      if (!s.canRight && clamped > 0) clamped = 0;
      clamped = Math.max(-s.step, Math.min(s.step, clamped));

      if (trackRef.current) {
        trackRef.current.style.transition = 'none';
        trackRef.current.style.transform = `translate3d(${clamped}px, 0, 0)`;
      }
    };

    const onTouchEnd = () => {
      const s = swipeState.current;
      swipeState.current = null;
      if (!s || s.locked !== 'horizontal') return;

      const ctx = swipeContextRef.current;
      const finalDx = s.lastX - s.startX;
      const dir: 'left' | 'right' = finalDx < 0 ? 'left' : 'right';
      const targetTab = dir === 'left' ? ctx.nextTab : ctx.prevTab;

      const crossedDistance = Math.abs(finalDx) >= s.width * 0.25;
      const crossedVelocity =
        (dir === 'left' && s.vx < -0.35) || (dir === 'right' && s.vx > 0.35);
      const shouldCommit = Boolean(targetTab) && (crossedDistance || crossedVelocity);

      const targetX = shouldCommit ? (dir === 'left' ? -s.step : s.step) : 0;
      const track = trackRef.current;
      if (!track) {
        if (shouldCommit && targetTab) ctx.navigateTab(targetTab);
        return;
      }

      const remaining = Math.abs(targetX - finalDx);
      const duration = Math.round(85 + Math.min(1, remaining / Math.max(1, s.step)) * 75);
      settlingRef.current = true;
      track.style.transition = `transform ${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      track.style.transform = `translate3d(${targetX}px, 0, 0)`;

      const finish = () => {
        track.removeEventListener('transitionend', finish);
        if (settleTimerRef.current) {
          window.clearTimeout(settleTimerRef.current);
          settleTimerRef.current = null;
        }
        if (shouldCommit && targetTab) {
          ctx.navigateTab(targetTab);
        } else {
          resetTrack();
        }
      };

      if (shouldCommit && targetTab) {
        setPendingTab(targetTab);
        haptics.tap();
      }
      track.addEventListener('transitionend', finish, { once: true });
      settleTimerRef.current = window.setTimeout(finish, duration + 30);
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [hydrated]);

  const showToast = (msg: string, action?: { label: string; run: () => void }) => {
    setToast(msg);
    setToastAction(action ?? null);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    // Actionable toasts (Undo) stay up a little longer
    toastTimerRef.current = window.setTimeout(() => setToast(null), action ? 4200 : 2200);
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

  /** Swipe-right quick log: last/default portion at the hour being logged, with Undo */
  const quickLogFood = async (food: FoodItem, portion: LastPortion) => {
    const slot = currentTimeSlot();
    const entry = buildLogEntry(food, portion, {
      date: selectedDate,
      hour: logHour ?? slot.hour,
      minute: logHour !== undefined && logHour !== slot.hour ? 0 : slot.minute,
    });
    await addFoodLog(entry);
    await cacheFood(food);
    await rememberPortion(food.id, portion);
    showToast(`Logged ${food.name} · ${portion.label}`, {
      label: 'Undo',
      run: () => void deleteFoodLog(entry.id),
    });
  };

  const handlePlusAction = (action: PlusButtonAction) => {
    if (action === 'log_food') {
      setSelectedFood(null);
      setPortionReturnToSearch(false);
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
    // Scanners can report the same code several times before the sheet closes
    if (barcodeBusyRef.current === code) return;
    barcodeBusyRef.current = code;
    setBarcodeOpen(false);
    showToast(`Looking up ${code}...`);
    try {
      const { lookupBarcodeUnified } = await import('@/providers/registry');
      const result = await lookupBarcodeUnified(code, { customFoods, recipes, cachedFoods });
      if (result.status === 'found' && result.food) {
        // Persist remote hits so the next scan of this product is instant and offline
        await cacheFood(result.food);
        setPortionReturnToSearch(searchOpen);
        setSelectedFood(result.food);
        setToast(null);
      } else if (result.status === 'invalid') {
        showToast('That is not a valid barcode');
      } else {
        // Unknown or partial product: create it once (label scan pre-fills the values)
        // and it stays bound to this barcode locally.
        openNewFood(
          result.barcode,
          result.food
            ? { name: result.food.name, nameHe: result.food.nameHe, brand: result.food.brand }
            : null
        );
        showToast(
          result.status === 'offline'
            ? `Offline · ${code} isn't saved on this device yet`
            : result.status === 'incomplete'
              ? `${code} has no nutrition data yet`
              : `Barcode ${code} not found`
        );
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

  if (!readyToRender) {
    return (
      <div className="min-h-dvh bg-[#161A25] bg-[radial-gradient(110%_380px_at_50%_0%,rgba(124,108,246,0.09),transparent_72%)]" />
    );
  }

  return (
    <MobilePreviewFrame>
      <div className="min-h-dvh bg-[#161A25] bg-[radial-gradient(110%_380px_at_50%_0%,rgba(124,108,246,0.09),transparent_72%)] text-zinc-100">
        <DateHeader
          activeTab={pendingTab ?? activeTab}
          editingGrid={editingGrid}
          onToggleEditGrid={() => setEditingGrid((v) => !v)}
          onEditLogNutrients={() => setLogNutrientsOpen(true)}
        />

        <main
          ref={mainRef}
          className="relative mx-auto min-h-[calc(100dvh-140px)] max-w-2xl overflow-x-clip px-3.5 pt-3.5 pb-28"
        >
          <div ref={trackRef} className="relative will-change-transform">
            {prewarmReady && prevTab && (
              <div
                key={prevTab}
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-[calc(100%+48px)] w-full overflow-x-clip"
                style={{ contain: 'layout style', transform: 'translateZ(0)' }}
              >
                <Suspense fallback={null}>{renderTab(prevTab)}</Suspense>
              </div>
            )}

            <div key={activeTab} className="w-full">
              <Suspense fallback={null}>{renderTab(activeTab)}</Suspense>
            </div>

            {prewarmReady && nextTab && (
              <div
                key={nextTab}
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-[calc(100%+48px)] w-full overflow-x-clip"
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

        {/* Click-to-dismiss Global Toast */}
        {toast && (
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              toastAction?.run();
              setToast(null);
            }}
            className="glass-floating animate-popover-in fixed bottom-24 left-1/2 z-[80] flex max-w-[88vw] -translate-x-1/2 items-center gap-2.5 rounded-full px-4 py-2 text-xs font-medium text-zinc-100 active:scale-95"
          >
            <span dir="auto" className="truncate">
              {toast}
            </span>
            {toastAction && (
              <span className="shrink-0 font-semibold text-[#C4B5FD]">{toastAction.label}</span>
            )}
          </button>
        )}

        {/* Bottom Sheets (code-split & deferred until after first Home paint, unless already open e.g. via shortcut) */}
        <Suspense fallback={null}>
        {(prewarmReady || searchOpen) && (
          <FoodSearchSheet
            open={searchOpen}
            defaultHour={logHour}
            resetKey={searchResetKey}
            onClose={() => {
              setSearchOpen(false);
              setSearchResetKey((k) => k + 1);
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
            onQuickLog={(food, portion) => void quickLogFood(food, portion)}
            onEditFood={openEditFood}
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
              showToast('Logged');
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
              setSearchOpen(false);
              setSearchResetKey((k) => k + 1);
              showToast('Logged');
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
                setSearchOpen(false);
                setSearchResetKey((k) => k + 1);
              }
              showToast(`Saved ${food.name}`);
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

        {(prewarmReady || targetsOpen) && (
          <TargetsSheet open={targetsOpen} onClose={() => setTargetsOpen(false)} />
        )}

        {(prewarmReady || logNutrientsOpen) && (
          <LogNutrientsPickerSheet
            open={logNutrientsOpen}
            onClose={() => setLogNutrientsOpen(false)}
          />
        )}

        {(prewarmReady || quickWeighInOpen) && (
          <EditWeightEntrySheet
            open={quickWeighInOpen}
            entry={null}
            resetKey={weighInResetKey}
            onClose={() => setQuickWeighInOpen(false)}
          />
        )}
        </Suspense>
      </div>
    </MobilePreviewFrame>
  );
}
