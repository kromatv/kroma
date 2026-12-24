// @vitest-environment jsdom

import type { VideoTrack } from '@kromatv/client/media';
import { declared, windowWidth } from '@kromatv/ui/testing';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  heldFilm,
  heldShow,
  showOnTitlePage,
  titleServer,
  wantedFilm,
  wantedShow,
} from '#web/features/catalog/detail/title-stage.fixture';
import { press } from '#web/shared/lib/providers/page-stage.fixture';
import { ReportDialog } from '#web/features/catalog/detail/report-dialog.component';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import { TitleHero } from './title-hero.component';

const UHD: VideoTrack = { codec: 'hevc', width: 3840, height: 2160, hdr: true, bitDepth: 10 };

const onPlay = vi.fn();
const onRequest = vi.fn();

const show = (view: TitleView, { busy = false } = {}) =>
  showOnTitlePage(
    <>
      <TitleHero
        view={view}
        busy={busy}
        onPlay={onPlay}
        onRequest={onRequest}
        together={() => null}
      />
      <ReportDialog />
    </>,
  );

const clamp = () => declared(screen.getByText('Paul travels.'), '-webkit-line-clamp');

const poster = () => document.querySelector('img[src*="poster"]');

beforeAll(() => import('#web/features/catalog/detail/report/report-panel.component'));
beforeEach(() => {
  vi.clearAllMocks();
  titleServer();
});

afterEach(() => {
  cleanup();
  windowWidth(0);
});

describe('what the title is', () => {
  it('reads its rating, who it is for and how good its picture is', async () => {
    await show(
      heldFilm({
        rating: 8.13,
        ageRating: { label: '12', country: 'FR', borrowed: false },
        video: UHD,
      }),
    );

    for (const fact of ['8.1★', '12', '4K', 'HDR', 'H.265']) {
      expect(screen.getByText(fact)).toBeTruthy();
    }
  });

  it('shows no rating while nobody has rated it', async () => {
    await show(heldFilm({ rating: 0 }));

    expect(screen.queryByText(/★/)).toBeNull();
  });

  it('warns when the dialogue on disk is hard to hear', async () => {
    const quiet = mediaItem({
      audioAnalysis: { lufsI: -27, lra: 14, truePeak: -1, verdict: 'quietDialog' },
    });

    await show(heldFilm({ playable: quiet }));

    expect(screen.getByText('Quiet dialogue')).toBeTruthy();
  });

  it('tells its story', async () => {
    await show(wantedFilm({ tagline: 'Fear is the mind-killer', overview: 'Paul travels.' }));

    expect(screen.getByText('Fear is the mind-killer')).toBeTruthy();
    expect(screen.getByText('Paul travels.')).toBeTruthy();
  });

  it('cuts a long story short on a phone only', async () => {
    windowWidth(390);
    await show(wantedFilm({ overview: 'Paul travels.' }));
    const onPhone = clamp();
    cleanup();
    windowWidth(1440);
    await show(wantedFilm({ overview: 'Paul travels.' }));

    expect(onPhone).toBe('4');
    expect(clamp()).toBeNull();
  });

  it('leads to the other works of each director', async () => {
    await show(
      wantedFilm({
        directors: [
          { name: 'Denis Villeneuve', job: 'Director' },
          { name: 'Joel Coen', job: 'Director' },
        ],
      }),
    );

    expect(screen.getByText(/Directed by/)).toBeTruthy();
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/people/denis-villeneuve',
      '/people/joel-coen',
    ]);
  });

  it('names the tracks of a title on disk only', async () => {
    await show(heldFilm());
    const onDisk = screen.queryByText('Subtitles');
    cleanup();
    await show(wantedFilm());

    expect(onDisk).toBeTruthy();
    expect(screen.queryByText('Subtitles')).toBeNull();
  });

  it('shows the poster beside the text, except on a phone', async () => {
    windowWidth(1440);
    await show(heldFilm({ poster: '/poster.jpg' }));
    const wide = poster();
    cleanup();
    windowWidth(390);
    await show(heldFilm({ poster: '/poster.jpg' }));

    expect(wide).toBeTruthy();
    expect(poster()).toBeNull();
  });
});

