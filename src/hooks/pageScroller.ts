export const PAGE_SCROLLER_ID = 'joule-page-scroller';

/** What scrolls the pages: the document on a phone, the phone frame on a desktop. Never use `window` for it. */
export function pageScroller(): Element {
  return document.getElementById(PAGE_SCROLLER_ID) ?? document.scrollingElement ?? document.documentElement;
}

/** Top and bottom of the visible page area, in the coordinates of pointer events */
export function pageViewport(): { top: number; bottom: number } {
  const { top, bottom } = document.getElementById(PAGE_SCROLLER_ID)?.getBoundingClientRect() ?? {
    top: 0,
    bottom: window.innerHeight,
  };
  return { top, bottom };
}
