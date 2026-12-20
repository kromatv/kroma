// @vitest-environment jsdom

import { Text, useSidebar } from '@kromatv/ui/kit';
import { declared, layout, onScreen } from '@kromatv/ui/testing';
import { act, cleanup, render, screen } from '@testing-library/react';
import { createElement, type ReactNode, use } from 'react';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NavBesideContext, usePageWidth } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';

const cast = vi.hoisted(() => vi.fn((): ReactNode => null));
const device = vi.hoisted(() => ({ insets: { top: 24, right: 0, bottom: 20, left: 44 } }));

vi.mock('react-native-safe-area-context', async () => {
  const { createContext, use: read } = await import('react');
  const SafeAreaInsetsContext = createContext(device.insets);
  return { SafeAreaInsetsContext, useSafeAreaInsets: () => read(SafeAreaInsetsContext) };
});
vi.mock('#mobile/components/cast/cast-mini-bar.component', () => ({ CastMiniBar: cast }));

const { TabsRoom } = await import('./tabs-room.component');

function windowWidth(width: number) {
  Object.defineProperty(document.documentElement, 'clientWidth', {
    configurable: true,
    value: width,
  });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

function Page() {
  const insets = useSafeAreaInsets();
  const beside = use(NavBesideContext);
  const page = usePageWidth();
  const { folded } = useSidebar();
  return (
    <Text>{`left ${insets.left}, right ${insets.right}, top ${insets.top}, beside ${beside}, page ${page}, folded ${folded}`}</Text>
  );
}

function inRoom(width: number) {
  const view = render(
    onScreen(
      <TabsRoom>
        <Page />
      </TabsRoom>,
    ),
  );
  const room = [...view.container.querySelectorAll('div')].find(
    (node) => Reflect.get(node, '__reactLayoutHandler') !== undefined,
  );
  layout(room ?? view.container, { width, height: 820 });
}

beforeEach(() => {
  cast.mockReset();
});

function onDuo() {
  Object.assign(device.insets, { left: 0, right: 84, top: 0, bottom: 34 });
  Reflect.set(Platform, 'OS', 'ios');
}

afterEach(() => {
  cleanup();
  Object.assign(device.insets, { top: 24, right: 0, bottom: 20, left: 44 });
  Reflect.set(Platform, 'OS', 'web');
  Reflect.deleteProperty(document.documentElement, 'clientWidth');
  window.dispatchEvent(new Event('resize'));
});

describe('<TabsRoom>', () => {
  it('folds the sidebar to a rail on a tablet held upright', () => {
    windowWidth(820);

    inRoom(820);

    expect(
      screen.getByText('left 0, right 0, top 24, beside 81, page 739, folded true'),
    ).toBeDefined();
  });

  it('opens the whole sidebar from a laptop width', () => {
    windowWidth(1440);

    inRoom(1440);

    expect(
      screen.getByText('left 0, right 0, top 24, beside 257, page 1183, folded false'),
    ).toBeDefined();
  });

  it('leaves a phone its whole width and its insets', () => {
    windowWidth(393);

    inRoom(393);

    expect(
      screen.getByText('left 44, right 0, top 24, beside 0, page 393, folded false'),
    ).toBeDefined();
  });

  it('docks the cast bar beside the sidebar', () => {
    windowWidth(820);

    inRoom(820);

    expect(cast).toHaveBeenCalled();
  });

  it('docks the cast bar just above the foot of the screen', () => {
    cast.mockImplementation(() => createElement('span', null, 'cast bar'));
    windowWidth(820);

    inRoom(820);

    const dock = screen.getByText('cast bar').parentElement?.parentElement;
    expect(dock && declared(dock, 'bottom')).toBe(`${20 + spacing.sm}px`);
  });

  it('leaves the cast bar to the tab bar on a phone', () => {
    windowWidth(393);

    inRoom(393);

    expect(cast).not.toHaveBeenCalled();
  });

  it('leaves the bar column beside a closed iPhone Duo to the tab bar', () => {
    onDuo();
    windowWidth(466);

    inRoom(466);

    expect(
      screen.getByText('left 0, right 0, top 0, beside 84, page 382, folded false'),
    ).toBeDefined();
  });

  it('keeps no sidebar beside the open screen when its bars stand in a column', () => {
    onDuo();
    windowWidth(951);

    inRoom(951);

    expect(
      screen.getByText('left 0, right 0, top 0, beside 84, page 867, folded false'),
    ).toBeDefined();
  });

  it('docks the cast bar under the pages when the tab bar stands in the column', () => {
    onDuo();
    windowWidth(466);

    inRoom(466);

    expect(cast).toHaveBeenCalled();
  });
});
