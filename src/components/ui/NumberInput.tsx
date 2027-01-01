import { useState, type InputHTMLAttributes, type Ref } from 'react';

interface NumberInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'type' | 'inputMode'> {
  value: string | number;
  onChange: (value: string) => void;
  /** Whole numbers only */
  whole?: boolean;
  ref?: Ref<HTMLInputElement>;
}

/** Keeps digits and one decimal point; a comma counts as the point. */
const clean = (raw: string, whole: boolean) => {
  const [int = '', ...rest] = raw.replace(/,/g, '.').replace(/[^\d.]/g, '').split('.');
  return whole || rest.length === 0 ? int : `${int}.${rest.join('')}`;
};

/**
 * The one number field of the app, without a style of its own. The browser's `type="number"` also
 * takes "e", "+" and "-" and hides what was typed; here only a number can go in.
 */
export function NumberInput({ value, onChange, whole = false, onBlur, ref, ...input }: NumberInputProps) {
  // What was typed stays as typed ("1." or empty) while it means the same number as the value
  const [draft, setDraft] = useState<string | null>(null);
  const outer = String(value ?? '');
  const shown = draft !== null && (Number(draft) || 0) === (Number(outer) || 0) ? draft : outer;

  return (
    <input
      maxLength={8}
      autoComplete="off"
      {...input}
      ref={ref}
      type="text"
      data-number
      inputMode={whole ? 'numeric' : 'decimal'}
      value={shown}
      onChange={(e) => {
        const next = clean(e.target.value, whole);
        setDraft(next);
        onChange(next);
      }}
      onBlur={(e) => {
        setDraft(null);
        onBlur?.(e);
      }}
    />
  );
}
