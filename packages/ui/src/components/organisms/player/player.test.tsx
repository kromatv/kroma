// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import type { View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { declared } from '#ui/testing';
import { PLAYER_ROOT_ID } from './hooks/use-idle-cursor.hook';
import { DEFAULT_SUB_APPEARANCE } from './lib/subtitle-appearance';
import { Player } from './player.component';
import { fakeController } from './player.fixture';
import { NO_GEN } from './player.fixtures';
import { media, NO_UP_NEXT, player } from './player-screen.fixture';

afterEach(cleanup);

function ground() {
  const root = document.getElementById(PLAYER_ROOT_ID);
  return root && declared(root, 'background-color');
}

describe('<Player> as a compound', () => {
  it('is a namespace object whose bare name renders nothing', () => {
    expect(typeof Player).toBe('object');
    expect(Object.keys(Player).sort()).toEqual([
      'Actions',
      'Credits',
      'Elsewhere',
      'Media',
      'Panel',
      'PostPlay',
      'Report',
      'Resume',
      'Root',
      'SkipIntro',
      'Subtitle',
      'Subtitles',
      'Title',
      'Transport',
      'UpNext',
      'Warning',
    ]);
  });

  it('mounts the media inside the stage, which is what sizes a browser surface', () => {
    render(player(media));
    const surface = screen.getByTestId('surface');
    expect(surface.closest('#kroma-player-stage')).not.toBeNull();
  });

  it('draws <Player.Actions> in the top bar', () => {
    render(
      player([
        media,
        <Player.Actions key="actions">
          <button type="button">Play on TV</button>
        </Player.Actions>,
      ]),
    );
    expect(screen.getByText('Play on TV')).toBeTruthy();
  });

  it('draws the line under the title, and the warning beside it', () => {
    render(
      player([
        media,
        <Player.Subtitle key="subtitle">2017</Player.Subtitle>,
        <Player.Warning key="warning">Transcoding</Player.Warning>,
      ]),
    );

    expect(screen.getByText('2017')).toBeTruthy();
    expect(screen.getByText('Transcoding')).toBeTruthy();
  });

  it('paints no ground over a picture the hardware draws behind the page', () => {
    const { rerender } = render(player(media));
    const inPage = ground();

    rerender(player(media, { controller: fakeController({ surface: 'avplay' }) }));

    expect([inPage, ground()]).toEqual(['rgb(0, 0, 0)', 'rgba(0, 0, 0, 0)']);
  });

  it('gives the two sliders of the chrome a name and the value they hold', () => {
    render(player(media));
    const seek = screen.getByLabelText('Seek bar');
    expect(seek.getAttribute('role')).toBe('slider');
    expect(seek.getAttribute('aria-valuenow')).toBe('164');
    expect(seek.getAttribute('aria-valuemax')).toBe('9840');

    const volume = screen.getByRole('slider', { name: 'Volume' });
    expect(volume.getAttribute('aria-valuenow')).toBe('70');
    expect(volume.getAttribute('aria-valuetext')).toBe('70%');
  });

  it('draws a child that is no part of its own over the chrome', () => {
    render(player([media, <div key="toast">Resume at 12:04</div>]));
    expect(screen.getByText('Resume at 12:04')).toBeTruthy();
  });

  it('hands its own root node to `ref`, which is what the web client puts into fullscreen', () => {
    const ref = createRef<View>();
    render(player(media, { ref }));
    expect(ref.current).toBeTruthy();
  });

  it('refuses a part used outside the Root', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Player.Media>{null}</Player.Media>)).toThrow('<Player.Media>');
    quiet.mockRestore();
  });

  // A setting is never rendered while it is a child of the Root: `sortSlots`
  // takes its props and the Root draws that region itself. Outside one it IS
  // rendered, which is the only time its guard can fire, and the only way to
  // find out it was written somewhere it does nothing.
  it.each([
    ['Title', <Player.Title key="t">x</Player.Title>],
    ['Subtitle', <Player.Subtitle key="s">x</Player.Subtitle>],
    ['Warning', <Player.Warning key="w">x</Player.Warning>],
    ['Actions', <Player.Actions key="a">x</Player.Actions>],
    ['Panel', <Player.Panel key="p">x</Player.Panel>],
    ['Transport', <Player.Transport key="tr" tileAt={() => null} />],
    ['UpNext', <Player.UpNext key="u" data={NO_UP_NEXT} />],
    ['Credits', <Player.Credits key="c" />],
    ['PostPlay', <Player.PostPlay key="pp" item={null} />],
    ['SkipIntro', <Player.SkipIntro key="si" onSkip={() => {}} />],
    [
      'Subtitles',
      <Player.Subtitles
        key="su"
        appearance={DEFAULT_SUB_APPEARANCE}
        onAppearanceChange={() => {}}
        gen={NO_GEN}
      />,
    ],
    ['Resume', <Player.Resume key="re" at={90} />],
    ['Report', <Player.Report key="r" onReport={async () => {}} />],
  ])('refuses <Player.%s> outside the Root', (name, element) => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(element)).toThrow(`<Player.${name}>`);

    quiet.mockRestore();
  });

  // Only a DIRECT child takes its slot. A setting wrapped in anything is missed
  // by `sortSlots`, so React renders it where it was written, where it draws
  // nothing: the region it was meant to configure never appears, and the misuse
  // is silent rather than loud.
  it('draws nothing for a setting that is not a direct child', () => {
    render(
      player(
        <div key="wrapped">
          <Player.Transport tileAt={() => null} />
          <Player.UpNext data={NO_UP_NEXT} />
          <Player.Credits />
          <Player.PostPlay item={null} />
          <Player.SkipIntro onSkip={() => {}} />
          <Player.Resume at={90} />
          <Player.Subtitles
            appearance={DEFAULT_SUB_APPEARANCE}
            onAppearanceChange={() => {}}
            gen={NO_GEN}
          />
          <Player.Report onReport={async () => {}} />
        </div>,
      ),
    );

    expect(screen.queryByTestId('surface')).toBeNull();
  });
});

