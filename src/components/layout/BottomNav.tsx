import { Activity, BookOpen, Clock, LayoutDashboard, Plus, Settings } from 'lucide-react';
import { haptics } from '@/core/haptics';

export type AppTab = 'dashboard' | 'log' | 'recipes' | 'body' | 'settings';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onQuickAdd: () => void;
}

const LEFT_TABS: { id: AppTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
  { id: 'log', label: 'Log', icon: Clock },
];

const RIGHT_TABS: { id: AppTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'recipes', label: 'Recipes', icon: BookOpen },
  { id: 'body', label: 'Body', icon: Activity },
  { id: 'settings', label: 'More', icon: Settings },
];

export function BottomNav({ activeTab, onSelectTab, onQuickAdd }: BottomNavProps) {
  const renderBtn = (item: { id: AppTab; label: string; icon: typeof LayoutDashboard }) => {
    const Icon = item.icon;
    const active = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          haptics.tap();
          onSelectTab(item.id);
        }}
        className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium transition active:scale-95 ${
          active ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
        }`}
      >
        <Icon className={`h-5 w-5 ${active ? 'text-emerald-400' : ''}`} />
        <span>{item.label}</span>
      </button>
    );
  };

  return (
    <nav className="fixed right-0 bottom-0 left-0 z-40 border-t border-white/[0.08] bg-black/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg">
      <div className="mx-auto flex max-w-lg items-center px-2 py-1">
        {LEFT_TABS.map(renderBtn)}

        {/* Center primary Quick-Log FAB */}
        <div className="flex flex-1 justify-center">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onQuickAdd();
            }}
            aria-label="Log food"
            className="flex h-12 w-12 -translate-y-1.5 items-center justify-center rounded-2xl bg-emerald-500 text-black shadow-lg shadow-emerald-500/20 transition active:scale-90 hover:bg-emerald-400"
          >
            <Plus className="h-6 w-6 stroke-[2.5]" />
          </button>
        </div>

        {RIGHT_TABS.map(renderBtn)}
      </div>
    </nav>
  );
}
