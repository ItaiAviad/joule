import { useRef, useState } from 'react';
import {
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  RotateCcw,
  Sliders,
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
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';

interface SettingsViewProps {
  onOpenOnboarding: () => void;
}

export function SettingsView({ onOpenOnboarding }: SettingsViewProps) {
  const {
    targets,
    profile,
    updateTargets,
    updateProfile,
    exportBackup,
    importBackup,
    resetAllData,
  } = useAppStore();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [presetsText, setPresetsText] = useState(
    (profile.customGramPresets ?? APP_CONFIG.defaults.gramPresets).join(', ')
  );

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3000);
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
    const md = buildLlmMarkdownExport(data);
    downloadTextFile(`joule-report-${toDateKey()}.md`, md, 'text/markdown');
    flash('Exported human & LLM-readable Markdown report');
  };

  const handleExportCsv = async () => {
    haptics.tap();
    const data = await exportBackup();
    const csv = buildFoodLogsCsv(data);
    downloadTextFile(`joule-food-logs-${toDateKey()}.csv`, csv, 'text/csv');
    flash('Exported food logs CSV');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportPayload(text);
      await importBackup(parsed);
      haptics.success();
      flash('Backup restored cleanly!');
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
    flash('Saved custom gram presets');
  };

  const numInputCls =
    'tabular mt-1 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none';

  return (
    <div className="space-y-4">
      {statusMsg && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-center text-xs font-medium text-emerald-300">
          {statusMsg}
        </div>
      )}

      {/* Manual Daily Targets */}
      <div className="surface-card space-y-3 rounded-3xl p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Daily Targets (Manual)</h2>
            <p className="text-[11px] text-zinc-500">Full control — never auto-changed</p>
          </div>
          <Sliders className="h-4 w-4 text-emerald-400" />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-[10px] text-zinc-500 uppercase">Calories (kcal)</label>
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
            <label className="text-[10px] text-sky-400 uppercase">Protein (g)</label>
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
            <label className="text-[10px] text-amber-400 uppercase">Carbs (g)</label>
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
            <label className="text-[10px] text-rose-400 uppercase">Fat (g)</label>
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
            <label className="text-[10px] text-emerald-400 uppercase">Fiber (g)</label>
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
      </div>

      {/* Fast Gram Presets */}
      <div className="surface-card space-y-2.5 rounded-3xl p-5">
        <h2 className="text-sm font-semibold text-white">Fast Gram Presets</h2>
        <p className="text-[11px] text-zinc-500">
          Comma-separated quick chips shown in the portion picker
        </p>
        <div className="flex gap-2">
          <input
            value={presetsText}
            onChange={(e) => setPresetsText(e.target.value)}
            className="tabular flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white"
          />
          <button
            type="button"
            onClick={() => void saveGramPresets()}
            className="rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15"
          >
            Save
          </button>
        </div>
      </div>

      {/* Profile Setup Shortcut */}
      <button
        type="button"
        onClick={onOpenOnboarding}
        className="surface-card flex w-full items-center justify-between rounded-2xl px-4 py-3.5 text-left transition active:scale-[0.99]"
      >
        <div>
          <div className="text-sm font-medium text-white">Profile & Quick Setup</div>
          <div className="text-[11px] text-zinc-500">
            Re-open optional profile questions (age, height, BF%, activity)
          </div>
        </div>
        <RotateCcw className="h-4 w-4 text-zinc-400" />
      </button>

      {/* Portable Data Export & Import (Human + Computer + LLM Ready) */}
      <div className="surface-card space-y-3 rounded-3xl p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Data Portability & Backup</h2>
            <p className="text-[11px] text-zinc-500">
              100% local IndexedDB · Export for humans, scripts & LLMs
            </p>
          </div>
          <Download className="h-4 w-4 text-zinc-400" />
        </div>

        <div className="grid grid-cols-1 gap-2">
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs font-medium text-zinc-200 transition active:scale-[0.99]"
          >
            <span className="flex items-center gap-2">
              <FileJson className="h-4 w-4 text-emerald-400" />
              Export Full Backup (JSON)
            </span>
            <span className="text-[10px] text-zinc-500">All logs, recipes, weight</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportMarkdown()}
            className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs font-medium text-zinc-200 transition active:scale-[0.99]"
          >
            <span className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-violet-400" />
              Export LLM / Human Report (Markdown)
            </span>
            <span className="text-[10px] text-zinc-500">Paste into any LLM</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs font-medium text-zinc-200 transition active:scale-[0.99]"
          >
            <span className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-sky-400" />
              Export Food Logs (CSV)
            </span>
            <span className="text-[10px] text-zinc-500">Excel / Python ready</span>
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
            className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 py-2.5 text-xs font-semibold text-emerald-300 transition active:scale-[0.99]"
          >
            <Upload className="h-4 w-4" />
            <span>Import JSON Backup</span>
          </button>
        </div>
      </div>

      {/* Reset */}
      <button
        type="button"
        onClick={() => {
          if (window.confirm('Clear all local Joule data? Export a JSON backup first!')) {
            haptics.delete();
            void resetAllData();
            flash('All local data cleared');
          }
        }}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/20 bg-rose-500/5 py-3 text-xs font-medium text-rose-400 transition active:scale-[0.99]"
      >
        <Trash2 className="h-4 w-4" />
        <span>Reset Local Data</span>
      </button>

      <p className="pb-4 text-center text-[10px] text-zinc-600">
        {APP_CONFIG.name} v{APP_CONFIG.version} · Local-First Open-Source PWA
      </p>
    </div>
  );
}
