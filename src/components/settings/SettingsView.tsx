import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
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
  RotateCcw,
  Sliders,
  Trash2,
  Upload,
  User,
  X,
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
import { FloatingSelect } from '@/components/ui/FloatingSelect';
import { renderMiddotText } from '@/components/ui/MiddotText';
import { DEFAULT_PLUS_ACTIONS, type PlusButtonAction } from '@/types/biometric';
import { DEFAULT_PINNED_TABS, type NavTabId } from '@/types/dashboard';

export type SettingsSection = 'root' | 'presets' | 'data' | 'plus';

const PLUS_ACTION_OPTIONS: { value: PlusButtonAction; label: string }[] = [
  { value: 'log_food', label: 'Add Food' },
  { value: 'weigh_in', label: 'Weigh-in' },
  { value: 'quick_add', label: 'Quick Add' },
  { value: 'barcode', label: 'Scan Barcode' },
  { value: 'none', label: 'Off' },
];

interface SettingsViewProps {
  initialSection?: SettingsSection;
  resetKey?: number;
  onOpenOnboarding: () => void;
  onOpenTargets: () => void;
  onNavigateTab: (tab: NavTabId) => void;
  onStartEditNav: () => void;
}

export function SettingsView({
  initialSection = 'root',
  resetKey = 0,
  onOpenOnboarding,
  onOpenTargets,
  onNavigateTab,
  onStartEditNav,
}: SettingsViewProps) {
  const {
    targets,
    profile,
    recipes,
    updateProfile,
    exportBackup,
    importBackup,
    resetAllData,
  } = useAppStore();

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
  const [newPresetInput, setNewPresetInput] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const pinnedTabs: NavTabId[] = profile.pinnedNavTabs?.length
    ? profile.pinnedNavTabs
    : DEFAULT_PINNED_TABS;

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

  const activeGramPresets =
    profile.customGramPresets && profile.customGramPresets.length > 0
      ? profile.customGramPresets
      : [...APP_CONFIG.defaults.gramPresets];

  const isDefaultPresets =
    activeGramPresets.length === APP_CONFIG.defaults.gramPresets.length &&
    activeGramPresets.every((v, i) => v === APP_CONFIG.defaults.gramPresets[i]);

  const addGramPreset = async () => {
    const n = Math.round(Number(newPresetInput));
    if (!Number.isFinite(n) || n <= 0 || n > 2000) return;
    if (activeGramPresets.includes(n)) {
      setNewPresetInput('');
      return;
    }
    const next = [...activeGramPresets, n].sort((a, b) => a - b);
    haptics.success();
    setNewPresetInput('');
    await updateProfile({ customGramPresets: next });
  };

  const removeGramPreset = async (val: number) => {
    if (activeGramPresets.length <= 1) return;
    haptics.tap();
    await updateProfile({ customGramPresets: activeGramPresets.filter((v) => v !== val) });
  };

  const resetGramPresets = async () => {
    haptics.tap();
    await updateProfile({ customGramPresets: [...APP_CONFIG.defaults.gramPresets] });
  };

  const subHeader = (title: string, subtitle?: string) => (
    <div className="flex items-center gap-2.5 pb-1">
      <button
        type="button"
        onClick={() => {
          haptics.tap();
          setSection('root');
        }}
        className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D212F] text-zinc-300 shadow-sm shadow-black/25 active:scale-95 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
      </button>
      <div>
        <h2 className="text-sm font-semibold text-white">{title}</h2>
        {subtitle && <p className="text-[0.76rem] text-zinc-500">{subtitle}</p>}
      </div>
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

  if (section === 'presets') {
    return (
      <div ref={rootRef} className="space-y-4">
        <div className="flex items-center justify-between pb-1">
          {subHeader('Default Portions')}
          <button
            type="button"
            tabIndex={isDefaultPresets ? -1 : 0}
            aria-hidden={isDefaultPresets}
            aria-label="Reset default portions"
            title="Reset to defaults"
            onClick={() => void resetGramPresets()}
            className={`flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D212F] text-zinc-300 shadow-sm shadow-black/25 active:scale-95 hover:text-white ${
              isDefaultPresets ? 'pointer-events-none opacity-0' : 'opacity-100'
            }`}
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        <div className="surface-card space-y-3.5 rounded-2xl p-4">
          <div className="flex flex-wrap gap-2">
            {activeGramPresets.map((g) => (
              <div
                key={g}
                className="tabular flex h-9 items-center gap-1 rounded-xl bg-[#31374B] pr-1.5 pl-3 text-xs font-semibold text-white"
              >
                <span>
                  {g}
                  <span className="ml-0.5 text-[0.7rem] font-normal text-zinc-400">g</span>
                </span>
                <button
                  type="button"
                  disabled={activeGramPresets.length <= 1}
                  onClick={() => void removeGramPreset(g)}
                  aria-label={`Remove ${g}g`}
                  className="flex h-6 w-6 items-center justify-center rounded-lg text-zinc-500 transition-colors active:scale-90 hover:bg-white/[0.08] hover:text-zinc-200 disabled:opacity-25"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void addGramPreset();
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={2000}
                placeholder="Add grams"
                value={newPresetInput}
                onChange={(e) => setNewPresetInput(e.target.value)}
                className="tabular h-11 w-full rounded-xl bg-[#31374B] pr-9 pl-3.5 text-sm font-medium text-white placeholder:font-normal placeholder:text-zinc-600 focus:ring-2 focus:ring-[#7C6CF6]/60 focus:outline-none"
              />
              {newPresetInput && (
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-zinc-500">
                  g
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={!newPresetInput.trim() || Number(newPresetInput) <= 0}
              aria-label="Add portion preset"
              className="glass-accent-violet flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white active:scale-95 disabled:opacity-40"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (section === 'data') {
    return (
      <div ref={rootRef} className="space-y-4">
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
    tint = 'bg-white/[0.06] text-zinc-300',
  }: {
    icon: typeof Sliders;
    title: string;
    subtitle: string;
    onClick: () => void;
    badge?: string;
    tint?: string;
  }) => (
    <button
      type="button"
      onClick={() => {
        haptics.tap();
        onClick();
      }}
      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-white/[0.03]"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tint}`}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-zinc-100">{title}</div>
          <div className="truncate text-[0.76rem] text-zinc-500">
            {renderMiddotText(subtitle, 'text-zinc-600')}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {badge && (
          <span className="tabular rounded-md bg-white/[0.06] px-2 py-0.5 text-[0.7rem] font-medium text-zinc-400">
            {badge}
          </span>
        )}
        <ChevronRight className="h-4 w-4 text-zinc-600" />
      </div>
    </button>
  );

  return (
    <div ref={rootRef} className="space-y-5">
      {/* Section 1: Library */}
      <div className="space-y-1.5">
        <div className="px-1 text-[0.76rem] font-semibold tracking-wider text-zinc-500 uppercase">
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
        <div className="px-1 text-[0.76rem] font-semibold tracking-wider text-zinc-500 uppercase">
          Nutrition
        </div>
        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          <Row
            icon={Sliders}
            title="Daily Targets"
            subtitle={`${targets.calories} kcal · P${targets.protein} C${targets.carbs} F${targets.fat}`}
            onClick={onOpenTargets}
          />
          <Row
            icon={RotateCcw}
            title="Default Portions"
            subtitle={`${(profile.customGramPresets ?? APP_CONFIG.defaults.gramPresets).join('g, ')}g`}
            onClick={() => openSubSection('presets')}
          />
        </div>
      </div>

      {/* Section 3: Profile */}
      <div className="space-y-1.5">
        <div className="px-1 text-[0.76rem] font-semibold tracking-wider text-zinc-500 uppercase">
          Profile
        </div>
        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          <Row
            icon={User}
            title="Body Profile"
            subtitle="Birth date, height, BF%, activity"
            onClick={onOpenOnboarding}
          />
        </div>
      </div>

      {/* Section 4: Appearance */}
      <div className="space-y-1.5">
        <div className="px-1 text-[0.76rem] font-semibold tracking-wider text-zinc-500 uppercase">
          Appearance
        </div>
        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          <Row
            icon={Navigation}
            title="Navigation"
            subtitle="Bottom dock tabs"
            onClick={onStartEditNav}
          />
          <Row
            icon={Plus}
            title="Center + Button"
            subtitle={`Tap: ${actionLabel(plusActions.tap)} · Up: ${actionLabel(plusActions.swipeUp)}`}
            onClick={() => openSubSection('plus')}
          />
          <div>
            <Row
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
                          ? 'bg-white text-black'
                          : 'bg-[#31374B] text-zinc-400 hover:text-white'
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
        <div className="px-1 text-[0.76rem] font-semibold tracking-wider text-zinc-500 uppercase">
          Data
        </div>
        <div className="surface-card divide-y divide-white/[0.06] rounded-2xl">
          <Row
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
