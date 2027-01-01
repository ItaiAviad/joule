import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Copy, Eye, EyeOff, SlidersHorizontal } from 'lucide-react';
import { useAppStore, useStorePick } from '@/store/useAppStore';
import { haptics } from '@/core/haptics';
import { handleBackStack } from '@/core/backStack';
import { currentTimeSlot } from '@/core/dates';
import { afterSheetExit } from '@/core/motion';
import { buildLogEntry, entriesToIngredients } from '@/core/portions';
import { foodOfEntry } from '@/providers/registry';
import { hideToast, showToast, showUndo } from '@/store/useToast';
import { Toast } from '@/components/ui/Toast';
import type { RecipeDraft } from '@/components/recipes/RecipeEditorSheet';
import { resolveNavTabs, startTab } from '@/types/dashboard';
import { pageScroller } from '@/hooks/pageScroller';
import { DateHeader, type HeaderAction } from '@/components/layout/DateHeader';
import { BottomNav, type AppTab } from '@/components/layout/BottomNav';
import { WidgetGrid } from '@/components/dashboard/WidgetGrid';
import { MobilePreviewFrame } from '@/components/ui/MobilePreviewFrame';
import type { SettingsSection } from '@/components/settings/SettingsView';
import type { TrackableNutrientKey } from '@/core/nutrientsCatalog';
import type { PlusButtonAction, WeightEntry } from '@/types/biometric';
import type { FoodItem, FoodLogEntry, LastPortion } from '@/types/nutrition';

const loadNutrientsView = () =>
  import('@/components/dashboard/NutrientsView').then((m) => ({ default: m.NutrientsView }));
const loadHourlyTimeline = () =>
  import('@/components/log/HourlyTimeline').then((m) => ({ default: m.HourlyTimeline }));
const loadCopyDaySheet = () =>
  import('@/components/log/CopyDaySheet').then((m) => ({ default: m.CopyDaySheet }));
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
const loadRecipeEditorSheet = () =>
  import('@/components/recipes/RecipeEditorSheet').then((m) => ({ default: m.RecipeEditorSheet }));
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
const CopyDaySheet = lazy(loadCopyDaySheet);
const LogNutrientsPickerSheet = lazy(loadLogNutrientsPickerSheet);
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
  void loadCopyDaySheet();
}

