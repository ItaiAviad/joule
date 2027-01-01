import type { ReactNode } from 'react';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { renderMiddotText } from '@/components/ui/MiddotText';
import { haptics } from '@/core/haptics';

interface SettingsRowProps {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  /** Color of the icon; gray without it */
  color?: string;
  /** In place of the arrow, such as a switch */
  trailing?: ReactNode;
  onClick: () => void;
}

/** One row of the More page: opens a page or an option */
export function SettingsRow({ icon: Icon, title, subtitle, color, trailing, onClick }: SettingsRowProps) {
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
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300"
          style={color ? { color, backgroundColor: `${color}1f` } : undefined}
        >
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-zinc-100">{title}</div>
          <div className="truncate text-[0.76rem] text-zinc-500">
            {renderMiddotText(subtitle, 'text-zinc-600')}
          </div>
        </div>
      </div>
      {trailing ?? <ChevronRight className="h-4 w-4 shrink-0 text-zinc-600" />}
    </button>
  );
}
