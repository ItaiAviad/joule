import type { ComponentProps } from 'react';

interface TextFieldProps extends Omit<ComponentProps<'input'>, 'onChange' | 'value' | 'className'> {
  value: string;
  onChange: (value: string) => void;
  /** Says "optional" while the field is empty */
  optional?: boolean;
}

/** Text field with its name as the placeholder. Hebrew starts at the right edge, English at the left one. */
export function TextField({ value, onChange, optional, ...input }: TextFieldProps) {
  const hint = optional && !value;
  return (
    <div className="relative min-w-0 flex-1">
      <input
        dir="auto"
        type="text"
        {...input}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`glass-input h-12 w-full rounded-xl pl-3.5 text-sm text-white placeholder:text-zinc-500 ${hint ? 'pr-16' : 'pr-3.5'}`}
      />
      {hint && (
        <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[0.7rem] text-zinc-600">
          optional
        </span>
      )}
    </div>
  );
}
