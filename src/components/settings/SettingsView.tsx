import { useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Clock,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  LayoutGrid,
  Navigation,
  PieChart,
  RotateCcw,
  Sliders,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import {
  buildFoodLogsCsv,
  buildLlmMarkdownExport,
  downloadTextFile,
  parseImportPayload,
} from '@/storage/exportImport';
import { toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import { DEFAULT_PINNED_TABS, type NavTabId } from '@/types/dashboard';

type SettingsSection = 'root' | 'targets' | 'navigation' | 'presets' | 'data';

interface SettingsViewProps {
  onOpenOnboarding: () => void;
  onNavigateTab: (tab: NavTabId) => void;
  onStartEditGrid: () => void;
}

const OPTIONAL_NAV_TABS: { id: NavTabId; label: string; desc: string; icon: typeof Clock }[] = [
  { id: 'log', label: 'Log', desc: 'Hourly food log', icon: Clock },
  { id: 'nutrients', label: 'Nutrients', desc: 'Macros and micronutrients', icon: PieChart },
  { id: 'body', label: 'Body', desc: 'Weight and expenditure', icon: Activity },
  { id: 'recipes', label: 'Recipes', desc: 'Saved recipes', icon: BookOpen },
];

export function SettingsView({
  onOpenOnboarding,
  onNavigateTab,
  onStartEditGrid,
}: SettingsViewProps) {
  const {
    targets,
    profile,
    recipes,
    updateTargets,
    updateProfile,
    exportBackup,
    importBackup,
    resetAllData,
  } = useAppStore();

  const [section, setSection] = useState<SettingsSection>('root');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [presetsText, setPresetsText] = useState(
    (profile.customGramPresets ?? APP_CONFIG.defaults.gramPresets).join(', ')
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const pinnedTabs: NavTabId[] = profile.pinnedNavTabs?.length
    ? profile.pinnedNavTabs
    : DEFAULT_PINNED_TABS;

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 2600);
  };

  const togglePinnedTab = async (tabId: NavTabId) => {
    haptics.tap();
    const isPinned = pinnedTabs.includes(tabId);
    const next: NavTabId[] = isPinned
      ? pinnedTabs.filter((t) => t !== tabId)
      : [...pinnedTabs.filter((t) => t !== 'settings'), tabId, 'settings'];
    await updateProfile({ pinnedNavTabs: next });
  };

  const handleExportJson = async () => {
    haptics.tap();
    const data = await exportBackup();
    downloadTextFile(
      `joule-backup-${toDateKey()}.json`,
      JSON.stringify(data, null, 2),
      'application/json'
    );
    flash('Exported full JSON backup');
  };

  const handleExportMarkdown = async () => {
    haptics.tap();
    const data = await exportBackup();
    downloadTextFile(
      `joule-report-${toDateKey()}.md`,
      buildLlmMarkdownExport(data),
      'text/markdown'
    );
    flash('Exported LLM / human Markdown report');
  };

  const handleExportCsv = async () => {
    haptics.tap();
    const data = await exportBackup();
    downloadTextFile(`joule-food-logs-${toDateKey()}.csv`, buildFoodLogsCsv(data), 'text/csv');
    flash('Exported CSV');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importBackup(parseImportPayload(text));
      haptics.success();
      flash('Backup restored');
    } catch (err) {
      flash(`Import failed: ${err instanceof Error ? err.message : 'Invalid file'}`);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const saveGramPresets = async () => {
    const nums = presetsText
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0 && n <= 2000);
    if (nums.length === 0) return;
    haptics.success();
    await updateProfile({ customGramPresets: nums });
    flash('Saved gram presets');
  };

  const subHeader = (title: string, subtitle?: string) => (
    <div className="flex items-center gap-2.5 pb-1">
      <button
        type="button"
        onClick={() => {
          haptics.tap();
          setSection('root');
        }}
        className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-[#111216] text-zinc-300 transition duration-100 active:scale-95 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
      </button>
      <div>
        <h2 className="text-sm font-semibold text-white">{title}</h2>
        {subtitle && <p className="text-[11px] text-zinc-500">{subtitle}</p>}
      </div>
    </div>
  );

  const numInputCls =
    'tabular mt-1 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white focus:border-[#5B8DEF] focus:outline-none';

  // --- SUB-SECTIONS ---
  if (section === 'targets') {
    return (
      <div className="space-y-4">
        {subHeader('Daily Targets')}
        <div className="surface-card grid grid-cols-2 gap-3 rounded-2xl p-4">
          <div>
            <label className="text-[10px] font-medium text-zinc-400 uppercase">Calories (kcal)</label>
            <input
              type="number"
              value={targets.calories}
              onChange={(e) =>
                void updateTargets({ ...targets, calories: Math.max(0, Number(e.target.value) || 0) })
              }
              className={numInputCls}
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-[#5B8DEF] uppercase">Protein (g)</label>
            <input
              type="number"
              value={targets.protein}
              onChange={(e) =>
                void updateTargets({ ...targets, protein: Math.max(0, Number(e.target.value) || 0) })
              }
              className={numInputCls}
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-emerald-400 uppercase">Carbs (g)</label>
            <input
              type="number"
              value={targets.carbs}
              onChange={(e) =>
                void updateTargets({ ...targets, carbs: Math.max(0, Number(e.target.value) || 0) })
              }
              className={numInputCls}
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-amber-400 uppercase">Fat (g)</label>
            <input
              type="number"
              value={targets.fat}
              onChange={(e) =>
                void updateTargets({ ...targets, fat: Math.max(0, Number(e.target.value) || 0) })
              }
              className={numInputCls}
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-violet-400 uppercase">Fiber (g)</label>
            <input
              type="number"
              value={targets.fiber}
              onChange={(e) =>
                void updateTargets({ ...targets, fiber: Math.max(0, Number(e.target.value) || 0) })
              }
              className={numInputCls}
            />
          </div>
        </div>

        {/* Optional extra nutrients shown in Log summary */}
        <div className="space-y-2">
          <div className="px-1 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
            Log Bar Nutrients (Max 3)
          </div>
          <div className="surface-card flex flex-wrap gap-2 rounded-2xl p-3.5">
            {(
              [
                { id: 'fiber', label: 'Fiber' },
                { id: 'sugar', label: 'Sugar' },
                { id: 'sodium', label: 'Sodium' },
                { id: 'caffeine', label: 'Caffeine' },
                { id: 'saturatedFat', label: 'Sat Fat' },
              ] as const
            ).map((opt) => {
              const current = profile.pinnedLogNutrients ?? [];
              const active = current.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    const next = active
                      ? current.filter((x) => x !== opt.id)
                      : current.length < 3
                        ? [...current, opt.id]
                        : current;
                    void updateProfile({ pinnedLogNutrients: next });
                  }}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-white text-black'
                      : 'border border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'navigation') {
    return (
      <div className="space-y-4">
        {subHeader('Navigation')}
        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          {OPTIONAL_NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const checked = pinnedTabs.includes(tab.id);
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => void togglePinnedTab(tab.id)}
                className="flex w-full items-center justify-between px-4 py-3.5 text-left transition active:bg-white/[0.02]"
              >
                <div className="flex items-center gap-3">
                  <Icon className="h-4 w-4 text-zinc-400" />
                  <div>
                    <div className="text-sm font-medium text-zinc-100">{tab.label}</div>
                    <div className="text-[11px] text-zinc-500">{tab.desc}</div>
                  </div>
                </div>
                <div
                  className={`flex h-6 w-11 items-center rounded-full p-0.5 transition duration-150 ${
                    checked ? 'bg-[#5B8DEF]' : 'bg-white/10'
                  }`}
                >
                  <div
                    className={`h-5 w-5 rounded-full bg-white shadow transition-transform duration-150 ${
                      checked ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (section === 'presets') {
    return (
      <div className="space-y-4">
        {subHeader('Default Portions')}
        {statusMsg && (
          <div className="rounded-xl border border-[#5B8DEF]/30 bg-[#5B8DEF]/10 px-3 py-2 text-center text-xs text-zinc-200">
            {statusMsg}
          </div>
        )}
        <div className="surface-card space-y-3 rounded-2xl p-4">
          <label className="text-xs text-zinc-400">Gram values separated by commas</label>
          <div className="flex gap-2">
            <input
              value={presetsText}
              onChange={(e) => setPresetsText(e.target.value)}
              className="tabular flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white"
            />
            <button
              type="button"
              onClick={() => void saveGramPresets()}
              className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'data') {
    return (
      <div className="space-y-4">
        {subHeader('Data')}
        {statusMsg && (
          <div className="rounded-xl border border-[#5B8DEF]/30 bg-[#5B8DEF]/10 px-3 py-2 text-center text-xs text-zinc-200">
            {statusMsg}
          </div>
        )}
        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left text-xs font-medium text-zinc-200 hover:bg-white/[0.02]"
          >
            <span className="flex items-center gap-2.5">
              <FileJson className="h-4 w-4 text-[#5B8DEF]" />
              Export Full Backup (JSON)
            </span>
            <Download className="h-4 w-4 text-zinc-500" />
          </button>
          <button
            type="button"
            onClick={() => void handleExportMarkdown()}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left text-xs font-medium text-zinc-200 hover:bg-white/[0.02]"
          >
            <span className="flex items-center gap-2.5">
              <FileText className="h-4 w-4 text-violet-400" />
              Export LLM / Human Report (Markdown)
            </span>
            <Download className="h-4 w-4 text-zinc-500" />
          </button>
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left text-xs font-medium text-zinc-200 hover:bg-white/[0.02]"
          >
            <span className="flex items-center gap-2.5">
              <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
              Export Food Logs (CSV)
            </span>
            <Download className="h-4 w-4 text-zinc-500" />
          </button>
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
              Import JSON Backup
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
              flash('All local data cleared');
            }
          }}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/20 bg-rose-500/5 py-3 text-xs font-medium text-rose-400"
        >
          <Trash2 className="h-4 w-4" />
          <span>Reset Local Data</span>
        </button>
      </div>
    );
  }

  // --- ROOT CATEGORIZED HUB ---
  const Row = ({
    icon: Icon,
    title,
    subtitle,
    onClick,
    badge,
  }: {
    icon: typeof Sliders;
    title: string;
    subtitle: string;
    onClick: () => void;
    badge?: string;
  }) => (
    <button
      type="button"
      onClick={() => {
        haptics.tap();
        onClick();
      }}
      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition duration-100 active:bg-white/[0.03]"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-zinc-300">
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-zinc-100">{title}</div>
          <div className="truncate text-[11px] text-zinc-500">{subtitle}</div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {badge && (
          <span className="tabular rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-zinc-400">
            {badge}
          </span>
        )}
        <ChevronRight className="h-4 w-4 text-zinc-600" />
      </div>
    </button>
  );

  return (
    <div className="space-y-5">
      {/* Section 1: Library */}
      <div className="space-y-1.5">
        <div className="px-1 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
          Library
        </div>
        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          <Row
            icon={BookOpen}
            title="Recipes"
            subtitle="Saved recipes"
            badge={`${recipes.length}`}
            onClick={() => onNavigateTab('recipes')}
          />
          {!pinnedTabs.includes('nutrients') && (
            <Row
              icon={PieChart}
              title="Nutrients"
              subtitle="Macros and micronutrients"
              onClick={() => onNavigateTab('nutrients')}
            />
          )}
          {!pinnedTabs.includes('body') && (
            <Row
              icon={Activity}
              title="Body"
              subtitle="Weight and expenditure"
              onClick={() => onNavigateTab('body')}
            />
          )}
          {!pinnedTabs.includes('log') && (
            <Row
              icon={Clock}
              title="Log"
              subtitle="Hourly food log"
              onClick={() => onNavigateTab('log')}
            />
          )}
        </div>
      </div>

      {/* Section 2: Nutrition */}
      <div className="space-y-1.5">
        <div className="px-1 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
          Nutrition
        </div>
        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          <Row
            icon={Sliders}
            title="Daily Targets"
            subtitle={`${targets.calories} kcal · P${targets.protein} C${targets.carbs} F${targets.fat}`}
            onClick={() => setSection('targets')}
          />
          <Row
            icon={RotateCcw}
            title="Default Portions"
            subtitle={`${(profile.customGramPresets ?? APP_CONFIG.defaults.gramPresets).join('g, ')}g`}
            onClick={() => setSection('presets')}
          />
        </div>
      </div>

      {/* Section 3: Profile */}
      <div className="space-y-1.5">
        <div className="px-1 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
          Profile
        </div>
        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          <Row
            icon={User}
            title="Body Profile"
            subtitle="Age, height, BF%, activity"
            onClick={onOpenOnboarding}
          />
        </div>
      </div>

      {/* Section 4: Appearance */}
      <div className="space-y-1.5">
        <div className="px-1 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
          Appearance
        </div>
        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          <Row
            icon={Navigation}
            title="Navigation"
            subtitle="Visible tabs"
            onClick={() => setSection('navigation')}
          />
          <Row
            icon={LayoutGrid}
            title="Dashboard"
            subtitle="Layout and tiles"
            onClick={onStartEditGrid}
          />
          <div className="px-4 py-3">
            <div className="text-sm font-medium text-zinc-100">Week Starts On</div>
            <div className="mt-2 grid grid-cols-7 gap-1">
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
                    }}
                    className={`rounded-lg py-1.5 text-[11px] font-semibold ${
                      active
                        ? 'bg-white text-black'
                        : 'border border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Section 5: Data */}
      <div className="space-y-1.5">
        <div className="px-1 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
          Data
        </div>
        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          <Row
            icon={Database}
            title="Backup & Export"
            subtitle="JSON · Markdown · CSV"
            onClick={() => setSection('data')}
          />
        </div>
      </div>

      <p className="pb-2 text-center text-[10px] text-zinc-600">
        {APP_CONFIG.name} {APP_CONFIG.version}
      </p>
    </div>
  );
}
