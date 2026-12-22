// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { film } from './television.fixture';

const art = vi.hoisted((): { backdrop: string | null; poster: string | null } => ({
  backdrop: null,
  poster: null,
}));

vi.mock('expo-image', () => ({
  Image: ({ source }: Readonly<{ source: { uri: string } }>) => <img src={source.uri} alt="art" />,
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    media: { artwork: { backdropFor: () => art.backdrop, posterFor: () => art.poster } },
  }),
}));

const { RemoteArtwork } = await import('./remote-artwork.component');

const drawn = () => screen.queryByRole('img')?.getAttribute('src');

afterEach(() => {
  cleanup();
  Object.assign(art, { backdrop: null, poster: null });
});

describe('RemoteArtwork', () => {
  it('shows the scene of what plays under its name', () => {
    Object.assign(art, { backdrop: 'https://kroma.test/scene.jpg', poster: '/poster.jpg' });

    render(<RemoteArtwork item={film()} />);

    expect(drawn()).toContain('/scene.jpg');
    expect(screen.getByText('Dune')).toBeTruthy();
  });

  it('shows the poster of a title that has no scene', () => {
    art.poster = 'https://kroma.test/poster.jpg';

    render(<RemoteArtwork item={film({ matched: 'Dune: Part One' })} />);

    expect(drawn()).toContain('/poster.jpg');
    expect(screen.getByText('Dune: Part One')).toBeTruthy();
  });

  it('names the show of an episode', () => {
    render(<RemoteArtwork item={film({ showTitle: 'Arrakis' })} />);

    expect(screen.getByText('Arrakis')).toBeTruthy();
  });

  it('draws a television while nothing plays', () => {
    render(<RemoteArtwork />);

    expect(drawn()).toBeUndefined();
    expect(document.querySelector('.tabler-icon-device-tv')).toBeTruthy();
  });
});
