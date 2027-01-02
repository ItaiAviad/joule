/** A count that grows up to `max`. It has the width of `max` from the start, so nothing beside it moves. */
export function SteadyNumber({ value, max, className = '' }: { value: number; max: number; className?: string }) {
  return (
    <span className={`tabular inline-grid justify-items-end *:col-start-1 *:row-start-1 ${className}`}>
      <span className="invisible">{max}</span>
      <span>{value}</span>
    </span>
  );
}
