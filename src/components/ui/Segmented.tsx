import { useRef } from 'react';
import { haptics } from '@/core/haptics';
import { useLongPress } from '@/hooks/useLongPress';

interface SegmentedProps<T extends string | number> {
  options: readonly { id: T; label: string; count?: number; disabled?: boolean }[];
  value: T;
  onChange: (id: T) => void;
  /** Press and hold on an option, which is selected by then */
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
  const glowRef = useRef<HTMLSpanElement | null>(null);
  const pick = (id: T) => {
    if (id === value) return;
    haptics.tap();
    onChange(id);
  };
  // A finger that stays selects at once, before it lifts; one that goes on to scroll gives the choice back.
  // So a held option is always the one with the fill: the fill gets the color and only the text sinks.
  // Two shapes side by side would leave a gap between them.
  const before = useRef(value);
  const press = useLongPress<T>(
    pick,
    onHold,
    (el) => [...el.children, ...(glowRef.current ? [glowRef.current] : [])],
    (id) => {
      before.current = value;
      pick(id);
    },
    () => before.current !== value && onChange(before.current)
  );

  return (
    <div
      role="group"
      aria-label={label}
      className={`relative grid auto-cols-[minmax(0,1fr)] grid-flow-col rounded-xl bg-white/[0.06] ${size === 'md' ? 'h-11' : 'h-9'} ${className}`}
    >
      {index >= 0 && (
        <div
          aria-hidden
          className="glass-pill-violet absolute inset-y-0 left-0 rounded-xl"
          style={{
            width: `${100 / options.length}%`,
            transform: `translate3d(${index * 100}%, 0, 0)`,
            transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* The violet of the main buttons, no lighter */}
          {onHold && <span ref={glowRef} data-hold-glow className="glass-accent-violet absolute inset-0 rounded-xl opacity-0" />}
        </div>
      )}
      {options.map(({ id, label: text, count, disabled }) => {
        const active = id === value;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            {...press(id)}
            className={`tabular relative flex h-full min-w-0 items-center justify-center px-2.5 text-xs font-semibold whitespace-nowrap transition-colors duration-200 ${
              active ? 'text-[#e6e1ff]' : 'text-zinc-400 disabled:text-zinc-600'
            }`}
          >
            <span className="flex items-center gap-1.5">
              {text}
              {Boolean(count) && (
                <span className={`text-[0.7rem] ${active ? 'text-white/75' : 'text-zinc-500'}`}>{count}</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
