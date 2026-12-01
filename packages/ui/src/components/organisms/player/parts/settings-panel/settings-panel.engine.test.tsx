// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlayerController } from '#ui/components/organisms/player/types';
import { I18nProvider } from '#ui/services/i18n';
import { SettingsPanel } from './settings-panel.component';
import { APPEARANCE, controller, GEN } from './settings-panel.fixture';

afterEach(cleanup);

const ENGINES = [
  { id: 'html', label: 'Browser' },
  { id: 'avplay', label: 'AVPlay' },
];

function enginePicker(over: Partial<PlayerController>) {
  const player: PlayerController = { ...controller(), ...over };
  render(
    <I18nProvider locale="en">
      <SettingsPanel
        controller={player}
        tileAt={() => null}
        initialView="engine"
        appearance={APPEARANCE}
        onAppearanceChange={vi.fn()}
        statsOn={false}
        onToggleStats={vi.fn()}
        subtitleGen={GEN}
        onClose={vi.fn()}
      />
    </I18nProvider>,
  );
}

describe('the playback engine picker in the player settings', () => {
  it('lists each engine and marks the one playing', () => {
    enginePicker({ engines: ENGINES, engineId: 'avplay', setEngine: vi.fn() });

    expect(screen.getByLabelText('AVPlay').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByLabelText('Browser').getAttribute('aria-selected')).toBe('false');
  });

  it('switches to the engine picked', () => {
    const setEngine = vi.fn();
    enginePicker({ engines: ENGINES, setEngine });

    fireEvent.click(screen.getByLabelText('Browser'));

    expect(setEngine).toHaveBeenCalledWith('html');
  });

  it('lets a pick go where the player cannot switch engines', () => {
    enginePicker({ engines: ENGINES });

    expect(() => fireEvent.click(screen.getByLabelText('Browser'))).not.toThrow();
  });

  it('draws no picker for a player with one engine', () => {
    enginePicker({});

    expect(screen.queryByLabelText('Browser')).toBeNull();
  });
});
