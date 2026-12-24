import { describe, expect, it, vi } from 'vitest';
import { createStyleRuntime } from './style-runtime';
import { createTheme, KROMA, KROMA_LIGHT } from './theme';

vi.mock('#ui/lib/platform', () => ({ WEB: false }));

const RED = createTheme({ colors: { accent: '#FF0000' } });

const stored = (value: string | null) => ({
  getItem: () => value,
  setItem: vi.fn(),
  removeItem: vi.fn(),
});

describe('a styling root where there is no stylesheet to repaint', () => {
  it('opens on the light theme when the ground is light', () => {
    expect(createStyleRuntime({ ground: 'light' }).theme.activeTheme()).toBe(KROMA_LIGHT);
    expect(createStyleRuntime({ ground: 'dark' }).theme.activeTheme()).toBe(KROMA);
  });

  it('opens on the ground the device remembers', () => {
    const root = createStyleRuntime({ deviceStore: stored('light') });

    expect(root.mode()).toBe('light');
    expect(root.theme.activeTheme()).toBe(KROMA_LIGHT);
  });

  it('opens on the theme it is given whatever the ground', () => {
    const root = createStyleRuntime({ theme: RED, ground: 'light' });

    expect(root.theme.activeTheme()).toBe(RED);
  });

  it('swaps the theme when the ground moves', () => {
    const root = createStyleRuntime({ ground: 'dark' });

    root.setMode('light');
    const light = root.theme.activeTheme();
    root.setMode('dark');

    expect(light).toBe(KROMA_LIGHT);
    expect(root.theme.activeTheme()).toBe(KROMA);
  });

  it('moves the theme of the root around it when it states none', () => {
    const outer = createStyleRuntime({ ground: 'dark' });
    const inner = createStyleRuntime({}, outer);

    inner.setMode('light');

    expect(outer.theme.activeTheme()).toBe(KROMA_LIGHT);
  });

  it('hands a ground picked under a theme of its own to the root around it', () => {
    const outer = createStyleRuntime({ ground: 'dark' });
    const inner = createStyleRuntime({ theme: RED }, outer);

    inner.setMode('light');

    expect(outer.theme.activeTheme()).toBe(KROMA_LIGHT);
    expect(inner.theme.activeTheme()).toBe(RED);
    expect(inner.mode()).toBe('light');
  });

  it('keeps a ground stated beside its theme to itself', () => {
    const outer = createStyleRuntime({ ground: 'dark' });
    const inner = createStyleRuntime({ theme: RED, ground: 'light' }, outer);

    inner.setMode('system');

    expect(outer.mode()).toBe('dark');
  });
});
