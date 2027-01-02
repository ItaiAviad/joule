import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { glideEdge, glideFrom, glidingMatrix, restingRect } from '@/hooks/glide';

/** Everything after an element on its sheet: its later siblings and those of its parents */
function below(el: Element, body: Element | null): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (let n: Element | null = el; n && n !== body; n = n.parentElement) {
    for (let next = n.nextElementSibling; next; next = next.nextElementSibling) {
      if (next instanceof HTMLElement) found.push(next);
    }
  }
  return found;
}

/**
 * Options that open in place inside a sheet. The layout changes once; then all that is below glides down
 * and uncovers them, or glides back over them. Its parent needs `relative`, what is below a background.
 */
export function Reveal({ open, children }: { open: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const edge = useRef<Animation | null>(null);
  const was = useRef(open);
  // Stays until it is covered again, with the content it had
  const [present, setPresent] = useState(open);
  const content = useRef(children);
  if (open) {
    content.current = children;
    if (!present) setPresent(true);
  }
  const body = () => ref.current?.closest('[data-sheet-body]') ?? null;
  const scrollBefore = body()?.scrollTop ?? 0;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || was.current === open) return;
    was.current = open;
    el.style.width = open ? '' : `${restingRect(el.parentElement!).width}px`;
    const height = el.offsetHeight + (parseFloat(getComputedStyle(el).marginBottom) || 0);
    const sheet = body();

    let shift = 0;
    for (const next of below(el, sheet)) {
      shift = (open ? -height : height) + (glidingMatrix(next)?.m42 ?? 0);
      glideFrom(next, `translate3d(0, ${shift}px, 0)`);
    }
    const cut = open ? 0 : height;
    edge.current?.cancel();
    const moving = glideEdge(el, cut - shift, cut);
    edge.current = moving;
    if (!open) moving.onfinish = () => setPresent(false);

    // A shorter sheet can move its scroll position: it glides there
    const scrolled = (sheet?.scrollTop ?? 0) - scrollBefore;
    if (sheet && Math.abs(scrolled) > 0.5) {
      for (const part of sheet.children) glideFrom(part, `translate3d(0, ${scrolled}px, 0)`);
    }
  });

  if (!present && !open) return null;
  return (
    <div ref={ref} inert={!open} className={open ? undefined : 'absolute'}>
      {content.current}
    </div>
  );
}
