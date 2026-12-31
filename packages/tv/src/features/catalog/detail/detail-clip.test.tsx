import { UserId } from '@kromatv/client/accounts';
import { FlagsProvider } from '@kromatv/core/react';
import { PreviewClipsProvider } from '@kromatv/ui';
import { act, fireEvent, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { catalogClient, openCatalog } from '#tv/features/catalog/catalog-stage.fixture';
import { TvMovieDetail } from '#tv/features/catalog/tv-movie-detail.component';
import { TvShowDetail } from '#tv/features/catalog/tv-show-detail.component';
import { mediaCard, mediaItem, show } from '#tv/shared/media.fixtures';

vi.mock('#tv/shared/providers/watched.component', () => ({
  useWatched: () => ({ has: () => false, toggle: () => undefined }),
}));
vi.mock('#tv/shared/providers/mylist.component', () => ({
  useMyList: () => ({ has: () => false, toggle: () => undefined }),
}));
vi.mock('#tv/shared/providers/reactions', () => ({
  useReactions: () => ({ of: () => null, set: () => undefined }),
}));

const media = HTMLMediaElement.prototype;
const ADA = { id: UserId.parse('ada'), audioLanguage: 'fr' };
const DUNE = mediaCard({ id: 'm1', title: 'Dune' });
const SILO = show({ id: 's1', title: 'Silo' });

beforeEach(() => {
  vi.spyOn(media, 'play').mockResolvedValue();
  vi.spyOn(media, 'pause').mockImplementation(() => {});
  vi.spyOn(media, 'load').mockImplementation(() => {});
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});

const client = catalogClient({
  media: {
    item: async () => mediaItem({ id: 'm1', title: 'Dune' }),
    show: async () => ({ show: SILO, seasons: [] }),
    aiSuggest: () => Promise.reject(new Error('none')),
    previewUrl: (id, choice) => `film:${id}?${JSON.stringify(choice)}`,
    showPreviewUrl: (id) => `show:${id}`,
  },
});

const clipped = (Page: () => ReactNode) => () => (
  <FlagsProvider value={{ previewClips: true }}>
    <PreviewClipsProvider user={ADA} av1 first="sound">
      <Page />
    </PreviewClipsProvider>
  </FlagsProvider>
);

const screens = { movie: clipped(TvMovieDetail), show: clipped(TvShowDetail) };

const clip = () => document.querySelector('video');
const called = () =>
  vi.waitFor(() => expect(clip()?.getAttribute('src')).toBeTruthy(), { timeout: 4000 });

function scrollFrom(control: Element | null): void {
  for (let at = control; at; at = at.parentElement) {
    at.scrollTop = 300;
    fireEvent.scroll(at);
  }
}

describe('the clip over the backdrop of a title page', () => {
  it('plays with its sound, in the language of the profile and the lighter format', async () => {
    await openCatalog({ screens, client }, (nav) => nav.go('movie', { item: DUNE }));
    await called();

    expect(clip()?.getAttribute('src')).toBe('film:m1?{"av1":true,"audio":"fr","quiet":true}');
    expect(clip()?.muted).toBe(false);
  });

  it('is the one of the series on its page', async () => {
    await openCatalog({ screens, client }, (nav) => nav.go('show', { show: SILO }));
    await called();

    expect(clip()?.getAttribute('src')).toBe('show:s1');
  });

  it('gives the backdrop back once the page is scrolled', async () => {
    await openCatalog({ screens, client }, (nav) => nav.go('movie', { item: DUNE }));
    await called();
    const film = clip();
    if (film) {
      fireEvent.playing(film);
    }
    const lit = film?.parentElement?.style.opacity;

    scrollFrom(screen.getByRole('button', { name: 'Play' }));
    await act(() => new Promise((resolve) => setTimeout(resolve, 60)));

    expect([lit, film?.parentElement?.style.opacity]).toEqual(['1', '0']);
  });
});
