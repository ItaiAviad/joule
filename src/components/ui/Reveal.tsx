import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { glideBetween, glideFrom, glidingMatrix, restingRect } from '@/hooks/glide';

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
 * and uncovers them, or glides back over them. Its parent needs
 * `relative`; what is below needs a background and `will-change-transform`, or its text shifts as the motion ends.
 */
export function Reveal({ open, children }: { open: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const still = useRef<HTMLDivElement | null>(null);
  const moving = useRef<Animation[]>([]);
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
    const gap = parseFloat(getComputedStyle(el).marginBottom) || 0;
    if (open) {
      // Whole pixels of the screen: with a part of one, all text below is drawn a hair higher or lower in the motion
      el.style.height = '';
      const px = window.devicePixelRatio;
      el.style.height = `${Math.ceil((el.getBoundingClientRect().height + gap) * px) / px - gap}px`;
    }
    const height = el.getBoundingClientRect().height + gap;
    // In the motion it is cut where the next element begins: that can start with text that has no background
    el.style.transition = 'none';
    el.style.clipPath = `inset(-30px -30px ${-gap}px)`;

    const sheet = body();
    let shift = 0;
    for (const next of below(el, sheet)) {
      shift = (open ? -height : height) + (glidingMatrix(next)?.m42 ?? 0);
      glideFrom(next, `translate3d(0, ${shift}px, 0)`);
    }
    // The frame moves with what is below and its content moves against it: the content stands still and
    // its lower edge shows or hides. Only transforms, so no part comes a picture later than another.
    const end = open ? 0 : -height;
    moving.current.forEach((a) => a.cancel());
    moving.current = [glideBetween(el, end + shift, end), glideBetween(still.current!, -end - shift, -end)];
    moving.current[0]!.onfinish = () => {
      if (!open) return setPresent(false);
      // In place: the shadow below fades in
      el.style.transition = 'clip-path 160ms';
      el.style.clipPath = 'inset(-30px)';
    };

    // A shorter sheet can move its scroll position: it glides there
    const scrolled = (sheet?.scrollTop ?? 0) - scrollBefore;
    if (sheet && Math.abs(scrolled) > 0.5) {
      for (const part of sheet.children) glideFrom(part, `translate3d(0, ${scrolled}px, 0)`);
    }
  });

  if (!present && !open) return null;
  return (
    <div
      ref={ref}
      inert={!open}
      className={`will-change-transform ${open ? '' : 'absolute'}`}
    >
      <div ref={still} className="will-change-transform">
        {content.current}
      </div>
    </div>
  );
}
