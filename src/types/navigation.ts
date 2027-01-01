export type NavTabId = 'log' | 'body' | 'recipes' | 'settings';

export const NAV_TABS: readonly NavTabId[] = ['log', 'body', 'recipes', 'settings'];

/**
 * Tabs in the dock, in the user's order. Only More is required: every other page is reachable from it.
 * Nutrition was a page until it moved into the Log; a dock that had it gets Recipes for it.
 */
export function resolveNavTabs(pinned?: readonly string[]): NavTabId[] {
  const saved: readonly string[] = pinned?.length ? [...pinned] : NAV_TABS;
  const tabs = new Set(saved.filter((t): t is NavTabId => NAV_TABS.includes(t as NavTabId)));
  if (saved.includes('nutrients') && !tabs.has('recipes')) {
    tabs.delete('settings');
    tabs.add('recipes');
  }
  tabs.add('settings');
  return [...tabs];
}

/** The page the app opens on, and where system back ends: the first tab that is not More. */
export function startTab(tabs: NavTabId[]): NavTabId {
  return tabs.find((t) => t !== 'settings') ?? 'settings';
}
