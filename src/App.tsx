import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { APP_CONFIG } from '@/config/app';
import { useAppStore } from '@/store/useAppStore';
import { lookupBarcodeUnified } from '@/providers/registry';
import { DateHeader } from '@/components/layout/DateHeader';
import { BottomNav, type AppTab } from '@/components/layout/BottomNav';
import { WidgetGrid } from '@/components/dashboard/WidgetGrid';
import { NutrientsSheet } from '@/components/dashboard/NutrientsSheet';
import { HourlyTimeline } from '@/components/log/HourlyTimeline';
import { FoodSearchSheet } from '@/components/food/FoodSearchSheet';
import { BarcodeScannerSheet } from '@/components/food/BarcodeScannerSheet';
import { PortionPickerSheet } from '@/components/food/PortionPickerSheet';
import { CustomFoodSheet } from '@/components/food/CustomFoodSheet';
import { QuickAddSheet } from '@/components/log/QuickAddSheet';
import { RecipesView } from '@/components/recipes/RecipesView';
import { BodyView } from '@/components/body/BodyView';
import { SettingsView } from '@/components/settings/SettingsView';
import { OnboardingModal } from '@/components/onboarding/OnboardingModal';
import { MobilePreviewFrame } from '@/components/ui/MobilePreviewFrame';
import type { FoodItem } from '@/types/nutrition';

export function App() {
  const { hydrated, hydrate, profile, customFoods, recipes, cachedFoods, cacheFood } = useAppStore();
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [editingGrid, setEditingGrid] = useState(false);

  // Sheets state
  const [searchOpen, setSearchOpen] = useState(false);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [customFoodOpen, setCustomFoodOpen] = useState(false);
  const [nutrientsOpen, setNutrientsOpen] = useState(false);
  const [customFoodBarcode, setCustomFoodBarcode] = useState('');
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [logHour, setLogHour] = useState<number | undefined>(undefined);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (hydrated && !profile.onboardingDismissed) {
      setOnboardingOpen(true);
    }
  }, [hydrated, profile.onboardingDismissed]);

  const navigateTab = (tab: AppTab) => {
    setEditingGrid(false);
    setActiveTab(tab);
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
      <div className="flex h-dvh items-center justify-center bg-black text-xs text-zinc-500">
        Loading Joule...
      </div>
    );
  }

  return (
    <MobilePreviewFrame>
      <div className="min-h-dvh bg-black text-zinc-100">
        <DateHeader
          activeTab={activeTab}
          editingGrid={editingGrid}
          onToggleEditGrid={() => setEditingGrid((v) => !v)}
        />

        <main className="mx-auto max-w-2xl px-3.5 pt-3.5 pb-28">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={APP_CONFIG.motion.tabTransition}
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
                  onOpenNutrients: () => setNutrientsOpen(true),
                  onNavigateTab: navigateTab,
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
                onOpenOnboarding={() => setOnboardingOpen(true)}
                onNavigateTab={navigateTab}
                onStartEditGrid={() => {
                  setActiveTab('dashboard');
                  setEditingGrid(true);
                }}
              />
            )}
          </motion.div>
        </main>

        <BottomNav
          activeTab={activeTab}
          onSelectTab={navigateTab}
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

        {/* Spring Bottom Sheets */}
        <NutrientsSheet
          open={nutrientsOpen}
          onClose={() => setNutrientsOpen(false)}
          onLogFood={() => {
            setLogHour(undefined);
            setSearchOpen(true);
          }}
          onEditTargets={() => navigateTab('settings')}
        />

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
          onCreated={(food) => {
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
