interface RingGaugeProps {
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
  color: string;
  trackColor?: string;
  centerTop?: string;
  centerBottom?: string;
}

export function RingGauge({
  value,
  max,
  size = 96,
  strokeWidth = 7,
  color,
  trackColor = 'rgba(255,255,255,0.08)',
  centerTop,
  centerBottom,
}: RingGaugeProps) {
  const safeMax = Math.max(1, max);
  const ratio = Math.min(1, Math.max(0, value / safeMax));
  const over = value > safeMax;
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - ratio);

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={over ? '#FB7185' : color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-150 ease-out"
        />
      </svg>

      {(centerTop || centerBottom) && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          {centerTop && (
            <span className="tabular text-lg leading-none font-semibold tracking-tight text-white">
              {centerTop}
            </span>
          )}
          {centerBottom && (
            <span className="mt-1 text-[0.7rem] font-medium text-zinc-500">
              {centerBottom}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
