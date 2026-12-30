// @vitest-environment jsdom

import type { Translate } from '@kromatv/i18n';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AMBIENT_MODES, ambientLabel, useAmbientLight, usePlayerAmbient } from './ambient-light';
import { TV_FLAGS, WEB_FLAGS } from '../types';

const t: Translate = (key: string, vars?: unknown) => (vars ? `${key}!` : key);
const IN_PAGE = { surface: 'video', pipActive: false } as const;

describe('useAmbientLight', () => {
  it('glows at a moderate pace until the viewer chooses', () => {
    const { result } = renderHook(() => useAmbientLight());

    expect(result.current.mode).toBe('moderate');
  });

  it('remembers the choice on this device', () => {
    const first = renderHook(() => useAmbientLight());

    act(() => first.result.current.choose('off'));
    const next = renderHook(() => useAmbientLight());

    expect(first.result.current.mode).toBe('off');
    expect(next.result.current.mode).toBe('off');
  });

  it('falls back to the default on a value it does not know', () => {
    localStorage.setItem('kroma.ambientLight', 'disco');

    const { result } = renderHook(() => useAmbientLight());

    expect(result.current.mode).toBe('moderate');
  });

  it('falls back to the default where the device refuses to be read', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    const { result } = renderHook(() => useAmbientLight());

    expect(result.current.mode).toBe('moderate');
  });
});

describe('ambientLabel', () => {
  it('names every choice in the order the settings list them', () => {
    expect(AMBIENT_MODES.map((mode) => ambientLabel(t, mode))).toEqual([
      'player.ambientOff',
      'player.ambientSubtle',
      'player.ambientModerate',
      'player.ambientHigh',
      'player.ambientIntense',
    ]);
  });
});

describe('usePlayerAmbient', () => {
  it('offers the glow over an in-page video on the web', () => {
    const { result } = renderHook(() => usePlayerAmbient(WEB_FLAGS, IN_PAGE));

    expect(result.current.mode).toBe('moderate');
    expect(result.current.light?.mode).toBe('moderate');
  });

  it('offers nothing on a television', () => {
    const { result } = renderHook(() => usePlayerAmbient(TV_FLAGS, IN_PAGE));

    expect(result.current).toEqual({ mode: 'off' });
  });

  it('offers nothing over a plane the page cannot read', () => {
    const { result } = renderHook(() =>
      usePlayerAmbient(WEB_FLAGS, { surface: 'avplay', pipActive: false }),
    );

    expect(result.current).toEqual({ mode: 'off' });
  });

  it('puts the glow out while the picture is in its own window, and keeps the setting', () => {
    const { result } = renderHook(() =>
      usePlayerAmbient(WEB_FLAGS, { surface: 'video', pipActive: true }),
    );

    expect(result.current.mode).toBe('off');
    expect(result.current.light?.mode).toBe('moderate');
  });
});
