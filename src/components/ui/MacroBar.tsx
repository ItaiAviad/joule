interface MacroBarProps {
  label: string;
  value: number;
  target?: number;
  unit?: string;
  color: string;
  compact?: boolean;
}

export function MacroBar({
  label,
  value,
  target,
  unit = 'g',
  color,
  compact = false,
}: MacroBarProps) {
  const hasTarget = target != null && target > 0;
  const safeTarget = hasTarget ? target : 1;
  const pct = hasTarget ? Math.min(100, Math.round((value / safeTarget) * 100)) : 0;
  const over = hasTarget && value > safeTarget;

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className={`${compact ? 'text-[0.76rem]' : 'text-xs'} font-medium text-zinc-400`}>
          {label}
        </span>
        <span className={`tabular ${compact ? 'text-xs' : 'text-xs'} font-medium text-zinc-200`}>
          {Math.round(value)}
          {hasTarget ? (
            <span className="font-normal text-zinc-500">
              {' '}
              / {Math.round(target)}
              {unit}
            </span>
          ) : (
            <span className="ml-0.5 font-normal text-zinc-500">{unit}</span>
          )}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className="h-full rounded-full transition-[width] duration-150 ease-out"
          style={{
            width: `${pct}%`,
            backgroundColor: over ? '#FB7185' : color,
          }}
        />
      </div>
    </div>
  );
}