describe('Play', () => {
  it('starts the title on disk', async () => {
    await show(heldFilm());

    await press('Play');

    expect(onPlay).toHaveBeenCalledWith('it1');
  });

  it('names the episode a show goes on with', async () => {
    await show(heldShow({ playLabel: 'Resume S1E1' }));

    await press('Resume S1E1');

    expect(onPlay).toHaveBeenCalledWith('s1e1');
  });

  it('comes with a word on why this browser cannot play the file as it is', async () => {
    await show(heldFilm({ playable: mediaItem({ video: UHD }) }));

    expect(screen.getByText(/H\.265/)).toBeTruthy();
  });
});

describe('a title not on disk', () => {
  it.each([
    ['Request', wantedFilm()],
    ['Request series', wantedShow()],
    ['Request', wantedFilm({ requestStatus: 'denied' })],
  ])('can be asked for with %s', async (label, view) => {
    await show(view);

    await press(label);

    expect(onRequest).toHaveBeenCalledOnce();
  });

  it('is not asked for twice while the server answers', async () => {
    await show(wantedFilm(), { busy: true });

    await press('Request');

    expect(onRequest).not.toHaveBeenCalled();
  });

  it('says how far its request is', async () => {
    await show(wantedFilm({ requestStatus: 'downloading', requestProgress: 0.4 }));

    expect(screen.getByText(/40%/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Request' })).toBeNull();
  });

  it('offers nothing to a viewer who may not ask for titles', async () => {
    await show(wantedFilm({ canRequest: false }));

    expect(screen.queryByRole('button', { name: 'Request' })).toBeNull();
  });
});

describe('the other controls', () => {
  it('put the title on the list of the viewer, and take it off', async () => {
    const asked = titleServer();
    await show(heldFilm());

    await press('Add to my list');
    await press('Remove from my list');

    expect(asked.map((one) => one.call)).toEqual(
      expect.arrayContaining(['PUT /my-list/it1', 'DELETE /my-list/it1']),
    );
  });

  it('list a title not on disk under its TMDB id', async () => {
    const asked = titleServer();
    await show(wantedFilm());

    await press('Add to my list');

    expect(asked.map((one) => one.call)).toContain('PUT /my-list/tmdb%3A438631');
  });

  it('list nothing for a title with no id at all', async () => {
    await show(wantedFilm({ tmdbId: null }));

    expect(screen.queryByRole('button', { name: 'Add to my list' })).toBeNull();
  });

  it('mark the title watched', async () => {
    const asked = titleServer();
    await show(heldFilm());

    await press('More actions');
    await press('Mark as watched', 'menuitem');

    expect(asked.map((one) => one.call)).toContain('PUT /watched/it1');
  });

  it('report a problem with a title on disk', async () => {
    await show(heldFilm());

    await press('More actions');
    await press('Report a problem', 'menuitem');

    expect(await screen.findByRole('dialog', { name: 'Dune' })).toBeTruthy();
  });

  it('report nothing about a title not on disk', async () => {
    await show(wantedFilm());

    await press('More actions');

    expect(screen.queryByRole('menuitem', { name: 'Report a problem' })).toBeNull();
  });
});

describe('the theme of a show', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue(undefined);
  });

  it('can be silenced, and heard again', async () => {
    await show(heldShow({ themeUrl: '/theme.mp3' }));

    await press('Mute theme music');
    const muted = screen.queryByRole('button', { name: 'Play theme music' });
    await press('Play theme music');

    expect(muted).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mute theme music' })).toBeTruthy();
  });

  it('has no control when there is none', async () => {
    await show(heldShow());

    expect(screen.queryByRole('button', { name: /theme/ })).toBeNull();
  });
});
