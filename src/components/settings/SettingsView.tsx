import { useEffect, useRef, useState } from 'react';
import { Activity, BookOpen, Clock, Database, Navigation } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { useBackHandler } from '@/hooks/useBackHandler';
import { pageScroller } from '@/hooks/pageScroller';
import { useStorePick } from '@/store/useAppStore';
import { resolveNavTabs, type NavTabId } from '@/types/dashboard';
import { DataPage } from './DataPage';
import { SettingsRow } from './SettingsRow';

interface SettingsViewProps {
  /** Whether this tab is on screen; system back leaves the sub-page only then */
  active: boolean;
  /** Changes when the tab is pressed again: back to the first page */
  resetKey: number;
  onNavigateTab: (tab: NavTabId) => void;
  onStartEditNav: () => void;
}

const PAGES = [
  { id: 'log', icon: Clock, title: 'Log', subtitle: 'Foods of the day' },
  { id: 'body', icon: Activity, title: 'Body', subtitle: 'Weight and expenditure' },
  { id: 'recipes', icon: BookOpen, title: 'Recipes', subtitle: 'Saved recipes' },
] as const;

/** The More page: pages that are not in the dock, and the few settings that belong to no page. */
export function SettingsView({ active, resetKey, onNavigateTab, onStartEditNav }: SettingsViewProps) {
  const { profile } = useStorePick('profile');
  const [dataOpen, setDataOpen] = useState(false);
  const scrollRef = useRef(0);

  useEffect(() => setDataOpen(false), [resetKey]);
  const closeData = () => {
    setDataOpen(false);
    requestAnimationFrame(() => (pageScroller().scrollTop = scrollRef.current));
  };
  useBackHandler(active && dataOpen, closeData);

  if (dataOpen) return <DataPage />;

  const docked = resolveNavTabs(profile.pinnedNavTabs);
  const pages = PAGES.filter((p) => !docked.includes(p.id));

  return (
    <div className="space-y-4">
      {pages.length > 0 && (
        <div className="surface-card divide-y divide-white/[0.06] overflow-hidden rounded-2xl">
          {pages.map(({ id, ...row }) => (
            <SettingsRow key={id} {...row} onClick={() => onNavigateTab(id)} />
          ))}
        </div>
      )}

      <div className="surface-card divide-y divide-white/[0.06] overflow-hidden rounded-2xl">
        <SettingsRow
          icon={Navigation}
          title="Navigation"
          subtitle="Tabs and + button"
          onClick={onStartEditNav}
        />
        <SettingsRow
          icon={Database}
          title="Backup and export"
          subtitle="Save or restore your data"
          onClick={() => {
            scrollRef.current = pageScroller().scrollTop;
            pageScroller().scrollTop = 0;
            setDataOpen(true);
          }}
        />
      </div>

      <p className="pb-2 text-center text-[0.7rem] text-zinc-600">
        {APP_CONFIG.name} {APP_CONFIG.version}
      </p>
    </div>
  );
}
