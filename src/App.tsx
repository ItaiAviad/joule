import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAppStore } from '@/store/useAppStore';
import { haptics } from '@/core/haptics';
import { DEFAULT_PINNED_TABS } from '@/types/dashboard';
import { lookupBarcodeUnified } from '@/providers/registry';
import { DateHeader } from '@/components/layout/DateHeader';
import { BottomNav, type AppTab } from '@/components/layout/BottomNav';
import { WidgetGrid } from '@/components/dashboard/WidgetGrid';
import { NutrientsView } from '@/components/dashboard/NutrientsView';
import { HourlyTimeline } from '@/components/log/HourlyTimeline';
import { FoodSearchSheet } from '@/components/food/FoodSearchSheet';
import { BarcodeScannerSheet } from '@/components/food/BarcodeScannerSheet';
import { PortionPickerSheet } from '@/components/food/PortionPickerSheet';
import { CustomFoodSheet } from '@/components/food/CustomFoodSheet';
import { QuickAddSheet } from '@/components/log/QuickAddSheet';
import { RecipesView } from '@/components/recipes/RecipesView';
import { BodyView } from '@/components/body/BodyView';
import { SettingsView, type SettingsSection } from '@/components/settings/SettingsView';
import { OnboardingModal } from '@/components/onboarding/OnboardingModal';
import { MobilePreviewFrame } from '@/components/ui/MobilePreviewFrame';
import type { TrackableNutrientKey } from '@/core/nutrientsCatalog';
import type { FoodItem } from '@/types/nutrition';