describe('<Player> with a title that will not play', () => {
  const loading = { ...fakeController(), waiting: true, ready: false };
  const REASON = 'This video is too big for this device';

  it('prints the reason across the picture instead of spinning at it', () => {
    render(
      player(media, {
        controller: { ...loading, error: REASON, errorHint: 'Try it on another one.' },
      }),
    );

    expect(screen.getByText(REASON)).toBeTruthy();
    expect(screen.getByText('Try it on another one.')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('still spins for a title that is merely slow to arrive', async () => {
    render(player(media, { controller: loading }));

    expect(await screen.findByRole('progressbar')).toBeTruthy();
  });
});

describe('<Player.Root> says why it was closed', () => {
  it('reports the chrome`s own back control as `close`', () => {
    const onClose = vi.fn();
    render(player(media, { onClose }));
    fireEvent.click(screen.getByLabelText('Back'));
    expect(onClose).toHaveBeenCalledWith({ reason: 'close' });
  });

  it('puts the chrome away on the first Back, which a browser shell sends as Escape', () => {
    const onClose = vi.fn();
    render(player(media, { onClose }));

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(onClose).not.toHaveBeenCalled();
  });

  it('takes the pointer away with the chrome, and not before', () => {
    render(player(media));
    const before = document.getElementById('kroma-player-idle-cursor');

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(before).toBeNull();
    expect(document.getElementById('kroma-player-idle-cursor')).not.toBeNull();
  });

  it('reports the Back that finds no chrome left to put away as `back`', () => {
    const onClose = vi.fn();
    render(player(media, { onClose }));
    fireEvent.keyDown(window, { key: 'Escape' });

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledWith({ reason: 'back' });
  });
});
