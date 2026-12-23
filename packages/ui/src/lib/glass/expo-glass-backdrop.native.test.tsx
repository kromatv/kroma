// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  cleanup();
  vi.doUnmock('expo-glass-effect');
});

interface GlassProps {
  glassEffectStyle?: string;
  colorScheme?: string;
  tintColor?: string;
}

async function glassOn(device: { liquidGlass: boolean; api: boolean }) {
  vi.resetModules();
  const drawn = vi.fn((_props: GlassProps) => null);
  vi.doMock('expo-glass-effect', () => ({
    GlassView: drawn,
    isLiquidGlassAvailable: () => device.liquidGlass,
    isGlassEffectAPIAvailable: () => device.api,
  }));
  const { expoGlass } = await import('./expo-glass-backdrop');
  return { expoGlass, drawn };
}

describe('expoGlass', () => {
  it('draws the regular glass in the ground and the wash it is handed', async () => {
    const { expoGlass, drawn } = await glassOn({ liquidGlass: true, api: true });
    const Glass = expoGlass ?? (() => null);

    render(<Glass tint="light" wash="rgba(255, 254, 251, 0.55)" />);

    expect(drawn.mock.calls[0]?.[0]).toMatchObject({
      glassEffectStyle: 'regular',
      colorScheme: 'light',
      tintColor: 'rgba(255, 254, 251, 0.55)',
    });
  });

  it('is undefined on a device without Liquid Glass', async () => {
    const { expoGlass } = await glassOn({ liquidGlass: false, api: true });

    expect(expoGlass).toBeUndefined();
  });

  it('is undefined where the glass API is missing', async () => {
    const { expoGlass } = await glassOn({ liquidGlass: true, api: false });

    expect(expoGlass).toBeUndefined();
  });
});
