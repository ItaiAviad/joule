import type { ReactNode } from 'react';

interface FooterIconButtonProps {
  icon: ReactNode;
  label: string;
  /** `rose` for destructive actions */
  tone?: 'neutral' | 'rose';
  onClick: () => void;
}

/** Secondary action beside a sheet's submit button. Destructive on the left, others on the right. */
export function FooterIconButton({ icon, label, tone = 'neutral', onClick }: FooterIconButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex h-12 w-14 shrink-0 items-center justify-center rounded-2xl active:scale-95 [&>svg]:h-4.5 [&>svg]:w-4.5 ${
        tone === 'rose' ? 'glass-btn-rose text-rose-300' : 'glass-btn text-zinc-200'
      }`}
    >
      {icon}
    </button>
  );
}
