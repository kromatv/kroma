// @vitest-environment jsdom

import { useTheme } from '@kromatv/ui/kit';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RootStack } from '#mobile/components/root-stack.component';
import { MOBILE, MOBILE_KIDS, MOBILE_LIGHT } from '#mobile/lib/theme';

interface NavigatorTheme {
  dark: boolean;
  colors: { primary: string; background: string; card: string; text: string };
}

const router = vi.hoisted(() => {
  const themes: NavigatorTheme[] = [];
  const grounds: string[] = [];
  const options: unknown[] = [];
  return { themes, grounds, options };
});

vi.mock('#ui/lib/platform', () => ({ WEB: false }));
vi.mock('expo-router', () => ({
  DefaultTheme: { dark: false, colors: { background: 'rgb(242, 242, 242)' }, fonts: {} },
  ThemeProvider: ({ value, children }: { value: NavigatorTheme; children: ReactNode }) => {
    router.themes.push(value);
    return children;
  },
  Stack: ({ screenOptions }: { screenOptions: unknown }) => {
    router.grounds.push(useTheme().colors.bg);
    router.options.push(screenOptions);
    return null;
  },
}));

beforeEach(() => {
  router.themes.length = 0;
  router.grounds.length = 0;
  router.options.length = 0;
});

describe("the app's outermost navigator", () => {
  it.each([
    ['dark', MOBILE, true],
    ['light', MOBILE_LIGHT, false],
    ['Kids', MOBILE_KIDS, true],
  ])('paints the %s ground behind its pages', (_name, theme, dark) => {
    render(<RootStack theme={theme} orientation="portrait" />);

    expect(router.themes.at(-1)).toMatchObject({
      dark,
      colors: {
        primary: theme.colors.text,
        background: theme.colors.bg,
        card: theme.colors.surface1,
        text: theme.colors.text,
      },
    });
  });

  it('draws its pages on the ground it paints behind them', () => {
    render(<RootStack theme={MOBILE_LIGHT} orientation="portrait" />);

    expect(router.grounds.at(-1)).toBe(router.themes.at(-1)?.colors.background);
  });

  it('turns to the sides it is given, with no header of its own', () => {
    render(<RootStack theme={MOBILE} orientation="all" />);

    expect(router.options.at(-1)).toEqual({
      headerShown: false,
      animation: 'fade',
      orientation: 'all',
    });
  });
});
