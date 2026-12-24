// @vitest-environment jsdom

import { color, KitProvider } from '@kromatv/ui/kit';
import { cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { NativeStackNavigationOptions } from 'expo-router';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const router = vi.hoisted(() => ({ back: vi.fn(), canGoBack: () => true, replace: vi.fn() }));

vi.mock('expo-router', () => ({ useRouter: () => router }));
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

  it("writes its title in the app's own ink, whichever ground the phone is on", () => {
    const bar = barOver('person', () => null);

    expect(bar.headerTitleStyle).toHaveProperty('color', color('text'));
  });

  it('asks the system for a crisp edge under its title, at the top alone', () => {
    expect(barOver('person').scrollEdgeEffects).toEqual({
      top: 'hard',
      bottom: 'automatic',
      left: 'automatic',
      right: 'automatic',
    });
  });
});
