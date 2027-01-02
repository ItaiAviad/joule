import { useEffect, useRef, useState } from 'react';
import { Activity, BookOpen, Clock, Database, Navigation, ShieldCheck } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { useBackHandler } from '@/hooks/useBackHandler';
import { pageScroller } from '@/hooks/pageScroller';
import { useStorePick } from '@/store/useAppStore';
import { resolveNavTabs, type NavTabId } from '@/types/navigation';
import { DataPage } from './DataPage';
import { FastStartRow } from './FastStartRow';
import { SettingsRow } from './SettingsRow';

interface SettingsViewProps {
  /** Whether this tab is on screen; system back leaves the sub-page only then */
  active: boolean;
  /** Changes when the tab is pressed again: back to the first page */
  resetKey: number;
  onNavigateTab: (tab: NavTabId) => void;
  /** Opens the dock editor, or closes it again */
  onEditNav: () => void;
}

const { accents } = APP_CONFIG.theme;
const PAGES = [
  { id: 'log', icon: Clock, color: accents.calories, title: 'Log', subtitle: 'Foods of the day' },
  { id: 'body', icon: Activity, color: accents.weightTrend, title: 'Body', subtitle: 'Weight and expenditure' },
  { id: 'recipes', icon: BookOpen, color: accents.fat, title: 'Recipes', subtitle: 'Saved recipes' },
] as const;

/** The More page: pages that are not in the dock, and the few settings that belong to no page. */
export function SettingsView({ active, resetKey, onNavigateTab, onEditNav }: SettingsViewProps) {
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
          color={accents.weightTrend}
          title="Navigation"
          subtitle="Tabs and + button"
          onClick={onEditNav}
        />
        <SettingsRow
          icon={Database}
          color={accents.carbs}
          title="Backup and export"
          subtitle="Save or restore your data"
          onClick={() => {
            scrollRef.current = pageScroller().scrollTop;
            pageScroller().scrollTop = 0;
            setDataOpen(true);
          }}
        />
        <FastStartRow />
        <SettingsRow
          icon={ShieldCheck}
          color={accents.protein}
          title="Privacy and sources"
          subtitle="No account · No tracking"
          onClick={() => window.open(APP_CONFIG.privacyUrl, '_blank')}
        />
      </div>

      <p className="pb-2 text-center text-[0.7rem] text-zinc-600">
        {APP_CONFIG.name} {APP_CONFIG.version}
      </p>
    </div>
  );
}
