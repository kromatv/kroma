// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '#ui/services/i18n';
import { Player } from './player.component';
import { fakeController } from './player.fixture';
import { type PlayerController, WEB_FLAGS } from './types';

afterEach(cleanup);

function castingPlayer(
  over: { controller?: PlayerController; onCast?: () => void },
  children?: ReactNode,
) {
  return (
    <I18nProvider locale="en">
      <Player.Root
        controller={over.controller ?? fakeController()}
        flags={{ ...WEB_FLAGS, cast: true }}
        title="Blade Runner 2049"
        onCast={over.onCast}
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

describe('<Player.Root> with a screen to cast to', () => {
  it('runs `onCast` inside the press on its one circle', () => {
    const onCast = vi.fn();
    render(castingPlayer({ onCast }));

    fireEvent.click(screen.getByLabelText('Move to TV'));

    expect(onCast).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText('AirPlay')).toBeNull();
  });
});

describe('<Player.Elsewhere>, while the picture plays on another screen', () => {
  it('covers the picture and leaves the chrome live: OK still plays', () => {
    const controller = fakeController();
    const togglePlay = vi.spyOn(controller, 'togglePlay');
    render(castingPlayer({ controller }, <Player.Elsewhere>Playing on AirPlay</Player.Elsewhere>));

    fireEvent.keyDown(document, { key: 'Enter' });

    expect(screen.getByText('Playing on AirPlay').closest('#kroma-player-stage')).not.toBeNull();
    expect(togglePlay).toHaveBeenCalledTimes(1);
  });
});
