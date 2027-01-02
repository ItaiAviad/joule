import { haptics } from '@/core/haptics';
import { usePressNow } from '@/hooks/usePressNow';

interface ToggleRowProps {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

/** The switch itself; the button around it owns the press and `role="switch"`. */
export function Switch({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`relative h-6 w-10 shrink-0 rounded-full transition-colors duration-150 ${
        checked ? 'bg-accent shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]' : 'bg-white/[0.12]'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-150 ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </span>
  );
}

/** Full-width preference row with an accessible switch. */
export function ToggleRow({ label, hint, checked, onChange }: ToggleRowProps) {
  const press = usePressNow(
    () => {
      haptics.tap();
      onChange(!checked);
    },
    () => onChange(!checked)
  );
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      {...press}
      className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left active:bg-white/[0.03]"
    >
      <span className="min-w-0">
        <span className="block text-[0.84rem] font-medium text-white">{label}</span>
        {hint && <span className="mt-0.5 block text-[0.72rem] leading-snug text-zinc-500">{hint}</span>}
      </span>
      <Switch checked={checked} />
    </button>
  );
}
