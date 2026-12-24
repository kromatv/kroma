// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStyleRuntime } from './style-runtime';
import { createTheme, KROMA } from './theme';
import { writeMode } from './theme-mode';

const RED = createTheme({ colors: { accent: '#FF0000' } });

afterEach(() => {
  writeMode('system', createStyleRuntime());
});

describe('a styling root of its own', () => {
  it('opens on the ground it is given', () => {
    const root = createStyleRuntime({ ground: 'light' });

    expect(root.mode()).toBe('light');
    expect(root.serverMode()).toBe('light');
  });

  it('opens on the ground the visitor chose, which a server cannot know', () => {
    writeMode('light', createStyleRuntime());

    const root = createStyleRuntime();

    expect(root.mode()).toBe('light');
    expect(root.serverMode()).toBe('system');
  });

  it('wears the house theme until it is given one', () => {
    expect(createStyleRuntime().theme.activeTheme()).toBe(KROMA);
    expect(createStyleRuntime({ theme: RED }).theme.activeTheme()).toBe(RED);
  });

  it('keeps its theme when the ground moves, which the stylesheet repaints by itself', () => {
    const root = createStyleRuntime({ theme: RED, ground: 'dark' });

    root.setMode('light');

    expect(root.mode()).toBe('light');
    expect(root.theme.activeTheme()).toBe(RED);
  });

  it('tells whoever listens that the ground moved, until they stop', () => {
    const root = createStyleRuntime({ ground: 'dark' });
    const heard = vi.fn();
    const stop = root.onModeChange(heard);

    root.setMode('light');
    stop();
    root.setMode('dark');

    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('answers the same scope until its theme changes', () => {
    const root = createStyleRuntime({ ground: 'dark' });
    const before = root.styleScope();
    const again = root.styleScope();

    root.theme.setTheme(RED);

    expect(again).toBe(before);
    expect(root.styleScope()).not.toBe(before);
    expect(root.styleScope()).toEqual({ theme: root.theme, breakpoints: root.breakpoints });
  });

  it('answers a scope nobody can write to, from the first time it is asked', () => {
    const scope = createStyleRuntime({ ground: 'dark' }).styleScope();

    expect(Object.isFrozen(scope)).toBe(true);
  });
});

describe('a styling root inside another', () => {
  it('shares the theme, the ground and the width it is in when it states none', () => {
    const outer = createStyleRuntime({ ground: 'dark' });
    const inner = createStyleRuntime({}, outer);
    const heard = vi.fn();
    outer.onModeChange(heard);

    inner.setMode('light');

    expect(inner.theme).toBe(outer.theme);
    expect(inner.breakpoints).toBe(outer.breakpoints);
    expect([outer.mode(), inner.mode(), inner.serverMode()]).toEqual(['light', 'light', 'dark']);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('hears the ground of the root around it move', () => {
    const outer = createStyleRuntime({ ground: 'dark' });
    const inner = createStyleRuntime({}, outer);
    const heard = vi.fn();
    inner.onModeChange(heard);

    outer.setMode('light');

    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('states a width of its own and keeps the theme around it', () => {
    const outer = createStyleRuntime({ ground: 'dark' });
    const inner = createStyleRuntime({ designWidth: 320 }, outer);

    expect(inner.theme).toBe(outer.theme);
    expect(inner.breakpoints).not.toBe(outer.breakpoints);
    expect(inner.styleScope().breakpoints).toBe(inner.breakpoints);
  });

  it('states a theme of its own and leaves the ground to the root around it', () => {
    const outer = createStyleRuntime({ ground: 'light' });
    const inner = createStyleRuntime({ theme: RED }, outer);

    inner.setMode('dark');

    expect(inner.theme.activeTheme()).toBe(RED);
    expect(inner.breakpoints).toBe(outer.breakpoints);
    expect([outer.mode(), inner.mode(), inner.serverMode()]).toEqual(['dark', 'dark', 'light']);
  });

  it('states a ground of its own, and the root around it keeps its own', () => {
    const outer = createStyleRuntime({ ground: 'dark' });
    const inner = createStyleRuntime({ ground: 'light' }, outer);

    expect(inner.theme).not.toBe(outer.theme);
    expect([outer.mode(), inner.mode(), inner.serverMode()]).toEqual(['dark', 'light', 'light']);
  });
});
