// @vitest-environment jsdom

import { MediaItem } from '@kromatv/client/media';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { movie } from '#mobile/lib/downloads/media-item.fixture';

const app = vi.hoisted(() => ({ play: vi.fn(), push: vi.fn(), toggle: vi.fn() }));

vi.mock('expo-router', () => ({ useRouter: () => ({ push: app.push }) }));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/play.hook', () => ({ usePlay: () => ({ play: app.play }) }));
vi.mock('#mobile/lib/my-list.hook', () => ({
  useMyList: () => ({ inList: false, toggle: app.toggle }),
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    media: {
      artwork: { backdropFor: () => null, posterFor: () => null, showPosterFor: () => null },
    },
  }),
}));

const { HeroBillboard } = await import('./hero-billboard.component');

const heat = { type: 'movie', item: MediaItem.parse({ ...movie([]), year: 1995 }) } as const;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('the home billboard', () => {
  it('sets its note on a pill of its own, above the title', () => {
    render(<HeroBillboard entry={heat} note="Nouveau" />);

    const note = screen.getByText('Nouveau');
    const title = screen.getByText('Heat');

    expect(note.contains(title)).toBe(false);
    expect(note.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('draws no note when the server gave none', () => {
    render(<HeroBillboard entry={heat} />);

    expect(screen.getByText('Heat')).toBeTruthy();
    expect(screen.queryByText('Nouveau')).toBeNull();
  });

  it('plays a film straight from its Play button', () => {
    render(<HeroBillboard entry={heat} />);

    fireEvent.click(screen.getByText('player.play'));

    expect(app.play).toHaveBeenCalledWith('i1');
  });

  it('adds the title to the list from beside Play', () => {
    render(<HeroBillboard entry={heat} />);

    fireEvent.click(screen.getByRole('button', { name: 'nav.myList' }));

    expect(app.toggle).toHaveBeenCalledOnce();
  });
});