export function App() {
  const { hydrated, hydrate, profile, customFoods, recipes, cachedFoods, cacheFood } = useAppStore();
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [slideDir, setSlideDir] = useState<'none' | 'left' | 'right'>('none');
  const [editingGrid, setEditingGrid] = useState(false);
  const [editingNav, setEditingNav] = useState(false);
  const swipeStart = useRef<{ x: number; y: number; ignored: boolean } | null>(null);

  const orderedTabs = useMemo<AppTab[]>(() => {
    const base = profile.pinnedNavTabs?.length ? [...profile.pinnedNavTabs] : [...DEFAULT_PINNED_TABS];
    if (!base.includes('dashboard')) base.unshift('dashboard');
    if (!base.includes('settings')) base.push('settings');
    return Array.from(new Set<AppTab>(base));
  }, [profile.pinnedNavTabs]);

  // Sheets state
  const [searchOpen, setSearchOpen] = useState(false);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [customFoodOpen, setCustomFoodOpen] = useState(false);
  const [customFoodBarcode, setCustomFoodBarcode] = useState('');
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [logHour, setLogHour] = useState<number | undefined>(undefined);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('root');
  const [focusNutrient, setFocusNutrient] = useState<TrackableNutrientKey | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (hydrated && !profile.onboardingDismissed) {
      setOnboardingOpen(true);
    }
  }, [hydrated, profile.onboardingDismissed]);

  const navigateTab = (tab: AppTab, dir: 'none' | 'left' | 'right' = 'none') => {
    setEditingGrid(false);
    setEditingNav(false);
    setSettingsSection('root');
    if (tab !== 'nutrients') setFocusNutrient(null);
    setSlideDir(dir);
    setActiveTab(tab);
  };

  const anySheetOpen =
    searchOpen || barcodeOpen || quickAddOpen || customFoodOpen || Boolean(selectedFood) || onboardingOpen;

  const startSwipe = (x: number, y: number, target: EventTarget | null) => {
    if (editingGrid || editingNav || anySheetOpen) return;
    const el = target as HTMLElement | null;
    const ignored = Boolean(
      el?.closest('input, textarea, select, button, [data-no-tab-swipe="true"], .no-scrollbar')
    );
    swipeStart.current = { x, y, ignored };
  };

  const endSwipe = (x: number, y: number) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start || start.ignored || editingGrid || anySheetOpen) return;
    const dx = x - start.x;
    const dy = y - start.y;
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.5) return;

    const idx = orderedTabs.indexOf(activeTab);
    if (idx === -1) return;
    if (dx < 0 && idx < orderedTabs.length - 1) {
      haptics.tap();
      navigateTab(orderedTabs[idx + 1]!, 'left');
    } else if (dx > 0 && idx > 0) {
      haptics.tap();
      navigateTab(orderedTabs[idx - 1]!, 'right');
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  const handleBarcodeDetected = async (code: string) => {
    setBarcodeOpen(false);
    showToast(`Looking up ${code}...`);
    const found = await lookupBarcodeUnified(code, { customFoods, recipes, cachedFoods });
    if (found) {
      await cacheFood(found);
      setSelectedFood(found);
      setToast(null);
    } else {
      setCustomFoodBarcode(code);
      setCustomFoodOpen(true);
      showToast(`Barcode ${code} not found — add it once as a custom food`);
    }
  };

  if (!hydrated) {
    return (
      <div className="flex h-dvh items-center justify-center bg-[#0D0F15] text-xs text-zinc-400">
        Loading Joule...
      </div>
    );
  }

  return (
    <MobilePreviewFrame>
      <div className="min-h-dvh bg-[#0D0F15] text-zinc-100">
        <DateHeader
          activeTab={activeTab}
          editingGrid={editingGrid}
          onToggleEditGrid={() => setEditingGrid((v) => !v)}
        />

        <main
          onPointerDown={(e) => {
            if (e.isPrimary) startSwipe(e.clientX, e.clientY, e.target);
          }}
          onPointerUp={(e) => {
            if (e.isPrimary) endSwipe(e.clientX, e.clientY);
          }}
          className="mx-auto min-h-[calc(100dvh-140px)] max-w-2xl px-3.5 pt-3.5 pb-28"
        >
          <div
            key={activeTab}
            className={
              slideDir === 'left'
                ? 'animate-[slideFromRight_70ms_ease-out]'
                : slideDir === 'right'
                  ? 'animate-[slideFromLeft_70ms_ease-out]'
                  : ''
            }
          >
            {activeTab === 'dashboard' && (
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
                  onOpenNutrients: (key) => {
                    setFocusNutrient(key ?? null);
                    navigateTab('nutrients');
                  },
                  onNavigateTab: navigateTab,
                }}
              />
            )}

            {activeTab === 'nutrients' && (
              <NutrientsView
                focusNutrient={focusNutrient}
                onBack={() => navigateTab('dashboard')}
                onEditTargets={() => {
                  navigateTab('settings');
                  setSettingsSection('targets');
                }}
              />
            )}

            {activeTab === 'log' && (
              <HourlyTimeline
                onAddAtHour={(h) => {
                  setLogHour(h);
                  setSearchOpen(true);
                }}
              />
            )}

            {activeTab === 'recipes' && (
              <RecipesView
                onLogRecipe={(food) => {
                  setLogHour(undefined);
                  setSelectedFood(food);
                }}
              />
            )}

            {activeTab === 'body' && <BodyView />}

            {activeTab === 'settings' && (
              <SettingsView
                initialSection={settingsSection}
                onOpenOnboarding={() => setOnboardingOpen(true)}
                onNavigateTab={navigateTab}
                onStartEditGrid={() => {
                  setEditingNav(false);
                  setActiveTab('dashboard');
                  setEditingGrid(true);
                }}
                onStartEditNav={() => {
                  setEditingGrid(false);
                  setEditingNav(true);
                }}
              />
            )}
          </div>
        </main>

        <BottomNav
          activeTab={activeTab}
          editing={editingNav}
          onSelectTab={navigateTab}
          onDoneEditing={() => setEditingNav(false)}
          onQuickAdd={() => {
            setLogHour(undefined);
            setSearchOpen(true);
          }}
        />

        {/* Global Toast */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.12 }}
              className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full border border-white/15 bg-[#17191F] px-4 py-2 text-xs font-medium text-zinc-100 shadow-xl"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom Sheets */}
        <FoodSearchSheet
          open={searchOpen}
          defaultHour={logHour}
          onClose={() => setSearchOpen(false)}
          onSelectFood={(food) => {
            setSearchOpen(false);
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
          onClose={() => setSelectedFood(null)}
          onLogged={() => {
            setSelectedFood(null);
            showToast('Logged to timeline');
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
            setSelectedFood(food);
          }}
        />

        <OnboardingModal
          open={onboardingOpen}
          onClose={() => setOnboardingOpen(false)}
        />
      </div>
    </MobilePreviewFrame>
  );
}
