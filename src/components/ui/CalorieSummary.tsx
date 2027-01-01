import { fitNumber } from '@/core/nutrition';
import { ProgressTrack } from './ProgressTrack';

interface CalorieSummaryProps {
  value: number;
  target: number;
  color: string;
}

/** Calories at a glance: a large remaining number and eaten / target over one full-width bar. */
export function CalorieSummary({ value, target, color }: CalorieSummaryProps) {
  const remaining = Math.round(target - value);

  return (
    <div className="w-full space-y-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-1.5">
          <span className="tabular block text-[1.75rem] leading-none font-semibold text-white">
            {fitNumber(Math.abs(remaining))}
          </span>
          <span className="block text-[0.8rem] leading-none font-medium text-zinc-300">
            kcal {remaining < 0 ? 'over' : 'left'}
          </span>
        </div>
        <span className="tabular text-[0.76rem] leading-none font-semibold whitespace-nowrap text-zinc-100">
          {fitNumber(value)}
          <span className="font-normal text-zinc-400"> / {fitNumber(target)} kcal</span>
        </span>
      </div>
      <ProgressTrack value={value} target={target} color={color} heightClass="h-2" />
    </div>
  );
}
