// @vitest-environment jsdom

import { layout, onScreen } from '@kromatv/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TabBarTabs } from '#mobile/components/tab-pill.component';
import { BarColumnContext } from '#mobile/lib/bar-column';

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 84, bottom: 34, left: 0 }),
}));
const haptic = vi.hoisted(() => vi.fn());

vi.mock('expo-haptics', () => ({ selectionAsync: haptic }));

const { SideTabBar } = await import('./side-tab-bar.component');

afterEach(cleanup);

const NAMES = ['index', 'search', 'profile'];

function tabs(shown: string) {
  return {
    state: { index: NAMES.indexOf(shown), routes: NAMES.map((name) => ({ key: name, name })) },
    descriptors: Object.fromEntries(NAMES.map((name) => [name, { options: { title: name } }])),
    emitter: { emit: vi.fn(() => ({ defaultPrevented: false })) },
    navigateToTab: vi.fn(),
  };
}

const COLUMN = { edge: 'right', width: 84 } as const;

function inColumn(bar: Readonly<TabBarTabs>) {
  render(
    onScreen(
      <BarColumnContext value={COLUMN}>
        <SideTabBar {...bar} />
      </BarColumnContext>,
    ),
  );
}

describe('<SideTabBar>', () => {
  it('stands at the foot of the bar column on the right edge, as wide as the column', () => {
    inColumn(tabs('index'));

    const dock = screen.getByRole('tablist').parentElement?.parentElement;
    expect(dock && getComputedStyle(dock)).toMatchObject({
      right: '0px',
      width: '84px',
      bottom: '42px',
    });
  });

  it('stacks the tabs in a column', () => {
    inColumn(tabs('index'));

    expect(getComputedStyle(screen.getByRole('tablist')).flexDirection).toBe('column');
  });

  it('opens the tab pressed', () => {
    const bar = tabs('index');
    inColumn(bar);

    fireEvent.click(screen.getByRole('tab', { name: 'search' }));

    expect(bar.navigateToTab).toHaveBeenCalledWith('search');
  });

  it('draws nothing where the screen has no bar column', () => {
    render(onScreen(<SideTabBar {...tabs('index')} />));

    expect(screen.queryByRole('tablist')).toBeNull();
  });

  it('draws each tab with the glyph it was given, named by its route without a title', () => {
    const glyph = vi.fn(() => null);
    const bar = {
      ...tabs('index'),
      descriptors: {
        index: { options: { title: 'index' } },
        search: { options: { tabBarIcon: glyph } },
        profile: { options: { title: 'profile' } },
      },
    };

    inColumn(bar);

    expect(screen.getByRole('tab', { name: 'search' })).toBeDefined();
    expect(glyph).toHaveBeenCalledWith(expect.objectContaining({ focused: false, size: 24 }));
  });

  it('keeps the title a screen gave a tab, even an empty one', () => {
    const bar = {
      ...tabs('index'),
      descriptors: { ...tabs('index').descriptors, search: { options: { title: '' } } },
    };

    inColumn(bar);

    expect(screen.queryByRole('tab', { name: 'search' })).toBeNull();
  });

  it('taps the finger at each tab a slide crosses', () => {
    inColumn(tabs('index'));
    const [home, search] = screen.getAllByRole('tab');
    layout(home, { x: 6, y: 6, width: 44, height: 44 });
    layout(search, { x: 6, y: 50, width: 44, height: 44 });
    const finger = (y: number) => {
      const point = { identifier: 1, pageX: 20, pageY: y, clientX: 20, clientY: y, target: home };
      return { touches: [point], changedTouches: [point] };
    };

    fireEvent.touchStart(home, finger(20));
    fireEvent.touchMove(home, finger(40));
    fireEvent.touchMove(home, finger(75));

    expect(haptic).toHaveBeenCalled();
  });
});
