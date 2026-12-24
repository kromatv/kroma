// @vitest-environment jsdom

import {
  KitProvider,
  type ThemeMode,
  ThemeProvider,
  useStyleRuntime,
  useTheme,
} from '@kromatv/ui/kit';
import { act, render } from '@testing-library/react';
import { useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MOBILE, MOBILE_LIGHT, mobileTheme } from '#mobile/lib/theme';
import { useSystemLook } from './system-look.hook';

const phone = vi.hoisted(() => ({ os: 'ios', told: vi.fn() }));

vi.mock('#ui/lib/platform', () => ({ WEB: false }));
vi.mock('react-native', async (importOriginal) => {
  const native = await importOriginal<typeof import('react-native')>();
  return {
    ...native,
    Appearance: { ...native.Appearance, setColorScheme: phone.told },
    Platform: {
      ...native.Platform,
      get OS() {
        return phone.os;
      },
    },
  };
});

const page: { pick(mode: ThemeMode): void; ground: string } = { pick: () => undefined, ground: '' };

function Page() {
  const runtime = useStyleRuntime();
  const { colors } = useTheme();
  useEffect(() => {
    page.pick = runtime.setMode;
    page.ground = colors.bg;
  });
  return null;
}

function App() {
  useSystemLook();
  return (
    <ThemeProvider theme={mobileTheme(useTheme())}>
      <Page />
    </ThemeProvider>
  );
}

function open(ground: ThemeMode) {
  render(
    <KitProvider config={{ ground }}>
      <App />
    </KitProvider>,
  );
}

beforeEach(() => {
  phone.os = 'ios';
  phone.told.mockClear();
});

describe('the ground of the app and of what the phone draws over it', () => {
  it.each([
    ['light', 'light'],
    ['dark', 'dark'],
    ['system', 'unspecified'],
  ] as const)('tells the phone about a %s app', (ground, told) => {
    open(ground);

    expect(phone.told.mock.lastCall).toEqual([told]);
  });

  it('follows a ground picked on a page', () => {
    open('dark');
    const before = page.ground;

    act(() => page.pick('light'));

    expect(before).toBe(MOBILE.colors.bg);
    expect(page.ground).toBe(MOBILE_LIGHT.colors.bg);
    expect(phone.told.mock.lastCall).toEqual(['light']);
  });

  it('tells nothing to a browser, which has no such thing', () => {
    phone.os = 'web';

    open('light');

    expect(phone.told).not.toHaveBeenCalled();
  });
});
