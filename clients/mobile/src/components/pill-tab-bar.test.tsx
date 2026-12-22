// @vitest-environment jsdom

import { declared, onScreen } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { Platform, Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, right: 0, bottom: 34, left: 0 }),
}));
vi.mock('expo-haptics', () => ({ selectionAsync: vi.fn() }));
vi.mock('#mobile/components/cast/cast-mini-bar.component', () => ({
  CastMiniBar: () => <Text>playing on a television</Text>,
}));

const { PillTabBar } = await import('./pill-tab-bar.component');

const NAMES = ['index', 'search', 'profile'];

function tabs() {
  return {
    state: { index: 0, routes: NAMES.map((name) => ({ key: name, name })) },
    descriptors: Object.fromEntries(NAMES.map((name) => [name, { options: { title: name } }])),
    emitter: { emit: vi.fn(() => ({ defaultPrevented: false })) },
    navigateToTab: vi.fn(),
  };
}

afterEach(() => {
  cleanup();
  Reflect.set(Platform, 'OS', 'web');
});

describe('<PillTabBar>', () => {
  it('spans the pill across the foot of the screen', () => {
    render(onScreen(<PillTabBar {...tabs()} />));

    const shadow = screen.getByRole('tablist').parentElement;
    expect(shadow && declared(shadow, 'align-self')).toBe('stretch');
  });

  it('leaves the casting strip the width of the pill', () => {
    render(onScreen(<PillTabBar {...tabs()} />));

    const dock = screen.getByText('playing on a television').parentElement;
    expect(dock && declared(dock, 'align-items')).toBe('stretch');
  });

  it('frosts the pill on iOS only', () => {
    render(onScreen(<PillTabBar {...tabs()} />));
    const plain = screen.getByRole('tablist').childElementCount;
    cleanup();
    Reflect.set(Platform, 'OS', 'ios');

    render(onScreen(<PillTabBar {...tabs()} />));

    expect(screen.getByRole('tablist').childElementCount).toBe(plain + 1);
  });
});
