interface StatTileProps {
  label: string;
  value: string;
  unit?: string;
  /** Color of the value */
  color?: string;
}

/** Name over a large number, for the key numbers at the top of a sheet. The caller gives the surface. */
export function StatTile({ label, value, unit, color }: StatTileProps) {
  return (
    <div className="min-w-0 px-4 py-3">
      <div className="truncate text-[0.7rem] font-medium text-zinc-400 uppercase">{label}</div>
      <div className="tabular mt-1 text-xl leading-tight font-semibold text-white" style={{ color }}>
        {value}
        {unit && <span className="ml-1 text-xs font-normal text-zinc-400">{unit}</span>}
      </div>
    </div>
  );
}
