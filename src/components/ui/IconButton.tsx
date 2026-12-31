import type { ReactNode } from 'react';

interface IconButtonProps {
  icon: ReactNode;
  label: string;
  /** `sm` 32px (inside a card), `md` 36px (header), `lg` 44px (beside a `Segmented`) */
  size?: 'sm' | 'md' | 'lg';
  /** Set for on/off buttons, such as preferences: violet when on */
  active?: boolean;
  tone?: 'neutral' | 'violet' | 'rose';
  onClick: () => void;
}

const SIZE = { sm: 'h-8 w-8', md: 'h-9 w-9', lg: 'h-11 w-12' };
const TONE = {
  neutral: 'glass-btn text-zinc-200 hover:text-white',
  violet: 'glass-btn text-accent-pale hover:text-white',
  rose: 'glass-btn-rose text-rose-300 hover:text-rose-200',
};

/** Icon-only glass button. The caller sets the icon size and runs its own haptics. */
export function IconButton({ icon, label, size = 'sm', active, tone = 'neutral', onClick }: IconButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={`flex shrink-0 items-center justify-center rounded-xl active:scale-95 ${SIZE[size]} ${
        active ? 'glass-pill-violet text-accent-light' : TONE[tone]
      }`}
    >
      {icon}
    </button>
  );
}
