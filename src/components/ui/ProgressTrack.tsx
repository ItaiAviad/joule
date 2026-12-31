interface ProgressTrackProps {
  value: number;
  /** Without a target the track stays empty */
  target?: number;
  color: string;
  /** Tailwind height class */
  heightClass?: string;
}

/**
 * Progress bar that keeps its own color past the target: a small gap marks the
 * target and a softer shade shows the excess. Going over is information, not an error.
 */
export function ProgressTrack({ value, target, color, heightClass = 'h-1.5' }: ProgressTrackProps) {
  const ratio = target && target > 0 ? Math.max(0, value) / target : 0;
  const over = ratio > 1;
  const solidPct = Math.min(100, (over ? 1 / ratio : ratio) * 100);

  return (
    <div
      className={`relative ${heightClass} w-full overflow-hidden rounded-full`}
      style={{ backgroundColor: over ? `${color}66` : 'rgba(255,255,255,0.1)' }}
    >
      <div
        className="absolute inset-0 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
        style={{
          backgroundColor: color,
          transform: `translateX(${solidPct - 100}%)`,
          boxShadow: over ? '2px 0 0 0 #1C2A3A' : undefined,
        }}
      />
    </div>
  );
}
