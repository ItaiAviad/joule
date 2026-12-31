import { ChevronRight, type LucideIcon } from 'lucide-react';
import { renderMiddotText } from '@/components/ui/MiddotText';
import { haptics } from '@/core/haptics';

interface SettingsRowProps {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  badge?: string;
  onClick: () => void;
}

/** One row of the More page: opens a page or an option */
export function SettingsRow({ icon: Icon, title, subtitle, badge, onClick }: SettingsRowProps) {
  return (
    <button
      type="button"
      onClick={() => {
        haptics.tap();
        onClick();
      }}
      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-white/[0.03]"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300">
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
}
