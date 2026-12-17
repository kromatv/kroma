// @vitest-environment jsdom

import type { Translate } from '@kromatv/i18n';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mediaItem } from '#tv/shared/media.fixtures';

const openShow = vi.hoisted(() => vi.fn());

vi.mock('#tv/features/catalog/use-title-targets.hook', () => ({ useOpenShow: () => openShow }));

const { SeriesButton, titleOverline } =
  await import('#tv/features/catalog/detail/series-button.component');

const inputHost = createInputTestHost();
const t: Translate = (key: string, _vars?: unknown) => key;
const FILM = mediaItem({ id: 'm1', title: 'Dune' });
const DUNDIES = mediaItem({
  id: 'e1',
  kind: 'episode',
  title: 'The Dundies',
  showId: 'show_1',
  showTitle: 'The Office',
  season: 2,
  episode: 1,
});

afterEach(() => {
  cleanup();
  inputHost.clearPressGuard();
  openShow.mockClear();
});

describe('the line over a title page name', () => {
  it('says Film over a film', () => {
    expect(titleOverline(t, FILM, null)).toBe('content.film');
  });

  it('names the series and the number over an episode', () => {
    expect(titleOverline(t, DUNDIES, DUNDIES)).toBe('The Office · S02E01');
  });

  it('keeps what it knows of an episode outside any series', () => {
    const loose = mediaItem({ kind: 'episode', season: 1, episode: 3 });

    expect(titleOverline(t, loose, loose)).toBe('S01E03');
  });

  it('stays empty over an episode until its full item arrives', () => {
    expect(titleOverline(t, DUNDIES, null)).toBe('');
  });
});

describe('the series button', () => {
  it('opens the series of the episode', () => {
    inputHost.render(onScreen(<SeriesButton item={DUNDIES} />));

    fireEvent.click(screen.getByRole('button', { name: 'Go to series' }));

    expect(openShow).toHaveBeenCalledWith('show_1');
  });

  it('is not drawn on a film', () => {
    inputHost.render(onScreen(<SeriesButton item={FILM} />));

    expect(screen.queryByRole('button')).toBeNull();
  });
});
