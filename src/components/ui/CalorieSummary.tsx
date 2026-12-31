import { ProgressTrack } from './ProgressTrack';

interface CalorieSummaryProps {
  value: number;
  target: number;
  color: string;
  /** `full` adds eaten / target on the right, `inline` omits it, `tile` also shortens the label */
  layout?: 'full' | 'inline' | 'tile';
}

/** Eaten / target pair, e.g. "1,200 / 1,605" */
export function CalorieIntake({ value, target }: { value: number; target: number }) {
  return (
    <span className="tabular text-[0.76rem] leading-none font-semibold whitespace-nowrap text-zinc-100">
      {Math.round(value).toLocaleString()}
      <span className="font-normal text-zinc-400"> / {target.toLocaleString()} kcal</span>
    </span>
  );
}

/** Calories at a glance: a large remaining number over one full-width bar. */
export function CalorieSummary({ value, target, color, layout = 'full' }: CalorieSummaryProps) {
  const remaining = Math.round(target - value);
  const tile = layout === 'tile';

  return (
    <div className="w-full space-y-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-1.5">
          <span className="tabular block text-[1.75rem] leading-none font-semibold tracking-tight text-white">
            {Math.abs(remaining).toLocaleString()}
          </span>
          <span className="block text-[0.8rem] leading-none font-medium text-zinc-300">
            {tile ? '' : 'kcal '}
            {remaining < 0 ? 'over' : 'left'}
          </span>
        </div>
        {layout === 'full' && <CalorieIntake value={value} target={target} />}
      </div>
      <ProgressTrack value={value} target={target} color={color} heightClass="h-2" />
    </div>
  );
}
