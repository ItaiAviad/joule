import { describe, expect, it } from 'vitest';
import { resolveNavTabs, startTab } from '@/types/dashboard';

describe('nav tabs', () => {
  it('opens on Log by default and leaves Home out of the dock', () => {
    const tabs = resolveNavTabs();
    expect(tabs).toEqual(['log', 'body', 'recipes', 'settings']);
    expect(startTab(tabs)).toBe('log');
  });

  it('keeps a saved order, including Home, and always has More', () => {
    expect(resolveNavTabs(['dashboard', 'log'])).toEqual(['dashboard', 'log', 'settings']);
    expect(startTab(resolveNavTabs(['dashboard', 'log', 'settings']))).toBe('dashboard');
  });

  it('puts Recipes in the dock for the old Nutrition page', () => {
    expect(resolveNavTabs(['log', 'nutrients', 'body', 'settings'])).toEqual(['log', 'body', 'recipes', 'settings']);
    expect(resolveNavTabs(['recipes', 'nutrients', 'log', 'settings'])).toEqual(['recipes', 'log', 'settings']);
  });

  it('never starts on More unless it is the only tab', () => {
    expect(startTab(resolveNavTabs(['settings', 'body']))).toBe('body');
    expect(startTab(resolveNavTabs(['settings']))).toBe('settings');
  });
});
