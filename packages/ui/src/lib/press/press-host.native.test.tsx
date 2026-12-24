// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PressHostProps } from './press-host-types';

const device = vi.hoisted(() => ({ OS: 'android' }));
const given = vi.hoisted((): { config: object; view: object } => ({ config: {}, view: {} }));

vi.mock('react-native', () => ({
  Platform: device,
  usePressability: (config: object) => {
    given.config = config;
    return { onClick: 'pressed', onFocus: 'focused' };
  },
}));
vi.mock('#ui/lib/motion/animated-host', () => ({
  MovingView: (view: object) => {
    given.view = view;
    return null;
  },
}));

afterEach(cleanup);

beforeEach(() => {
  vi.resetModules();
});

async function pressed(os: string, props: Partial<PressHostProps> = {}) {
  device.OS = os;
  const { usePressHost } = await import('./press-host.hook');
  const Host = () => usePressHost({ unfocusable: false, children: null, ...props });
  render(<Host />);
  return given;
}

describe('the view a control is pressed on', () => {
  it("follows React Native's own press rules", async () => {
    const onPress = vi.fn();
    const { config, view } = await pressed('android', { onPress, hitSlop: 6 });

    expect(config).toMatchObject({ onPress, hitSlop: 6 });
    expect(view).toMatchObject({ accessible: true, onClick: 'pressed', hitSlop: 6 });
  });

  it('hands the platform what the press rules answer, never the handlers they call', async () => {
    const { view } = await pressed('android', { onPress: vi.fn(), onFocus: vi.fn() });

    expect(view).not.toHaveProperty('onPress');
    expect(view).toMatchObject({ onFocus: 'focused' });
  });

  it.each([
    ['android', 'focusable'],
    ['ios', 'isTVSelectable'],
  ])('tells %s whether it may take the focus', async (os, prop) => {
    expect((await pressed(os)).view).toHaveProperty(prop, true);
    expect((await pressed(os, { unfocusable: true })).view).toHaveProperty(prop, false);
  });
});
