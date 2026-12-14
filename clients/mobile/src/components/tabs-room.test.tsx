// @vitest-environment jsdom

import { Text, useSidebar } from '@kromatv/ui/kit';
import { layout, onScreen } from '@kromatv/ui/testing';
import { act, cleanup, render, screen } from '@testing-library/react';
import { use } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NavBesideContext, usePageWidth } from '#mobile/lib/layout';

const cast = vi.hoisted(() => vi.fn(() => null));

vi.mock('react-native-safe-area-context', async () => {
  const { createContext, use: read } = await import('react');
  const SafeAreaInsetsContext = createContext({ top: 24, right: 0, bottom: 20, left: 44 });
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
    <Text>{`left ${insets.left}, top ${insets.top}, beside ${beside}, page ${page}, folded ${folded}`}</Text>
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
  cast.mockClear();
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document.documentElement, 'clientWidth');
  window.dispatchEvent(new Event('resize'));
});

describe('<TabsRoom>', () => {
  it('folds the sidebar to a rail on a tablet held upright', () => {
    windowWidth(820);

    inRoom(820);

    expect(screen.getByText('left 0, top 24, beside 81, page 739, folded true')).toBeDefined();
  });

  it('opens the whole sidebar from a laptop width', () => {
    windowWidth(1440);

    inRoom(1440);

    expect(screen.getByText('left 0, top 24, beside 257, page 1183, folded false')).toBeDefined();
  });

  it('leaves a phone its whole width and its insets', () => {
    windowWidth(393);

    inRoom(393);

    expect(screen.getByText('left 44, top 24, beside 0, page 393, folded false')).toBeDefined();
  });

  it('docks the cast bar beside the sidebar', () => {
    windowWidth(820);

    inRoom(820);

    expect(cast).toHaveBeenCalled();
  });

  it('leaves the cast bar to the tab bar on a phone', () => {
    windowWidth(393);

    inRoom(393);

    expect(cast).not.toHaveBeenCalled();
  });
});
