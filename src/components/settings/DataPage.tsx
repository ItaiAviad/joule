import { useEffect, useRef, useState } from 'react';
import { CalendarCheck, DatabaseBackup, FileJson, FileSpreadsheet, FileText, Salad, Trash2, Upload } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { toDateKey } from '@/core/dates';
import { buildFoodsDatabase, isFoodsDatabaseFile, parseFoodsDatabase } from '@/core/foodDb';
import { haptics } from '@/core/haptics';
import { COLLECTED_FOODS } from '@/data/collectedFoods';
import { buildFoodLogsCsv, buildLlmMarkdownExport, parseImportPayload } from '@/storage/exportImport';
import { canAutoBackup } from '@/store/autoBackup';
import { useAppStore, useStorePick } from '@/store/useAppStore';
import { showToast, showUndo } from '@/store/useToast';
import { Switch } from '@/components/ui/ToggleRow';
import { saveFile } from './saveFile';
import { SettingsRow } from './SettingsRow';

const { accents } = APP_CONFIG.theme;
const json = (data: unknown) => `${JSON.stringify(data, null, 2)}\n`;

/** Runs a change that replaces everything, and offers the old data back. */
async function replaceAll(message: string, change: () => Promise<void>) {
  const { exportBackup, importBackup } = useAppStore.getState();
  const before = await exportBackup();
  await change();
  showUndo(message, () => void importBackup(before));
}

export function DataPage() {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const importing = useRef<'backup' | 'foods'>('backup');
  const { profile, updateProfile } = useStorePick('profile', 'updateProfile');
  const autoBackup = profile.autoBackup !== false;
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!confirmReset) return;
    const timer = window.setTimeout(() => setConfirmReset(false), 3000);
    return () => window.clearTimeout(timer);
  }, [confirmReset]);

  const today = toDateKey();
  const backup = () => useAppStore.getState().exportBackup();
  const exports = [
    {
      icon: FileJson,
      color: accents.weightTrend,
      title: 'Full backup',
      subtitle: 'JSON · All your data',
      run: async () => saveFile(`joule-backup-${today}.json`, json(await backup()), 'application/json'),
    },
    {
      icon: FileSpreadsheet,
      color: accents.carbs,
      title: 'Food log',
      subtitle: 'CSV · For a spreadsheet',
      run: async () => saveFile(`joule-food-log-${today}.csv`, buildFoodLogsCsv(await backup()), 'text/csv'),
    },
    {
      icon: FileText,
      color: accents.calories,
      title: 'Report',
      subtitle: 'Markdown · For you or an AI',
      run: async () => saveFile(`joule-report-${today}.md`, buildLlmMarkdownExport(await backup()), 'text/markdown'),
    },
    {
      icon: Salad,
      color: accents.fat,
      title: 'Foods',
      subtitle: 'JSON · No logs or weight',
      run: async () => {
        const { customFoods, cachedFoods } = useAppStore.getState();
        const file = buildFoodsDatabase({
          appName: APP_CONFIG.name,
          customFoods,
          cachedFoods,
          bundledFoods: COLLECTED_FOODS,
        });
        // The same name as in the repo, to replace src/data/collectedFoods.json
        saveFile('collectedFoods.json', json(file), 'application/json');
      },
    },
  ];

  const pickFile = (kind: 'backup' | 'foods') => {
    importing.current = kind;
    fileRef.current?.click();
  };

  const readFile = async (file: File) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text) as unknown;
      if (isFoodsDatabaseFile(data) !== (importing.current === 'foods')) return showToast('Wrong file');
      const store = useAppStore.getState();
      if (importing.current === 'foods') {
        const added = await store.importFoods(parseFoodsDatabase(data));
        showToast(added > 0 ? `${added} foods added` : 'No new foods');
      } else {
        const payload = parseImportPayload(text);
        await replaceAll('Restored', () => store.importBackup(payload));
      }
      haptics.success();
    } catch {
      showToast('File not valid');
    }
  };

  return (
    <div className="space-y-5">
      <section className="space-y-1.5">
        <h2 className="section-label px-1">Export</h2>
        <div className="surface-card divide-y divide-white/[0.06] overflow-hidden rounded-2xl">
          {canAutoBackup() && (
            <SettingsRow
              icon={CalendarCheck}
              color={accents.protein}
              title="Daily backup"
              subtitle="Last 7 · Downloads/Joule"
              trailing={<Switch checked={autoBackup} />}
              onClick={() => void updateProfile({ autoBackup: !autoBackup })}
            />
          )}
          {exports.map(({ run, ...row }) => (
            <SettingsRow
              key={row.title}
              {...row}
              onClick={() => void run().catch(() => showToast('Not saved'))}
            />
          ))}
        </div>
      </section>

      <section className="space-y-1.5">
        <h2 className="section-label px-1">Import</h2>
        <div className="surface-card divide-y divide-white/[0.06] overflow-hidden rounded-2xl">
          <SettingsRow
            icon={DatabaseBackup}
            color={accents.protein}
            title="Restore backup"
            subtitle="Replaces all your data"
            onClick={() => pickFile('backup')}
          />
          <SettingsRow
            icon={Upload}
            color={accents.carbs}
            title="Add foods"
            subtitle="Keeps your data"
            onClick={() => pickFile('foods')}
          />
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void readFile(file);
          }}
        />
      </section>

      <button
        type="button"
        onClick={() => {
          if (!confirmReset) {
            haptics.tap();
            return setConfirmReset(true);
          }
          setConfirmReset(false);
          haptics.delete();
          void replaceAll('Deleted', () => useAppStore.getState().resetAllData());
        }}
        className="glass-btn-rose flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-xs font-semibold text-rose-300 active:scale-[0.99]"
      >
        <Trash2 className="h-4 w-4" />
        {confirmReset ? 'Tap again to delete all' : 'Delete all data'}
      </button>
    </div>
  );
}
