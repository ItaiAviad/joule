import type { ReactNode } from 'react';
import { Check } from 'lucide-react';

interface SubmitButtonProps {
  /** Names the action for screen readers */
  label: string;
  /** Id of the form to submit; without it, `onClick` runs */
  form?: string;
  onClick?: () => void;
  disabled?: boolean;
  /** Replaces the check mark, for buttons that also show text */
  children?: ReactNode;
}

/** The one button that saves a sheet. Goes in the sheet `footer`, alone or between `FooterIconButton`s. */
export function SubmitButton({ label, form, onClick, disabled, children }: SubmitButtonProps) {
  return (
    <button
      type={form ? 'submit' : 'button'}
      form={form}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="glass-accent-violet flex h-12 w-full min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold text-white active:scale-[0.98] disabled:opacity-40"
    >
      {children ?? <Check className="h-5 w-5 stroke-[2.6]" />}
    </button>
  );
}
