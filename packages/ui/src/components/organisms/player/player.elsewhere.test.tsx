// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '#ui/services/i18n';
import { Player } from './player.component';
import { fakeController } from './player.fixture';
import { type PlayerController, WEB_FLAGS } from './types';

afterEach(cleanup);

function airPlayer(
  over: { controller?: PlayerController; onAirPlay?: () => void },
  children?: ReactNode,
) {
  return (
    <I18nProvider locale="en">
      <Player.Root
        controller={over.controller ?? fakeController()}
        flags={{ ...WEB_FLAGS, airplay: true }}
        title="Blade Runner 2049"
        onAirPlay={over.onAirPlay}
        onClose={() => {}}
      >
        <Player.Media>
          <video>
            <track kind="captions" />
          </video>
        </Player.Media>
        {children}
      </Player.Root>
    </I18nProvider>
  );
}

describe('<Player.Root> with AirPlay on', () => {
  it('runs `onAirPlay` from the press on its circle', () => {
    const onAirPlay = vi.fn();
    render(airPlayer({ onAirPlay }));

    fireEvent.click(screen.getByLabelText('AirPlay'));

    expect(onAirPlay).toHaveBeenCalledTimes(1);
  });
});

describe('<Player.Elsewhere>, while the picture plays on another screen', () => {
  it('covers the picture and leaves the chrome live: OK still plays', () => {
    const controller = fakeController();
    const togglePlay = vi.spyOn(controller, 'togglePlay');
    render(airPlayer({ controller }, <Player.Elsewhere>Playing on AirPlay</Player.Elsewhere>));

    fireEvent.keyDown(document, { key: 'Enter' });

    expect(screen.getByText('Playing on AirPlay').closest('#kroma-player-stage')).not.toBeNull();
    expect(togglePlay).toHaveBeenCalledTimes(1);
  });
});
