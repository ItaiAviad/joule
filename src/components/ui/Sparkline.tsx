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
  height = 44,
}: SparklineProps) {
  const width = 200;
  const pad = 6;

  // Calm, minimal baseline curve when < 2 entries (no ugly dashed warning box)
  if (values.length < 2) {
    const midY = Math.round(height * 0.58);
    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        style={{ height }}
        preserveAspectRatio="none"
      >
        <line
          x1={pad}
          x2={width - pad}
          y1={midY}
          y2={midY}
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="1.5"
          strokeDasharray="3 4"
          strokeLinecap="round"
        />
        {values.length === 1 && (
          <circle cx={width / 2} cy={midY} r="3.5" fill={stroke} />
        )}
      </svg>
    );
  }

  const all = [...values, ...(secondaryValues ?? [])];
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = Math.max(0.2, max - min);

  const toCoords = (arr: number[]) =>
    arr.map((v, i) => ({
      x: pad + (i / Math.max(1, arr.length - 1)) * (width - pad * 2),
      y: height - pad - ((v - min) / span) * (height - pad * 2),
    }));

  const mainPts = toCoords(values);
  const pathD = mainPts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaD = `${pathD} L ${(width - pad).toFixed(1)} ${height} L ${pad} ${height} Z`;

  const secPts = secondaryValues && secondaryValues.length >= 2 ? toCoords(secondaryValues) : null;
  const last = mainPts[mainPts.length - 1];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full overflow-visible"
      style={{ height }}
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={`sg_${stroke.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.22" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#sg_${stroke.replace('#', '')})`} />
      {secPts && (
        <polyline
          fill="none"
          stroke={secondaryStroke}
          strokeWidth="1.25"
          strokeDasharray="2 3"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={secPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
        />
      )}
      <path
        d={pathD}
        fill="none"
        stroke={stroke}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {last && <circle cx={last.x} cy={last.y} r="3" fill={stroke} />}
    </svg>
  );
}
