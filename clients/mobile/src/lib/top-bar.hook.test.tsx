// @vitest-environment jsdom

import { KitProvider } from '@kromatv/ui/kit';
import { cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { NativeStackNavigationOptions } from 'expo-router';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const router = vi.hoisted(() => ({ back: vi.fn(), canGoBack: () => true, replace: vi.fn() }));

vi.mock('expo-router', () => ({ useRouter: () => router }));
vi.mock('react-native-safe-area-context', () => ({}));
vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).reanimatedStub,
);
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

const { useTopBar } = await import('./top-bar.hook');

const stack = { getState: () => ({ routes: [{ key: 'item' }, { key: 'person' }] }) };

function barOver(key: string, glass?: () => null): NativeStackNavigationOptions {
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <KitProvider config={{ glass }}>{children}</KitProvider>
  );
  const { result } = renderHook(useTopBar, { wrapper });
  return result.current({ navigation: stack, route: { key } });
}

const BAR = { canGoBack: false };

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('the bar over a page', () => {
  it('leaves the way back to the system on a page with one behind it', () => {
    const bar = barOver('person');

    expect(bar.headerLeft).toBeUndefined();
    expect(bar.unstable_headerLeftItems).toBeUndefined();
    expect(bar.headerBackButtonMenuEnabled).toBeUndefined();
  });

  it('gives the first page of a stack a way out of it, drawn by the system on iOS', () => {
    const [item] = barOver('item').unstable_headerLeftItems?.(BAR) ?? [];

    expect(item).toMatchObject({
      accessibilityLabel: 'common.back',
      icon: { type: 'sfSymbol', name: 'chevron.backward' },
    });
    if (item?.type === 'button') {
      item.onPress();
    }
    expect(router.back).toHaveBeenCalledOnce();
  });

  it('draws that way out with the kit elsewhere', () => {
    render(<KitProvider config={{}}>{barOver('item').headerLeft?.(BAR)}</KitProvider>);

    fireEvent.click(screen.getByRole('button', { name: 'common.back' }));

    expect(router.back).toHaveBeenCalledOnce();
  });

  it('stands on the ground of the page, and is left as the system draws it where it is glass', () => {
    expect(barOver('person').headerStyle).toHaveProperty('backgroundColor');
    expect(barOver('person', () => null).headerStyle).toBeUndefined();
  });

  it('has the app draw the name of a page, since the system stands a band behind its own', () => {
    const { headerTitle } = barOver('person', () => null);

    render(
      <KitProvider config={{}}>
        {typeof headerTitle === 'function' ? headerTitle({ children: 'Zendaya' }) : headerTitle}
      </KitProvider>,
    );

    expect(screen.getByRole('heading', { name: 'Zendaya' })).toBeTruthy();
  });

  it('asks the system for no band at the top, where it would end on a line', () => {
    const bar = barOver('person', () => null);

    expect(bar.scrollEdgeEffects).toEqual({
      top: 'hidden',
      bottom: 'automatic',
      left: 'automatic',
      right: 'automatic',
    });
    expect(bar.headerShadowVisible).toBe(false);
  });
});
