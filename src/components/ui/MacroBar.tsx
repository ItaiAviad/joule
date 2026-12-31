import { ProgressTrack } from './ProgressTrack';

interface MacroBarProps {
  label: string;
  value: number;
  target?: number;
  unit?: string;
  color: string;
  /** Column layout for narrow side-by-side bars: colored label above a larger value */
  stacked?: boolean;
}

export function MacroBar({ label, value, target, unit = 'g', color, stacked = false }: MacroBarProps) {
  const hasTarget = target != null && target > 0;
  const excess = hasTarget ? Math.round(value) - Math.round(target) : 0;

  const amount = (
    <span
      className={`tabular font-semibold whitespace-nowrap text-zinc-100 ${stacked ? 'block text-[0.94rem] leading-none tracking-tight' : 'text-xs'}`}
    >
      {Math.round(value)}
      <span className={`font-normal text-zinc-400 ${stacked ? 'ml-px text-[0.66rem]' : ''}`}>
        {hasTarget ? `${stacked ? '/' : ' / '}${Math.round(target)}${unit}` : ` ${unit}`}
      </span>
    </span>
  );

  return (
    <div className={`min-w-0 ${stacked ? 'space-y-2' : 'space-y-1.5'}`}>
      <div className={stacked ? 'space-y-2' : 'flex items-baseline justify-between gap-2'}>
        <span
          className={`flex min-w-0 items-baseline gap-1 ${stacked ? 'text-[0.74rem] leading-none font-semibold' : 'text-[0.76rem] font-medium text-zinc-400'}`}
          style={stacked ? { color } : undefined}
        >
          <span className={stacked ? 'whitespace-nowrap' : 'truncate'}>{label}</span>
          {excess > 0 && (
            <span className="tabular shrink-0 font-semibold text-zinc-200">
              +{excess}
            </span>
          )}
        </span>
        {amount}
      </div>
      <ProgressTrack value={value} target={target} color={color} />
    </div>
  );
}
