import { describe, expect, it, vi } from 'vitest';
import { ACCOUNT_TAB, pressTab, TABS, tabIcon, tabTitle } from './tab-destinations';

function tabBar(answer = { defaultPrevented: false }) {
  return {
    emitter: { emit: vi.fn(() => answer) },
    navigateToTab: vi.fn(),
  };
}

describe('pressTab', () => {
  it('lets the listeners hear the press before it opens the tab', () => {
    const bar = tabBar();

    pressTab(bar, { key: 'films-1', focused: false });

    expect(bar.emitter.emit).toHaveBeenCalledWith({
      type: 'tabPress',
      target: 'films-1',
      canPreventDefault: true,
    });
    expect(bar.navigateToTab).toHaveBeenCalledWith('films-1');
  });

  it('only announces a press on the tab already shown', () => {
    const bar = tabBar();

    pressTab(bar, { key: 'films-1', focused: true });

    expect(bar.emitter.emit).toHaveBeenCalledTimes(1);
    expect(bar.navigateToTab).not.toHaveBeenCalled();
  });

  it('stays put when a listener prevented the press', () => {
    const bar = tabBar({ defaultPrevented: true });

    pressTab(bar, { key: 'search-1', focused: false });

    expect(bar.navigateToTab).not.toHaveBeenCalled();
  });
});

describe('the destinations', () => {
  it('draws each one with its own glyph', () => {
    expect(tabIcon('films')).toBe('movie');
    expect(new Set(TABS.map(({ name }) => tabIcon(name))).size).toBe(TABS.length);
  });

  it('has no glyph for a route that is not a tab', () => {
    expect(tabIcon('settings')).toBeUndefined();
  });

  it('counts the account among them', () => {
    expect(TABS.map(({ name }) => name)).toContain(ACCOUNT_TAB);
  });
});

describe('tabTitle', () => {
  it('names a tab, and the first one until one is shown', () => {
    expect(tabTitle('films')).toBe('nav.films');
    expect(tabTitle()).toBe('nav.home');
  });
});
