import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Calendar,
  ChevronRight,
  Clock,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Navigation,
  PieChart,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import {
  buildFoodLogsCsv,
  buildLlmMarkdownExport,
  downloadTextFile,
  parseImportPayload,
} from '@/storage/exportImport';
import { toDateKey } from '@/core/dates';
import { buildFoodsDatabase, isFoodsDatabaseFile, parseFoodsDatabase } from '@/core/foodDb';
import { COLLECTED_FOODS } from '@/data/collectedFoods';
import { haptics } from '@/core/haptics';
import { useBackHandler } from '@/hooks/useBackHandler';
import { useAppStore, useStorePick } from '@/store/useAppStore';
import { SettingsRow } from '@/components/settings/SettingsRow';
import { FloatingSelect } from '@/components/ui/FloatingSelect';
import { DEFAULT_PLUS_ACTIONS, type PlusButtonAction } from '@/types/biometric';
import { resolveNavTabs, type NavTabId } from '@/types/dashboard';

export type SettingsSection = 'root' | 'data' | 'plus';

const PLUS_ACTION_OPTIONS: { value: PlusButtonAction; label: string }[] = [
  { value: 'log_food', label: 'Add Food' },
  { value: 'weigh_in', label: 'Weigh-in' },
  { value: 'quick_add', label: 'Quick Add' },
  { value: 'barcode', label: 'Scan Barcode' },
  { value: 'none', label: 'Off' },
];

interface SettingsViewProps {
  /** Whether this tab is on screen; system back leaves a sub-page only then */
  active: boolean;
  initialSection?: SettingsSection;
  resetKey?: number;
  onNavigateTab: (tab: NavTabId) => void;
  onStartEditNav: () => void;
}

