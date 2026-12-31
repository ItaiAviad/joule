import { Fragment, type ReactNode } from 'react';

/**
 * Renders strings containing ` · ` with clean, balanced horizontal breathing room
 * around each middot separator so tight letter-spacing never crowds the dot.
 */
export function renderMiddotText(text: ReactNode, dotClassName = 'text-zinc-500'): ReactNode {
  if (typeof text !== 'string' || !text.includes(' · ')) return text;
  const parts = text.split(' · ');
  return parts.map((part, idx) => (
    <Fragment key={idx}>
      {idx > 0 && <span className={`mx-1.5 ${dotClassName}`}>·</span>}
      {part}
    </Fragment>
  ));
}