export function App() {
  // Only what the shell shows: a logged food must not re-render every sheet
  const { hydrated, bootCached, hydrate, profile, updateProfile } = useStorePick(
    'hydrated',
    'bootCached',
    'hydrate',
    'profile',
    'updateProfile'
  );
  const [activeTab, setActiveTab] = useState<AppTab>(() =>
    startTab(resolveNavTabs(useAppStore.getState().profile.pinnedNavTabs))
  );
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
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [logNutrientsOpen, setLogNutrientsOpen] = useState(false);
  const [copyDayOpen, setCopyDayOpen] = useState(false);
  const [quickWeighInOpen, setQuickWeighInOpen] = useState(false);
  const [weighInEntry, setWeighInEntry] = useState<WeightEntry | null>(null);
  const [weighInResetKey, setWeighInResetKey] = useState(0);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('root');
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

  const hideZeroNutrients = profile.hideZeroNutrients !== false;
  const headerActions: Partial<Record<AppTab, HeaderAction[]>> = {
    log: [
      { icon: SlidersHorizontal, label: 'Log preferences', onPress: () => setLogNutrientsOpen(true) },
      { icon: Copy, label: 'Copy from another day', onPress: () => setCopyDayOpen(true) },
    ],
    body: [{ icon: SlidersHorizontal, label: 'Body preferences', onPress: () => setOnboardingOpen(true) }],
    nutrients: [
      { icon: SlidersHorizontal, label: 'Edit targets', onPress: () => setTargetsOpen(true) },
      {
        icon: hideZeroNutrients ? EyeOff : Eye,
        label: 'Hide 0 values',
        active: hideZeroNutrients,
        onPress: () => void updateProfile({ hideZeroNutrients: !hideZeroNutrients }),
      },
    ],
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
    targetsOpen ||
    logNutrientsOpen ||
    copyDayOpen ||
    Boolean(recipeDraft) ||
    quickWeighInOpen;

  // Synchronously reset track transform in the same paint frame when activeTab commits
  useLayoutEffect(() => {
    if (trackRef.current) {
      trackRef.current.style.transition = 'none';
      trackRef.current.style.transform = '';
      swipeContextRef.current.pinTiles(0, null);
      trackRef.current.style.removeProperty('--neighbor-top');
    }
    // Every tab opens at its top; keeping the old offset can land past the end of a shorter page
    pageScroller().scrollTop = 0;
    settlingRef.current = false;
  }, [activeTab]);

  const activeTabIndex = orderedTabs.indexOf(activeTab);
  const prevTab = activeTabIndex > 0 ? orderedTabs[activeTabIndex - 1] : null;
  const nextTab =
    activeTabIndex >= 0 && activeTabIndex < orderedTabs.length - 1
      ? orderedTabs[activeTabIndex + 1]
      : null;

  /**
   * Log and Nutrition show the same calories and macros, so those stay still while the pages
   * slide under them: this page's tiles move against the track, the neighbor's copy is hidden.
   */
  const pinTiles = (x: number, toward: AppTab | null, transition = 'none') => {
    const track = trackRef.current;
    if (!track) return;
    const shared = (tab: AppTab | null) => tab === 'log' || tab === 'nutrients';
    const pinned = x !== 0 && shared(activeTab) && shared(toward) && pageScroller().scrollTop < 4;
    track.querySelectorAll<HTMLElement>('[data-day-tiles]').forEach((el) => {
      const current = el.closest('[data-page]')?.getAttribute('data-page') === activeTab;
      el.style.transition = transition;
      el.style.transform = pinned && current ? `translate3d(${-x}px, 0, 0)` : '';
      el.style.visibility = pinned && !current ? 'hidden' : '';
    });
  };

  /** Slide this page's tiles back with the track after a swipe that did not change the page */
  const releaseTiles = (transition: string) =>
    trackRef.current?.querySelectorAll<HTMLElement>('[data-day-tiles]').forEach((el) => {
      el.style.transition = transition;
      el.style.transform = '';
    });

  const swipeContextRef = useRef({
    pinTiles,
    releaseTiles,
    editingGrid,
    editingNav,
    anySheetOpen,
    prevTab,
    nextTab,
    navigateTab,
  });
  swipeContextRef.current = {
    pinTiles,
    releaseTiles,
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
        swipeContextRef.current.pinTiles(0, null);
        trackRef.current.style.removeProperty('--neighbor-top');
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
          'input, textarea, select, [data-no-tab-swipe="true"], .no-scrollbar:not(#joule-page-scroller), [role="slider"]'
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
      // A food being dragged in the timeline owns this touch
      if (e.defaultPrevented) {
        swipeState.current = null;
        return;
      }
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
          // The neighbor opens at its top, so slide it in from there even when this page is scrolled
          trackRef.current?.style.setProperty('--neighbor-top', `${pageScroller().scrollTop}px`);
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
        const ctx = swipeContextRef.current;
        ctx.pinTiles(clamped, (clamped < 0 ? ctx.nextTab : ctx.prevTab) ?? null);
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
      if (shouldCommit) ctx.pinTiles(targetX, targetTab ?? null, track.style.transition);
      else ctx.releaseTiles(track.style.transition);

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
      return <NutrientsView focusNutrient={focusNutrient} />;
    }
    if (tab === 'log') {
      return (
        <HourlyTimeline
          active={activeTab === 'log'}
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
        initialSection={settingsSection}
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

        {(prewarmReady || targetsOpen) && (
          <TargetsSheet open={targetsOpen} onClose={() => setTargetsOpen(false)} />
        )}

        {(prewarmReady || copyDayOpen) && (
          <CopyDaySheet
            open={copyDayOpen}
            onClose={() => setCopyDayOpen(false)}
          />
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
