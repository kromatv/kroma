// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { color, KROMA, KROMA_LIGHT } from '#ui/core';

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
  it('draws the regular glass in the light scheme for a light ground', async () => {
    const { expoGlass, drawn } = await glassOn({ liquidGlass: true, api: true });
    const Glass = expoGlass ?? (() => null);

    render(<Glass tint="light" />);

    expect(drawn.mock.calls[0]?.[0]).toMatchObject({
      glassEffectStyle: 'regular',
      colorScheme: 'light',
    });
  });

  it('washes a light glass with the light ground', async () => {
    const { expoGlass, drawn } = await glassOn({ liquidGlass: true, api: true });
    const Glass = expoGlass ?? (() => null);

    render(<Glass tint="light" />);

    expect(drawn.mock.calls[0]?.[0]?.tintColor).toBe(color('surface1/55', KROMA_LIGHT));
  });

  it('washes a dark glass with the dark ground', async () => {
    const { expoGlass, drawn } = await glassOn({ liquidGlass: true, api: true });
    const Glass = expoGlass ?? (() => null);

    render(<Glass tint="dark" />);

    expect(drawn.mock.calls[0]?.[0]?.tintColor).toBe(color('surface1/55', KROMA));
  });

  it('leaves the glass the system follows untinted', async () => {
    const { expoGlass, drawn } = await glassOn({ liquidGlass: true, api: true });
    const Glass = expoGlass ?? (() => null);

    render(<Glass tint="systemMaterial" />);

    expect(drawn.mock.calls[0]?.[0]?.tintColor).toBeUndefined();
  });

  it('draws the dark scheme for a dark ground', async () => {
    const { expoGlass, drawn } = await glassOn({ liquidGlass: true, api: true });
    const Glass = expoGlass ?? (() => null);

    render(<Glass tint="dark" />);

    expect(drawn.mock.calls[0]?.[0]).toMatchObject({ colorScheme: 'dark' });
  });

  it('follows the system for any other tint', async () => {
    const { expoGlass, drawn } = await glassOn({ liquidGlass: true, api: true });
    const Glass = expoGlass ?? (() => null);

    render(<Glass tint="systemMaterial" />);

    expect(drawn.mock.calls[0]?.[0]).toMatchObject({ colorScheme: 'auto' });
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
