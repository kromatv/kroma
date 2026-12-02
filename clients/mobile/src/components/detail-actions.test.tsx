// @vitest-environment jsdom

import { MediaItem } from '@kromatv/client/media';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const marks = vi.hoisted(() => ({ refused: false, toggle: vi.fn() }));
const list = vi.hoisted(() => ({ inList: false, toggle: vi.fn() }));

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/not-interested.hook', () => ({ useNotInterested: () => marks }));
vi.mock('#mobile/lib/my-list.hook', () => ({ useMyList: () => list }));
vi.mock('#mobile/lib/use-trailer-link.hook', () => ({ useTrailerLink: () => null }));
vi.mock('#mobile/lib/downloads', () => ({
  useDownloads: () => ({ stateFor: () => ({ status: 'none', progress: 0 }) }),
}));
vi.mock('#mobile/components/cast/cast-sheet.component', () => ({ CastSheet: () => null }));
vi.mock('@kromatv/ui', () => ({ useCast: () => ({ playOn: vi.fn() }) }));

const { DetailActions } = await import('./detail-actions.component');

function title(kind: 'movie' | 'episode'): MediaItem {
  return MediaItem.parse({
    id: 'itm_1',
    title: 'Dune',
    kind,
    year: null,
    library: 'lib',
    video: null,
    addedAt: '2026-01-01T00:00:00Z',
    metadata: null,
    showId: null,
    showTitle: null,
    season: null,
    episode: null,
    episodeEnd: null,
    episodeTitle: null,
    container: 'mkv',
    durationMs: null,
    relPath: null,
    audio: null,
    audioTracks: [],
    subtitles: [],
    files: [],
  });
}

function actions(item: MediaItem, watched: Readonly<{ on: boolean; toggle(): void }>) {
  render(
    <DetailActions
      playLabel="Play"
      onPlay={vi.fn()}
      watched={watched.on}
      onToggleWatched={watched.toggle}
      item={item}
    />,
  );
}

function toggleNamed(label: string): HTMLElement {
  const button = screen.getByText(label).closest('[role="button"]');
  if (!(button instanceof HTMLElement)) {
    throw new Error(`no button holds ${label}`);
  }
  return button;
}

function drawn(button: HTMLElement): string | undefined {
  const icon = button.querySelector('svg')?.getAttribute('class') ?? '';
  return /tabler-icon-([\w-]+)/.exec(icon)?.[1];
}

beforeEach(() => {
  marks.refused = false;
  marks.toggle.mockClear();
  list.inList = false;
  list.toggle.mockClear();
});

afterEach(cleanup);

describe('the small toggles under a title', () => {
  it('turn a film down when pressed', () => {
    actions(title('movie'), { on: false, toggle: vi.fn() });

    fireEvent.click(toggleNamed('content.notInterested'));

    expect(marks.toggle).toHaveBeenCalledOnce();
  });

  it('fill the thumb of a film turned down', () => {
    marks.refused = true;

    actions(title('movie'), { on: false, toggle: vi.fn() });

    expect(drawn(toggleNamed('content.notInterested'))).toBe('thumb-down-filled');
  });

  it('offer nothing to turn down on an episode', () => {
    actions(title('episode'), { on: false, toggle: vi.fn() });

    expect(screen.queryByText('content.notInterested')).toBeNull();
  });

  it('put a film on My List when pressed, and fill the bookmark once it is', () => {
    list.inList = true;
    actions(title('movie'), { on: false, toggle: vi.fn() });

    fireEvent.click(toggleNamed('nav.myList'));

    expect(list.toggle).toHaveBeenCalledOnce();
    expect(drawn(toggleNamed('nav.myList'))).toBe('bookmark-filled');
  });

  it('mark a film watched when pressed, and fill the eye once it is', () => {
    const toggle = vi.fn();
    actions(title('movie'), { on: true, toggle });

    fireEvent.click(toggleNamed('content.watched'));

    expect(toggle).toHaveBeenCalledOnce();
    expect(drawn(toggleNamed('content.watched'))).toBe('eye-check');
  });
});
