interface MacroBarProps {
  label: string;
  value: number;
  target: number;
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
  const safeTarget = Math.max(1, target);
  const pct = Math.min(100, Math.round((value / safeTarget) * 100));
  const over = value > safeTarget;

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className={`${compact ? 'text-[11px]' : 'text-xs'} font-medium text-zinc-400`}>
          {label}
        </span>
        <span className={`tabular ${compact ? 'text-xs' : 'text-xs'} font-medium text-zinc-200`}>
          {Math.round(value)}
          <span className="text-zinc-500">
            /{Math.round(target)}
            {unit}
          </span>
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
        <div
          className="h-full rounded-full transition-[width] duration-300 ease-out"
          style={{
            width: `${pct}%`,
            backgroundColor: over ? '#F43F5E' : color,
          }}
        />
      </div>
    </div>
  );
}
