import { haptics } from '@/core/haptics';

/** Small on/off button beside a list that shows only what has a value */
export function ShowAllButton({ showAll, onChange }: { showAll: boolean; onChange: (next: boolean) => void }) {
  return (
    <button
      type="button"
      aria-pressed={showAll}
      onClick={() => {
        haptics.tap();
        onChange(!showAll);
      }}
      className={`relative rounded-lg px-2.5 py-1 text-[0.72rem] font-medium active:scale-95 before:absolute before:-inset-2 ${
        showAll ? 'glass-pill-violet' : 'glass-btn text-zinc-300'
      }`}
    >
      Show all
    </button>
  );
}
