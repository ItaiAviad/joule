interface ProgressTrackProps {
  value: number;
  /** Without a target the track stays empty */
  target?: number;
  color: string;
  /** Tailwind height class */
  heightClass?: string;
}

/** Progress bar that is simply full, in its own color, at or past the target; labels show the excess. */
export function ProgressTrack({ value, target, color, heightClass = 'h-1.5' }: ProgressTrackProps) {
  const pct = target && target > 0 ? Math.min(100, Math.max(0, (value / target) * 100)) : 0;

  return (
    <div className={`relative ${heightClass} w-full overflow-hidden rounded-full bg-white/10`}>
      <div
        className="absolute inset-0 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
        style={{ backgroundColor: color, transform: `translateX(${pct - 100}%)`, opacity: pct > 0 ? 1 : 0 }}
      />
    </div>
  );
}
