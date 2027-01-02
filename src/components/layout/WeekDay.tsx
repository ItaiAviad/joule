import { usePressNow } from '@/hooks/usePressNow';

interface WeekDayProps {
  letter: string;
  dayNum: number;
  selected: boolean;
  today: boolean;
  /** Has food, or a weigh-in on the Body page */
  marked: boolean;
  tabIndex: number;
  onPick: () => void;
  /** The finger goes on to swipe the week */
  onLeave: () => void;
}

/** One day of the week strip. It opens before the finger lifts. */
export function WeekDay({ letter, dayNum, selected, today, marked, tabIndex, onPick, onLeave }: WeekDayProps) {
  return (
    <button
      type="button"
      tabIndex={tabIndex}
      {...usePressNow(onPick, onLeave)}
      className="flex flex-col items-center gap-1 py-1 transition duration-100 active:scale-95"
    >
      <span
        className={`text-[0.7rem] leading-none font-medium ${
          selected ? 'text-white' : today ? 'text-accent-soft' : 'text-zinc-500'
        }`}
      >
        {letter}
      </span>
      <span
        className={`tabular flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold ${
          selected
            ? 'glass-accent-violet text-white'
            : today
              ? 'glass-tile-violet text-accent-pale'
              : 'text-zinc-300 hover:bg-white/[0.07]'
        }`}
      >
        {dayNum}
      </span>
      <span className={`h-1 w-1 rounded-full ${marked ? 'bg-accent-soft' : 'bg-transparent'}`} />
    </button>
  );
}
