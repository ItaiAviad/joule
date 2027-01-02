import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { glideFrom } from './glide';
import { listenSideDrag, slideMs, SLIDE_EASING, SLIDE_TAP_MS, swipeCommits } from './sideDrag';

/** Between the two panes; the same as the two side margins of a sheet, so the next one waits at its edge */
export const PANE_GAP = 32;

/**
 * Two panes of a sheet side by side, moved like the pages: a swipe drags both, a tap slides them.
 * They move by refs only, so a drag causes no render. Rows that have their own action to one side
 * keep that side (`data-no-tab-swipe`).
 */
export function usePaneSwipe(resetKey?: number): {
  rootRef: RefObject<HTMLDivElement | null>;
  trackRef: RefObject<HTMLDivElement | null>;
  /** The pane in place: 0 is the left one */
  pane: 0 | 1;
  /** Where it goes: changes as the move starts */
  target: 0 | 1;
  slideTo: (pane: 0 | 1) => void;
} {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [pane, setPane] = useState<0 | 1>(0);
  const [target, setTarget] = useState<0 | 1>(0);
  const paneRef = useRef(pane);
  paneRef.current = pane;
  const timer = useRef(0);
  /** How much lower the next pane sits, so that it starts at its top while the list is scrolled */
  const lowered = useRef(0);

  const body = () => rootRef.current?.closest<HTMLElement>('[data-sheet-body]') ?? null;
  const other = () => trackRef.current?.children[1 - paneRef.current] as HTMLElement | undefined;

  /** Shows the other pane beside this one */
  const uncover = () => {
    const el = other();
    const track = trackRef.current;
    if (!el || !track || el.dataset.shown !== undefined) return;
    const top = body()?.getBoundingClientRect().top ?? 0;
    lowered.current = Math.max(0, Math.round(top + 4 - track.getBoundingClientRect().top));
    el.dataset.shown = '';
    el.style.translate = `0 ${lowered.current}px`;
  };

  const clear = () => {
    window.clearTimeout(timer.current);
    timer.current = 0;
    const track = trackRef.current;
    if (!track) return;
    track.style.transition = 'none';
    track.style.transform = '';
    for (const el of track.children as HTMLCollectionOf<HTMLElement>) {
      delete el.dataset.shown;
      el.style.translate = '';
    }
  };

  const settle = (to: 0 | 1, ms: number) => {
    const track = trackRef.current;
    if (!track) return;
    uncover();
    setTarget(to);
    const step = track.clientWidth + PANE_GAP;
    const x = to === paneRef.current ? 0 : to === 1 ? -step : step;
    track.style.transition = `transform ${ms}ms ${SLIDE_EASING}`;
    track.style.transform = `translate3d(${x}px, 0, 0)`;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => (to === paneRef.current ? clear() : setPane(to)), ms + 20);
  };

  // The new pane is in place: put the track back and trade the offset for a scroll position, in one frame
  useLayoutEffect(() => {
    const down = lowered.current;
    lowered.current = 0;
    clear();
    const el = body();
    if (!el || !down) return;
    const wanted = el.scrollTop - down;
    el.scrollTop = wanted;
    const missed = wanted - el.scrollTop;
    if (missed > 1) for (const child of el.children) glideFrom(child, `translate3d(0, ${-missed}px, 0)`);
  }, [pane]);

  useEffect(() => {
    lowered.current = 0;
    clear();
    setPane(0);
    setTarget(0);
  }, [resetKey]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let width = 0;
    const stop = listenSideDrag(root, {
      accept: () => timer.current === 0,
      start: (dx, touched) => {
        if (dx < 0 !== (paneRef.current === 0)) return false;
        // To the right a food logs itself; once it moves, it keeps the whole touch
        const row = touched?.closest<HTMLElement>('[data-no-tab-swipe="true"]');
        if (row && (dx > 0 || row.dataset.dragged !== undefined)) return false;
        width = trackRef.current?.clientWidth ?? 0;
        uncover();
        return true;
      },
      move: (dx) => {
        const track = trackRef.current;
        if (!track) return;
        const step = width + PANE_GAP;
        const x = paneRef.current === 0 ? Math.min(0, Math.max(-step, dx)) : Math.max(0, Math.min(step, dx));
        track.style.transition = 'none';
        track.style.transform = `translate3d(${x}px, 0, 0)`;
      },
      end: (dx, fast) => {
        const from = paneRef.current;
        const commit = dx < 0 === (from === 0) && swipeCommits(dx, width, fast);
        const step = width + PANE_GAP;
        settle(commit ? ((1 - from) as 0 | 1) : from, slideMs(commit ? step - Math.abs(dx) : Math.abs(dx), step));
      },
    });
    return () => {
      stop();
      window.clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { rootRef, trackRef, pane, target, slideTo: (to) => settle(to, SLIDE_TAP_MS) };
}
