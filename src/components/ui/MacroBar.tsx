import { cellNumber, fitNumber } from '@/core/nutrition';
import { ProgressTrack } from './ProgressTrack';

interface MacroBarProps {
  label: string;
  value: number;
  target?: number;
  color: string;
}

/** Colored label, grams / target and a bar, for narrow bars side by side */
export function MacroBar({ label, value, target, color }: MacroBarProps) {
  const hasTarget = target != null && target > 0;
  const excess = hasTarget ? Math.round(value) - Math.round(target) : 0;

  return (
    <div className="min-w-0 space-y-2">
      <span className="flex items-baseline gap-1 text-[0.74rem] leading-none font-semibold whitespace-nowrap" style={{ color }}>
        {label}
        {excess > 0 && <span className="tabular shrink-0 text-zinc-200">+{cellNumber(excess)}</span>}
      </span>
      <span className="tabular block text-[0.94rem] leading-none font-semibold whitespace-nowrap text-zinc-100">
        {value < 9999.5 ? fitNumber(value) : cellNumber(value)}
        <span className="ml-0.5 text-[0.66rem] font-normal text-zinc-400">
          {hasTarget ? `/ ${Math.round(target)}g` : ' g'}
        </span>
      </span>
      <ProgressTrack value={value} target={target} color={color} />
    </div>
  );
}
