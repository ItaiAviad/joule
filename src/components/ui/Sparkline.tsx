interface SparklineProps {
  values: number[];
  secondaryValues?: number[];
  stroke: string;
  secondaryStroke?: string;
  height?: number;
}

export function Sparkline({
  values,
  secondaryValues,
  stroke,
  secondaryStroke = '#52525B',
  height = 56,
}: SparklineProps) {
  if (values.length < 2) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center rounded-xl border border-dashed border-white/[0.08] text-[11px] text-zinc-500"
      >
        Log 2+ days to plot trend
      </div>
    );
  }

  const all = [...values, ...(secondaryValues ?? [])];
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = Math.max(0.2, max - min);
  const width = 240;
  const pad = 6;

  const toPoints = (arr: number[]) =>
    arr
      .map((v, i) => {
        const x = pad + (i / Math.max(1, arr.length - 1)) * (width - pad * 2);
        const y = height - pad - ((v - min) / span) * (height - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full overflow-visible"
      style={{ height }}
      preserveAspectRatio="none"
    >
      {secondaryValues && secondaryValues.length >= 2 && (
        <polyline
          fill="none"
          stroke={secondaryStroke}
          strokeWidth="1.5"
          strokeDasharray="2 3"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={toPoints(secondaryValues)}
        />
      )}
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={toPoints(values)}
      />
    </svg>
  );
}
