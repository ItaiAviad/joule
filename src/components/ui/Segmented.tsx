import { useRef } from 'react';
import { haptics } from '@/core/haptics';
import { useLongPress } from '@/hooks/useLongPress';

interface SegmentedProps<T extends string | number> {
  options: readonly { id: T; label: string; count?: number; disabled?: boolean }[];
  value: T;
  onChange: (id: T) => void;
  /** Press and hold on an option */
  onHold?: (id: T) => void;
  /** Names the choice for screen readers */
  label: string;
  /** `sm` for a control inside a settings row */
  size?: 'md' | 'sm';
  className?: string;
}

/** Pick one of a few options or views. The selected fill covers its whole segment and slides between them. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  onHold,
  label,
  size = 'md',
  className = '',
}: SegmentedProps<T>) {
  const index = options.findIndex((o) => o.id === value);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const pick = (id: T) => {
    if (id === value) return;
    haptics.tap();
    onChange(id);
  };
  // Only the held option moves, with the fill when it is the selected one
  const press = useLongPress<T>(
    pick,
    (id) => onHold?.(id),
    (el, id) => (id === value && fillRef.current ? [el, fillRef.current] : [el])
  );

  return (
    <div
      role="group"
      aria-label={label}
      className={`relative grid auto-cols-[minmax(0,1fr)] grid-flow-col rounded-xl bg-white/[0.06] ${size === 'md' ? 'h-11' : 'h-9'} ${className}`}
    >
      {index >= 0 && (
        <div
          ref={fillRef}
          aria-hidden
          className="glass-pill-violet absolute inset-y-0 left-0 rounded-xl"
          style={{
            width: `${100 / options.length}%`,
            // Not `transform`: the scale of a hold keeps its center then
            translate: `${index * 100}% 0`,
            transition: 'translate 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      )}
      {options.map(({ id, label: text, count, disabled }) => {
        const active = id === value;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            {...(onHold ? press(id) : { onClick: () => pick(id) })}
            className={`tabular relative isolate flex h-full min-w-0 items-center justify-center gap-1.5 px-2.5 text-xs font-semibold whitespace-nowrap transition-colors duration-200 ${
              active ? 'text-[#e6e1ff]' : 'text-zinc-400 disabled:text-zinc-600'
            }`}
          >
            {onHold && (
              <span
                data-hold-glow
                aria-hidden
                className="absolute inset-0 -z-10 rounded-xl bg-accent-soft/40 opacity-0 shadow-[0_0_20px_rgba(159,138,232,0.5),inset_0_0_0_1.5px_rgba(212,204,255,0.55)]"
              />
            )}
            {text}
            {Boolean(count) && (
              <span className={`text-[0.7rem] ${active ? 'text-white/75' : 'text-zinc-500'}`}>{count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
