import type { FlagValues } from '@kromatv/client/flags';
import { FlagsProvider } from '@kromatv/core/react';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { choiceItem, type SettingsEntry, toggleItem } from '#tv/shared/settings/items';
import { reactivePref, useStoredPref } from '#tv/shared/settings/store';
import { SettingsRows } from './settings-rows.component';

const inputHost = createInputTestHost();

const render = (ui: ReactElement) => inputHost.render(onScreen(ui));

function show(items: readonly SettingsEntry[]) {
  return render(
    <I18nProvider locale="en">
      <SettingsRows items={items} />
    </I18nProvider>,
  );
}

// The press guard is module state, so it outlives a test.
const perfHudToggle = (id: string, available: boolean) =>
  toggleItem({
    id,
    level: 'device',
    label: 'profileMenu.perfHud',
    icon: 'check',
    available: () => available,
    useValue: () => [false, () => {}] as const,
  });

describe('SettingsRows', () => {
  it('cycles a choice row through its options on activation', () => {
    const pref = reactivePref('kroma:test-rows-cycle', ['abc', 'azerty'], 'abc');
    show([
      choiceItem({
        id: 'kbd',
        level: 'device',
        label: 'keyboardLayout.title',
        icon: 'check',
        options: () => ['abc', 'azerty'] as const,
        valueLabel: () => 'keyboardLayout.title',
        useValue: () => useStoredPref(pref),
      }),
    ]);
    const row = screen.getByRole('button');
    fireEvent.click(row);
    expect(pref.get()).toBe('azerty');
    fireEvent.click(row);
    expect(pref.get()).toBe('abc');
  });

  it('hides a choice row with fewer than two options', () => {
    const pref = reactivePref('kroma:test-rows-single', ['abc'], 'abc');
    show([
      choiceItem({
        id: 'single',
        level: 'device',
        label: 'keyboardLayout.title',
        icon: 'check',
        options: () => ['abc'] as const,
        valueLabel: () => 'keyboardLayout.title',
        useValue: () => useStoredPref(pref),
      }),
    ]);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('opens a picker instead of cycling when a choice asks for a list', () => {
    const set = vi.fn();
    show([
      choiceItem({
        id: 'audioLanguage',
        level: 'account',
        label: 'account.audioLanguage',
        icon: 'check',
        pick: 'list',
        options: () => ['fr', 'en', 'sv'] as const,
        valueLabel: (value) => `lang.${value}` as const,
        useValue: () => ['fr', set] as const,
      }),
    ]);

    fireEvent.click(screen.getByRole('button', { name: /audio/i }));
    expect(set).not.toHaveBeenCalled();

    expect(screen.getByText('Swedish')).toBeTruthy();

    // The dialog's press guard would swallow this press.
    fireEvent.click(screen.getByRole('option', { name: 'Swedish' }));
    expect(set).toHaveBeenCalledWith('sv');
  });

  it('flips a toggle and says which way it is set', () => {
    const setToggle = vi.fn();
    show([
      toggleItem({
        id: 'crash',
        level: 'device',
        label: 'settings.crashReporting',
        icon: 'check',
        useValue: () => [false, setToggle] as const,
      }),
    ]);
    const toggle = screen.getByRole('switch');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    expect(setToggle).toHaveBeenCalledWith(true);
  });

  it('leaves out the setting of a feature the account does not have', () => {
    const clips = { ...perfHudToggle('clips', true), flag: 'previewClips' as const };
    const seenWith = (flags: FlagValues) => {
      const { unmount } = render(
        <FlagsProvider value={flags}>
          <I18nProvider locale="en">
            <SettingsRows items={[clips]} />
          </I18nProvider>
        </FlagsProvider>,
      );
      const rows = screen.queryAllByRole('switch').length;
      unmount();
      return rows;
    };

    expect([seenWith({ previewClips: false }), seenWith({ previewClips: true })]).toEqual([0, 1]);
  });

  it('skips unavailable items and falsy inline entries', () => {
    show([false, null, undefined, perfHudToggle('gated', false), perfHudToggle('shown', true)]);
    expect(screen.getAllByRole('switch')).toHaveLength(1);
  });
});
