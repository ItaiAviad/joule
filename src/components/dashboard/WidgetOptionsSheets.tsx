import { Check, Plus, PlusCircle, RotateCcw, Scale, ScanBarcode, Zap } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';

export type QuickActionId = 'barcode' | 'search' | 'quick_add' | 'custom_food' | 'weigh_in';

export const DEFAULT_QUICK_ACTIONS: QuickActionId[] = ['barcode', 'search', 'quick_add'];

const QUICK_ACTION_OPTIONS: {
  id: QuickActionId;
  label: string;
  icon: typeof ScanBarcode;
  iconColor: string;
}[] = [
  { id: 'barcode', label: 'Scan', icon: ScanBarcode, iconColor: 'text-[#C4B5FD]' },
  { id: 'search', label: 'Search', icon: Plus, iconColor: 'text-[#7DD3FC]' },
  { id: 'quick_add', label: 'Quick Add', icon: Zap, iconColor: 'text-[#FCD34D]' },
  { id: 'custom_food', label: 'New Food', icon: PlusCircle, iconColor: 'text-[#38BDF8]' },
  { id: 'weigh_in', label: 'Weigh-in', icon: Scale, iconColor: 'text-[#A78BFA]' },
];

export function QuickActionsPickerSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { profile, updateProfile } = useAppStore();
  const selected: QuickActionId[] = profile.pinnedQuickActions ?? DEFAULT_QUICK_ACTIONS;
  const size = profile.quickActionsSize ?? 'medium';
  const layout = profile.quickActionsLayout ?? 'row';

  const toggle = (id: QuickActionId) => {
    const exists = selected.includes(id);
    if (exists && selected.length <= 1) return;
    if (!exists && selected.length >= 4) return;
    haptics.tap();
    const next = exists ? selected.filter((k) => k !== id) : [...selected, id];
    void updateProfile({ pinnedQuickActions: next });
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Quick Actions">
      <div className="space-y-4 pb-2">
        <div className="flex items-center justify-between">
          <span className="tabular text-xs font-medium text-zinc-400">
            {selected.length} / 4
          </span>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              void updateProfile({
                pinnedQuickActions: [...DEFAULT_QUICK_ACTIONS],
                quickActionsSize: 'medium',
                quickActionsLayout: 'row',
              });
            }}
            aria-label="Reset quick actions"
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#252A3A] text-zinc-300 active:scale-95 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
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
                    ? 'bg-[#7C6CF6] text-white'
                    : 'bg-[#232736] text-zinc-300 hover:bg-[#2B3042]'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-white' : opt.iconColor}`} />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        {/* Height */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
            Height
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: 'compact', label: 'Compact' },
                { value: 'medium', label: 'Medium' },
                { value: 'tall', label: 'Tall' },
              ] as const
            ).map((opt) => {
              const active = size === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    void updateProfile({ quickActionsSize: opt.value });
                  }}
                  className={`h-10 rounded-xl text-xs font-semibold transition-colors active:scale-95 ${
                    active
                      ? 'bg-[#7C6CF6] text-white'
                      : 'bg-[#232736] text-zinc-300 hover:bg-[#2B3042]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Rows / Layout */}
        {selected.length >= 2 && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
              Layout
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { value: 'row', label: '1 Row' },
                  { value: 'grid', label: '2 Rows' },
                ] as const
              ).map((opt) => {
                const active = layout === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      void updateProfile({ quickActionsLayout: opt.value });
                    }}
                    className={`h-10 rounded-xl text-xs font-semibold transition-colors active:scale-95 ${
                      active
                        ? 'bg-[#7C6CF6] text-white'
                        : 'bg-[#232736] text-zinc-300 hover:bg-[#2B3042]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onClose();
          }}
          aria-label="Done"
          className="flex h-11 w-full items-center justify-center rounded-2xl bg-[#7C6CF6] text-white active:scale-[0.98]"
        >
          <Check className="h-5 w-5 stroke-[2.6]" />
        </button>
      </div>
    </BottomSheet>
  );
}

const LOG_LIMIT_OPTIONS = [
  { value: 3, label: '3' },
  { value: 5, label: '5' },
  { value: 8, label: '8' },
  { value: 0, label: 'All' },
] as const;

export function TodaysLogOptionsSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { profile, updateProfile } = useAppStore();
  const limit = profile.todaysLogLimit ?? 3;
  const showMacros = profile.todaysLogShowMacros ?? false;

  return (
    <BottomSheet open={open} onClose={onClose} title="Today's Log">
      <div className="space-y-4 pb-2">
        <div className="space-y-2">
          <div className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
            Items Shown
          </div>
          <div className="grid grid-cols-4 gap-2">
            {LOG_LIMIT_OPTIONS.map((opt) => {
              const active = limit === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    void updateProfile({ todaysLogLimit: opt.value });
                  }}
                  className={`tabular h-10 rounded-xl text-xs font-semibold transition-colors active:scale-95 ${
                    active
                      ? 'bg-[#7C6CF6] text-white'
                      : 'bg-[#232736] text-zinc-300 hover:bg-[#2B3042]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            haptics.tap();
            void updateProfile({ todaysLogShowMacros: !showMacros });
          }}
          className="flex h-12 w-full items-center justify-between rounded-xl bg-[#232736] px-4 text-xs font-semibold text-zinc-200 active:scale-[0.99]"
        >
          <span>Show Macros (P · C · F)</span>
          <span
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
              showMacros ? 'bg-[#7C6CF6] text-white' : 'bg-white/[0.06] text-zinc-400'
            }`}
          >
            {showMacros ? 'On' : 'Off'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            haptics.tap();
            onClose();
          }}
          aria-label="Done"
          className="flex h-11 w-full items-center justify-center rounded-2xl bg-[#7C6CF6] text-white active:scale-[0.98]"
        >
          <Check className="h-5 w-5 stroke-[2.6]" />
        </button>
      </div>
    </BottomSheet>
  );
}
