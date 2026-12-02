// @vitest-environment jsdom

import { I18nProvider, useT } from '@kromatv/ui';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { themeEntry } from './theme-entry';

function wrapper({ children }: Readonly<{ children: ReactNode }>) {
  return <I18nProvider locale="en">{children}</I18nProvider>;
}

const english = () => renderHook(() => useT(), { wrapper }).result.current;

describe("the More entry for a series' theme song", () => {
  it('mutes the theme while it plays', () => {
    const toggle = vi.fn();

    const entry = themeEntry(english(), { active: true, muted: false, toggle });
    entry?.onSelect();

    expect(entry).toMatchObject({ key: 'theme', icon: 'volume-off', label: 'Mute theme music' });
    expect(toggle).toHaveBeenCalled();
  });

  it('plays the theme again once muted', () => {
    const entry = themeEntry(english(), { active: true, muted: true, toggle: vi.fn() });

    expect(entry).toMatchObject({ icon: 'volume', label: 'Play theme music' });
  });

  it('is left out while the series has no theme playing', () => {
    expect(themeEntry(english(), { active: false, muted: false, toggle: vi.fn() })).toBeNull();
  });
});
