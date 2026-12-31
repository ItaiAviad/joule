import type { ReactNode } from 'react';
import { Check } from 'lucide-react';

interface SubmitButtonProps {
  /** Names the action for screen readers */
  label: string;
  /** Id of the form to submit; without it, `onClick` runs */
  form?: string;
  onClick?: () => void;
  disabled?: boolean;
  /** `secondary` for a second save action beside the main one */
  tone?: 'primary' | 'secondary';
  /** Replaces the check mark, for buttons that also show text */
  children?: ReactNode;
}

/** The one button that saves a sheet. Goes in the sheet `footer`, alone or between `FooterIconButton`s. */
export function SubmitButton({ label, form, onClick, disabled, tone = 'primary', children }: SubmitButtonProps) {
  return (
    <button
      type={form ? 'submit' : 'button'}
      form={form}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={`flex h-12 w-full min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold text-white active:scale-[0.98] disabled:opacity-40 ${
        tone === 'primary' ? 'glass-accent-violet' : 'glass-btn'
      }`}
    >
      {children ?? <Check className="h-5 w-5 stroke-[2.6]" />}
    </button>
  );
}
