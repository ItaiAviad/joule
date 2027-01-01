import { Fragment } from 'react';

/** A number with what it stands for under it */
export interface Term {
  value: string;
  name?: string;
}
/** Numbers, signs ("+", "×", "(") and fractions, in reading order */
export type FormulaPart = Term | string | { over: FormulaPart[]; under: FormulaPart[] };

/** Groups that stay on one line: each starts with its "+" or "−" */
const groups = (parts: FormulaPart[]) =>
  parts.reduce<FormulaPart[][]>((out, part) => {
    if (out.length === 0 || part === '+' || part === '−') out.push([]);
    out[out.length - 1]!.push(part);
    return out;
  }, []);

/** A calculation written as on paper: real fraction lines, and a name under every number. */
export function Formula({ parts, result, color }: { parts: FormulaPart[]; result: Term; color?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-2.5 text-center">
      {groups(parts).map((group, i) => (
        <span key={i} className="flex items-center gap-1.5">
          <Parts parts={group} />
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <Sign>=</Sign>
        <Value {...result} color={color} />
      </span>
    </div>
  );
}

function Parts({ parts }: { parts: FormulaPart[] }) {
  return parts.map((part, i) => (
    <Fragment key={i}>
      {typeof part === 'string' ? (
        <Sign>{part}</Sign>
      ) : 'over' in part ? (
        // The margin puts the line at the height of the signs
        <span className="mb-3 inline-flex flex-col items-stretch">
          <span className="flex items-center justify-center gap-1.5 px-1.5 pb-1.5">
            <Parts parts={part.over} />
          </span>
          <span className="flex items-center justify-center gap-1.5 border-t border-zinc-400/70 px-1.5 pt-1.5">
            <Parts parts={part.under} />
          </span>
        </span>
      ) : (
        <Value {...part} />
      )}
    </Fragment>
  ));
}

/** The name hangs under the number without a height of its own in the row, so signs line up with numbers */
function Value({ value, name, color }: Term & { color?: string }) {
  return (
    <span className="inline-flex flex-col items-center">
      <span className="tabular text-[0.95rem] leading-5 font-semibold text-white" style={{ color }}>
        {value}
      </span>
      <span className="h-3 text-[0.62rem] leading-3 whitespace-nowrap text-zinc-400">{name}</span>
    </span>
  );
}

const Sign = ({ children }: { children: string }) => (
  <span className="pb-3 text-[0.95rem] leading-5 text-zinc-500">{children}</span>
);
