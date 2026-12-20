// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlayerController } from '#ui/components/organisms/player/types';
import { I18nProvider } from '#ui/services/i18n';
import { SettingsPanel } from './settings-panel.component';
import { APPEARANCE, controller, GEN } from './settings-panel.fixture';

afterEach(cleanup);

function settings(over: Partial<PlayerController>) {
  render(
    <I18nProvider locale="en">
      <SettingsPanel
        controller={{ ...controller(), ...over }}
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

describe('the speed row in the player settings', () => {
  it('shows where the player can change its rate', () => {
    settings({ rateSupported: true });

    expect(screen.getByLabelText('Speed')).toBeTruthy();
  });

  it('shows where the player does not say', () => {
    settings({});

    expect(screen.getByLabelText('Speed')).toBeTruthy();
  });

  it('hides where the player cannot change its rate', () => {
    settings({ rateSupported: false });

    expect(screen.queryByLabelText('Speed')).toBeNull();
  });
});
