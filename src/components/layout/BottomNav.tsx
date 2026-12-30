import { Activity, BookOpen, Clock, LayoutDashboard, Menu, PieChart, Plus } from 'lucide-react';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { DEFAULT_PINNED_TABS, type NavTabId } from '@/types/dashboard';

export type AppTab = NavTabId;

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onQuickAdd: () => void;
}

const TAB_META: Record<NavTabId, { label: string; icon: typeof LayoutDashboard }> = {
  dashboard: { label: 'Home', icon: LayoutDashboard },
  log: { label: 'Log', icon: Clock },
  nutrients: { label: 'Nutrients', icon: PieChart },
  body: { label: 'Body', icon: Activity },
  recipes: { label: 'Recipes', icon: BookOpen },
  settings: { label: 'More', icon: Menu },
};

export function BottomNav({ activeTab, onSelectTab, onQuickAdd }: BottomNavProps) {
  const { profile } = useAppStore();

  // Respect user's exact pinned tab order (ensuring dashboard & settings remain present)
  const base = profile.pinnedNavTabs?.length ? [...profile.pinnedNavTabs] : [...DEFAULT_PINNED_TABS];
  if (!base.includes('dashboard')) base.unshift('dashboard');
  if (!base.includes('settings')) base.push('settings');
  const pinned: NavTabId[] = Array.from(new Set<NavTabId>(base));

  // Split symmetrically around the center + FAB
  const splitIdx = Math.ceil(pinned.length / 2);
  const leftTabs = pinned.slice(0, splitIdx);
  const rightTabs = pinned.slice(splitIdx);

  const renderBtn = (id: NavTabId) => {
    const meta = TAB_META[id];
    const Icon = meta.icon;
    // Highlight "More" if user is viewing an unpinned tab like Recipes
    const isUnpinnedActive = !pinned.includes(activeTab) && id === 'settings';
    const active = activeTab === id || isUnpinnedActive;

    return (
      <button
        key={id}
        type="button"
        onClick={() => {
          haptics.tap();
          onSelectTab(id);
        }}
        className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium active:scale-95 ${
          active ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
        }`}
      >
        <Icon className={`h-[19px] w-[19px] ${active ? 'text-[#9D7BFF]' : ''}`} />
        <span>{meta.label}</span>
      </button>
    );
  };

  return (
    <nav className="fixed right-0 bottom-0 left-0 z-40 border-t border-white/[0.09] bg-[#161820] pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto grid max-w-2xl grid-cols-[1fr_auto_1fr] items-center px-1.5 py-1">
        <div className="flex items-center justify-around">
          {leftTabs.map(renderBtn)}
        </div>

        {/* Always mathematically dead-center regardless of tab count */}
        <div className="px-2">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onQuickAdd();
            }}
            aria-label="Log food"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-[#7C6CF6] to-[#6366F1] text-white shadow-lg shadow-[#7C6CF6]/30 active:scale-90"
          >
            <Plus className="h-5 w-5 stroke-[2.6]" />
          </button>
        </div>

        <div className="flex items-center justify-around">
          {rightTabs.map(renderBtn)}
        </div>
      </div>
    </nav>
  );
}