export function SettingsView({
  active,
  initialSection = 'root',
  resetKey = 0,
  onNavigateTab,
  onStartEditNav,
}: SettingsViewProps) {
  const {
    profile,
    recipes,
    updateProfile,
    exportBackup,
    importBackup,
    importFoods,
    resetAllData,
  } = useStorePick('profile', 'recipes', 'updateProfile', 'exportBackup', 'importBackup', 'importFoods', 'resetAllData');

  const [section, setSection] = useState<SettingsSection>(initialSection);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const rootScrollRef = useRef(0);
  const prevSectionRef = useRef<SettingsSection>(initialSection);

  const getScrollParent = () =>
    (rootRef.current?.closest('.overflow-y-auto, [data-scroll-container]') as HTMLElement | null) ??
    null;

  const openSubSection = (next: SettingsSection) => {
    const sp = getScrollParent();
    rootScrollRef.current = sp ? sp.scrollTop : window.scrollY;
    setSection(next);
  };

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection, resetKey]);
  useBackHandler(active && section !== 'root', () => setSection('root'));

  // Subpages always start at top; returning to Settings root restores where you were scrolled
  useEffect(() => {
    const prev = prevSectionRef.current;
    prevSectionRef.current = section;
    const sp = getScrollParent();

    if (section !== 'root') {
      if (sp) sp.scrollTop = 0;
      else window.scrollTo(0, 0);
      return;
    }

    if (prev !== 'root') {
      const targetY = rootScrollRef.current;
      requestAnimationFrame(() => {
        const container = getScrollParent();
        if (container) container.scrollTop = targetY;
        else window.scrollTo(0, targetY);
      });
    }
  }, [section]);
  const [weekPickerOpen, setWeekPickerOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const pinnedTabs = resolveNavTabs(profile.pinnedNavTabs);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 2600);
  };

  const handleExportJson = async () => {
    haptics.tap();
    const data = await exportBackup();
    downloadTextFile(
      `joule-backup-${toDateKey()}.json`,
      JSON.stringify(data, null, 2),
      'application/json'
    );
    flash('Exported');
  };

  const handleExportMarkdown = async () => {
    haptics.tap();
    const data = await exportBackup();
    downloadTextFile(
      `joule-report-${toDateKey()}.md`,
      buildLlmMarkdownExport(data),
      'text/markdown'
    );
    flash('Exported');
  };

  const handleExportCsv = async () => {
    haptics.tap();
    const data = await exportBackup();
    downloadTextFile(`joule-food-logs-${toDateKey()}.csv`, buildFoodLogsCsv(data), 'text/csv');
    flash('Exported');
  };

  // Foods-only export: custom foods + collected lookups merged over the foods already
  // bundled in this build, ready to replace src/data/collectedFoods.json in the repo.
  const handleExportFoods = async () => {
    haptics.tap();
    const { customFoods, cachedFoods } = useAppStore.getState();
    const file = buildFoodsDatabase({
      appName: APP_CONFIG.name,
      customFoods,
      cachedFoods,
      bundledFoods: COLLECTED_FOODS,
    });
    downloadTextFile('collectedFoods.json', JSON.stringify(file, null, 2) + '\n', 'application/json');
    flash(`Exported ${file.foods.length} foods`);
  };

  const exports = [
    { icon: FileJson, color: 'text-[#5B8DEF]', label: 'Export Full Backup (JSON)', run: handleExportJson },
    { icon: FileText, color: 'text-violet-400', label: 'Export LLM / Human Report (Markdown)', run: handleExportMarkdown },
    { icon: FileSpreadsheet, color: 'text-emerald-400', label: 'Export Food Logs (CSV)', run: handleExportCsv },
    {
      icon: Database,
      color: 'text-amber-300',
      label: 'Export Foods Database (JSON)',
      hint: 'Foods only · no logs, weight or profile',
      run: handleExportFoods,
    },
  ];

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (isFoodsDatabaseFile(parsed)) {
        // A foods database merges into the local foods; nothing else is touched
        const added = await importFoods(parseFoodsDatabase(parsed));
        haptics.success();
        flash(added > 0 ? `Added ${added} foods` : 'No new foods');
        return;
      }
      await importBackup(parseImportPayload(text));
      haptics.success();
      flash('Backup restored');
    } catch {
      flash('Import failed');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const subHeader = (title: string, subtitle?: string) => (
    <div className="px-0.5 pb-1">
      <h2 className="text-sm font-semibold text-white">{title}</h2>
      {subtitle && <p className="text-[0.76rem] text-zinc-500">{subtitle}</p>}
    </div>
  );

  const plusActions = profile.plusActions ?? DEFAULT_PLUS_ACTIONS;
  const actionLabel = (a: PlusButtonAction) =>
    PLUS_ACTION_OPTIONS.find((o) => o.value === a)?.label ?? 'Off';

  // --- SUB-SECTIONS ---
  if (section === 'plus') {
    return (
      <div ref={rootRef} className="space-y-4">
        {subHeader('Center + Button')}
        <div className="surface-card space-y-3 rounded-2xl p-4">
          <FloatingSelect
            label="Tap"
            value={plusActions.tap}
            options={PLUS_ACTION_OPTIONS}
            onChange={(v) => void updateProfile({ plusActions: { ...plusActions, tap: v } })}
          />
          <FloatingSelect
            label="Swipe Up"
            value={plusActions.swipeUp}
            options={PLUS_ACTION_OPTIONS}
            onChange={(v) => void updateProfile({ plusActions: { ...plusActions, swipeUp: v } })}
          />
          <FloatingSelect
            label="Long Press"
            value={plusActions.longPress}
            options={PLUS_ACTION_OPTIONS}
            onChange={(v) => void updateProfile({ plusActions: { ...plusActions, longPress: v } })}
          />
        </div>
      </div>
    );
  }

  if (section === 'data') {
    return (
      <div ref={rootRef} className="space-y-4">
        {subHeader('Data')}
        {statusMsg && (
          <div className="glass-tile-sky rounded-xl px-3 py-2 text-center text-xs text-zinc-100">
            {statusMsg}
          </div>
        )}
        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          {exports.map(({ icon: Icon, color, label, hint, run }) => (
            <button
              key={label}
              type="button"
              onClick={() => void run()}
              className="flex w-full items-center justify-between px-4 py-3.5 text-left text-xs font-medium text-zinc-200 hover:bg-white/[0.02]"
            >
              <span className="flex items-center gap-2.5">
                <Icon className={`h-4 w-4 ${color}`} />
                <span>
                  {label}
                  {hint && <span className="mt-0.5 block text-[0.7rem] font-normal text-zinc-500">{hint}</span>}
                </span>
              </span>
              <Download className="h-4 w-4 text-zinc-500" />
            </button>
          ))}
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left text-xs font-semibold text-white hover:bg-white/[0.02]"
          >
            <span className="flex items-center gap-2.5">
              <Upload className="h-4 w-4 text-sky-400" />
              Import Backup or Foods Database
            </span>
            <ChevronRight className="h-4 w-4 text-zinc-500" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            if (window.confirm('Delete all local data? Export a JSON backup first.')) {
              haptics.delete();
              void resetAllData();
              flash('Data cleared');
            }
          }}
          className="glass-btn-rose flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-xs font-medium text-rose-300 active:scale-[0.99]"
        >
          <Trash2 className="h-4 w-4" />
          <span>Reset Local Data</span>
        </button>
      </div>
    );
  }

  // --- ROOT CATEGORIZED HUB ---
  return (
    <div ref={rootRef} className="space-y-5">
      {/* Section 1: Library */}
      <div className="space-y-1.5">
        <div className="px-1 section-label">
          Library
        </div>
        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          <SettingsRow
            icon={BookOpen}
            title="Recipes"
            subtitle="Saved recipes"
            badge={`${recipes.length}`}
            onClick={() => onNavigateTab('recipes')}
          />
          {!pinnedTabs.includes('nutrients') && (
            <SettingsRow
              icon={PieChart}
              title="Nutrition"
              subtitle="Macros, nutrients, targets"
              onClick={() => onNavigateTab('nutrients')}
            />
          )}
          {!pinnedTabs.includes('body') && (
            <SettingsRow
              icon={Activity}
              title="Body"
              subtitle="Weight and expenditure"
              onClick={() => onNavigateTab('body')}
            />
          )}
          {!pinnedTabs.includes('log') && (
            <SettingsRow
              icon={Clock}
              title="Log"
              subtitle="Hourly food log"
              onClick={() => onNavigateTab('log')}
            />
          )}
        </div>
      </div>

      {/* Section 2: General */}
      <div className="space-y-1.5">
        <div className="px-1 section-label">
          General
        </div>
        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          <SettingsRow
            icon={Navigation}
            title="Navigation"
            subtitle="The first tab opens at start"
            onClick={onStartEditNav}
          />
          <SettingsRow
            icon={Plus}
            title="Center + Button"
            subtitle={`Tap: ${actionLabel(plusActions.tap)} · Up: ${actionLabel(plusActions.swipeUp)}`}
            onClick={() => openSubSection('plus')}
          />
          <div>
            <SettingsRow
              icon={Calendar}
              title="Week Starts On"
              subtitle="Calendar start day"
              badge={
                (['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const)[
                  profile.weekStartDay ?? 0
                ]
              }
              onClick={() => setWeekPickerOpen((v) => !v)}
            />
            {weekPickerOpen && (
              <div className="grid grid-cols-7 gap-1 px-4 pb-3">
                {(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const).map((label, idx) => {
                  const day = idx as 0 | 1 | 2 | 3 | 4 | 5 | 6;
                  const active = (profile.weekStartDay ?? 0) === day;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        haptics.tap();
                        void updateProfile({ weekStartDay: day });
                        setWeekPickerOpen(false);
                      }}
                      className={`rounded-xl py-2.5 text-[0.76rem] font-semibold active:scale-95 ${
                        active
                          ? 'glass-pill-violet'
                          : 'glass-btn text-zinc-300 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Section 5: Data */}
      <div className="space-y-1.5">
        <div className="px-1 section-label">
          Data
        </div>
        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          <SettingsRow
            icon={Database}
            title="Backup & Export"
            subtitle="JSON · Markdown · CSV"
            onClick={() => openSubSection('data')}
          />
        </div>
      </div>

      <p className="pb-2 text-center text-[0.7rem] text-zinc-600">
        {APP_CONFIG.name} {APP_CONFIG.version}
      </p>
    </div>
  );
}
