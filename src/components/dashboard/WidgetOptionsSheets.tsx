import { Plus, PlusCircle, RotateCcw, Scale, ScanBarcode, Zap } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Segmented } from '@/components/ui/Segmented';
import { haptics } from '@/core/haptics';
import { useStorePick } from '@/store/useAppStore';

export type QuickActionId = 'barcode' | 'search' | 'quick_add' | 'custom_food' | 'weigh_in';

export const DEFAULT_QUICK_ACTIONS: QuickActionId[] = ['barcode', 'search', 'quick_add'];

const QUICK_ACTION_OPTIONS: {
  id: QuickActionId;
  label: string;
  icon: typeof ScanBarcode;
  iconColor: string;
}[] = [
  { id: 'barcode', label: 'Scan', icon: ScanBarcode, iconColor: 'text-accent-pale' },
  { id: 'search', label: 'Search', icon: Plus, iconColor: 'text-[#7DD3FC]' },
  { id: 'quick_add', label: 'Quick Add', icon: Zap, iconColor: 'text-[#FCD34D]' },
  { id: 'custom_food', label: 'New Food', icon: PlusCircle, iconColor: 'text-[#38BDF8]' },
  { id: 'weigh_in', label: 'Weigh-in', icon: Scale, iconColor: 'text-accent-soft' },
];

export function QuickActionsPickerSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { profile, updateProfile } = useStorePick('profile', 'updateProfile');
  const selected: QuickActionId[] = profile.pinnedQuickActions ?? DEFAULT_QUICK_ACTIONS;

  const toggle = (id: QuickActionId) => {
    const exists = selected.includes(id);
    if (exists && selected.length <= 1) return;
    if (!exists && selected.length >= 4) return;
    haptics.tap();
    const next = exists ? selected.filter((k) => k !== id) : [...selected, id];
    void updateProfile({ pinnedQuickActions: next });
  };

  return (
    <BottomSheet open={open} onClose={onClose}>
      <div className="space-y-4 pb-2">
        <div className="flex items-center justify-between">
          <span className="tabular text-xs font-medium text-zinc-400">
            {selected.length} / 4
          </span>
          <IconButton
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            label="Reset quick actions"
            onClick={() => {
              haptics.tap();
              void updateProfile({ pinnedQuickActions: [...DEFAULT_QUICK_ACTIONS] });
            }}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          {QUICK_ACTION_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = selected.includes(opt.id);
            const disabled = (!active && selected.length >= 4) || (active && selected.length <= 1);
            return (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                onClick={() => toggle(opt.id)}
                className={`flex h-11 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-colors active:scale-95 disabled:opacity-35 ${
                  active
                    ? 'glass-pill-violet'
                    : 'glass-btn text-zinc-300'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-white' : opt.iconColor}`} />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </BottomSheet>
  );
}

const LOG_LIMIT_OPTIONS = [
  { id: 3, label: '3' },
  { id: 5, label: '5' },
  { id: 8, label: '8' },
  { id: 0, label: 'All' },
] as const;

export function TodaysLogOptionsSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { profile, updateProfile } = useStorePick('profile', 'updateProfile');
  const limit = profile.todaysLogLimit ?? 3;
  const showMacros = profile.todaysLogShowMacros ?? false;

  return (
    <BottomSheet open={open} onClose={onClose}>
      <div className="space-y-4 pb-2">
        <div className="space-y-2">
          <div className="section-label">
            Items Shown
          </div>
          <Segmented
            label="Items shown"
            options={LOG_LIMIT_OPTIONS}
            value={limit}
            onChange={(n) => void updateProfile({ todaysLogLimit: n })}
          />
        </div>

        <div className="surface-card rounded-2xl">
          <ToggleRow
            label="Show macros"
            checked={showMacros}
            onChange={(v) => void updateProfile({ todaysLogShowMacros: v })}
          />
        </div>
      </div>
    </BottomSheet>
  );
}
