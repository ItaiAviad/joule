import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAppStore } from '@/store/useAppStore';
import { lookupBarcodeUnified } from '@/providers/registry';
import { DateHeader } from '@/components/layout/DateHeader';
import { BottomNav, type AppTab } from '@/components/layout/BottomNav';
import { WidgetGrid } from '@/components/dashboard/WidgetGrid';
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

  // Sheets state
  const [searchOpen, setSearchOpen] = useState(false);
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [customFoodOpen, setCustomFoodOpen] = useState(false);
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

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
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
      <DateHeader />

      <main className="mx-auto max-w-lg px-4 pt-4 pb-28">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
          >
            {activeTab === 'dashboard' && (
              <WidgetGrid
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
                  onNavigateTab: setActiveTab,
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
              <SettingsView onOpenOnboarding={() => setOnboardingOpen(true)} />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onQuickAdd={() => {
          setLogHour(undefined);
          setSearchOpen(true);
        }}
      />

      {/* Global Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full border border-white/15 bg-[#12151A] px-4 py-2 text-xs font-medium text-zinc-100 shadow-xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modals & Spring Bottom Sheets */}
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
