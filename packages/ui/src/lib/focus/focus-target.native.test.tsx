import { renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { FocusOwner } from './focus-platform';

const platform = vi.hoisted(() => ({ isTV: true, OS: 'ios' }));
vi.mock('react-native', () => ({
  Platform: platform,
  StyleSheet: {
    absoluteFill: {},
    flatten: (style: unknown) => (Array.isArray(style) ? Object.assign({}, ...style) : style),
  },
}));
vi.mock('./focus-card.component', () => ({ HAS_FOCUS_CARD: true, FocusCard: () => null }));

async function load(os: string) {
  platform.OS = os;
  vi.resetModules();
  const target = await import('./focus-target');
  const native = await import('./native-focus');
  const chrome = await import('./focus-platform');
  return { target, native, chrome };
}

async function focusOn(os: string, focused: boolean, owner: FocusOwner | null = null) {
  const { target, native, chrome } = await load(os);
  const root = renderHook(() => native.useNativeFocusHost(false));
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(
      native.NativeFocusProvider,
      { value: root.result.current.host },
      createElement(chrome.PlatformOwnerProvider, { value: owner }, children),
    );
  return renderHook(() => target.useFocusTarget(focused, 12, 'host'), { wrapper }).result.current;
}

describe('the focus rule on Apple TV', () => {
  it('lets tvOS focus exactly the focused control, without React Native tilting it too', async () => {
    const target = await focusOn('ios', true);

    expect(target.hostProps).toMatchObject({
      isTVSelectable: true,
      hasTVPreferredFocus: true,
      tvParallaxProperties: { enabled: false },
    });
  });

  it('keeps an unfocused control away from tvOS focus', async () => {
    const target = await focusOn('ios', false);

    expect(target.hostProps).toMatchObject({ isTVSelectable: false, hasTVPreferredFocus: false });
  });

  it('asks tvOS for nothing under its own search, and still wears the focus card', async () => {
    const target = await focusOn('ios', true, 'app');

    expect(target.hostProps).toMatchObject({ isTVSelectable: false, hasTVPreferredFocus: false });
    expect(target.overlay).toMatchObject({ props: { holdsFocus: true } });
  });

  it('lays the focus card over the control and leaves Select to the focus owner', async () => {
    const target = await focusOn('ios', true);

    expect(target.overlay).not.toBeNull();
    expect(target.remoteSelects).toBe(true);
  });
});

describe('the focus rule elsewhere', () => {
  it('changes nothing on Android TV', async () => {
    const target = await focusOn('android', true);

    expect(target).toEqual({ hostProps: null, overlay: null, remoteSelects: false });
  });
});

describe('radiusOf', () => {
  it('reads the radius a style declares, through an array', async () => {
    const { target } = await load('ios');

    expect(target.radiusOf([{ padding: 4 }, { borderRadius: 18 }])).toBe(18);
    expect(target.radiusOf({ padding: 4 })).toBe(0);
  });
});
