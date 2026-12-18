// @vitest-environment jsdom

import { MediaItem } from '@kromatv/client/media';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode, Ref } from 'react';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

interface Held {
  rating: { reaction: string | null; choose: Mock };
  trailer: { label: string; open: Mock } | null;
  modules: Mock;
}

const held = vi.hoisted((): Held => ({
  rating: { reaction: null, choose: vi.fn() },
  trailer: null,
  modules: vi.fn(() => []),
}));
const list = vi.hoisted(() => ({ inList: false, toggle: vi.fn() }));
const router = vi.hoisted(() => ({ dismissTo: vi.fn() }));

vi.mock('@gorhom/bottom-sheet', async () => {
  const { useImperativeHandle, useState } = await import('react');
  function BottomSheetModal({
    ref,
    children,
  }: Readonly<{ ref: Ref<{ present(): void; dismiss(): void }>; children: ReactNode }>) {
    const [open, setOpen] = useState(false);
    useImperativeHandle(ref, () => ({
      present: () => setOpen(true),
      dismiss: () => setOpen(false),
    }));
    return open ? children : null;
  }
  return { BottomSheetModal };
});
vi.mock('#mobile/components/ui', () => ({
  SheetBody: ({ children }: Readonly<{ children: ReactNode }>) => children,
  SheetTitle: ({ children }: Readonly<{ children: ReactNode }>) => children,
  sheetChrome: () => ({}),
}));
vi.mock('expo-router', () => ({ useRouter: () => router }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/reaction.hook', () => ({ useReaction: () => held.rating }));
vi.mock('#mobile/lib/my-list.hook', () => ({ useMyList: () => list }));
vi.mock('#mobile/lib/use-trailer-link.hook', () => ({ useTrailerLink: () => held.trailer }));
vi.mock('#mobile/lib/module-entries.hook', () => ({ useModuleEntries: held.modules }));
vi.mock('#mobile/lib/downloads', () => ({
  useDownloads: () => ({
    stateFor: () => ({ status: 'none', progress: 0 }),
    canDownload: (item: MediaItem) => item.container !== '',
  }),
}));
vi.mock('#mobile/components/cast/cast-sheet.component', () => ({ CastSheet: () => null }));
vi.mock('@kromatv/ui', () => ({ useCast: () => ({ playOn: vi.fn() }) }));

const { DetailActions } = await import('./detail-actions.component');

function title(kind: 'movie' | 'episode', showId: string | null = null): MediaItem {
  return MediaItem.parse({
    id: 'itm_1',
    title: 'Dune',
    kind,
    year: null,
    library: 'lib',
    video: null,
    addedAt: '2026-01-01T00:00:00Z',
    metadata: null,
    showId,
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

function actions(
  item: MediaItem,
  watched: Readonly<{ on: boolean; toggle(): void }>,
  onReport: () => void = vi.fn(),
) {
  render(
    <DetailActions
      playLabel="Play"
      onPlay={vi.fn()}
      watched={watched.on}
      onToggleWatched={watched.toggle}
      onReport={onReport}
      item={item}
    />,
  );
}

function button(name: string | RegExp): HTMLElement {
  return screen.getByRole('button', { name });
}

function drawn(control: HTMLElement): string | undefined {
  const icon = control.querySelector('svg')?.getAttribute('class') ?? '';
  return /tabler-icon-([\w-]+)/.exec(icon)?.[1];
}

function rate(name: string) {
  fireEvent.click(button(/^content\.rate/));
  fireEvent.click(button(name));
}

beforeEach(() => {
  held.rating = { reaction: null, choose: vi.fn() };
  held.trailer = null;
  held.modules.mockReset().mockReturnValue([]);
  list.inList = false;
  list.toggle.mockClear();
  router.dismissTo.mockClear();
});

afterEach(cleanup);

describe('the rounds under a title', () => {
  it('rate a film with the reaction chosen', () => {
    actions(title('movie'), { on: false, toggle: vi.fn() });

    rate('content.love');

    expect(held.rating.choose).toHaveBeenCalledWith('love');
  });

  it('take the reaction back when the one held is chosen again', () => {
    held.rating.reaction = 'love';
    actions(title('movie'), { on: false, toggle: vi.fn() });

    rate('content.love');

    expect(held.rating.choose).toHaveBeenCalledWith(null);
  });

  it('wear the reaction held on the Rate round', () => {
    held.rating.reaction = 'not-for-me';

    actions(title('movie'), { on: false, toggle: vi.fn() });

    expect(drawn(button('content.rate: content.notInterested'))).toBe('thumb-down-filled');
  });

  it('offer nothing to rate on an episode', () => {
    actions(title('episode'), { on: false, toggle: vi.fn() });

    expect(screen.queryByRole('button', { name: /^content\.rate/ })).toBeNull();
  });

  it('put a film on My List when pressed, and fill the bookmark once it is', () => {
    list.inList = true;
    actions(title('movie'), { on: false, toggle: vi.fn() });

    fireEvent.click(button('nav.myList'));

    expect(list.toggle).toHaveBeenCalledOnce();
    expect(drawn(button('nav.myList'))).toBe('bookmark-filled');
  });

  it('open the trailer from its round when the title has one', () => {
    held.trailer = { label: 'trailer.watch', open: vi.fn() };
    actions(title('movie'), { on: false, toggle: vi.fn() });

    fireEvent.click(button('trailer.watch'));

    expect(held.trailer.open).toHaveBeenCalledOnce();
  });

  it('name each round under its icon, in order', () => {
    held.trailer = { label: 'trailer.watch', open: vi.fn() };

    actions(title('movie'), { on: false, toggle: vi.fn() });

    const names = screen.getAllByText(/^(nav\.myList|content\.rate|trailer\.watch|content\.more)$/);
    expect(names.map((name) => name.textContent)).toEqual([
      'nav.myList',
      'content.rate',
      'trailer.watch',
      'content.more',
    ]);
  });
});

describe('the download button', () => {
  it('is offered for a title with a file', () => {
    actions(title('movie'), { on: false, toggle: vi.fn() });

    expect(screen.queryByText('offline.download')).not.toBeNull();
  });

  it('is left out for a title known only by its card', () => {
    actions({ ...title('movie'), container: '' }, { on: false, toggle: vi.fn() });

    expect(screen.queryByText('offline.download')).toBeNull();
  });
});

describe('the rounds under an episode', () => {
  it('lead back to its series between My List and More', () => {
    actions(title('episode', 'show_1'), { on: false, toggle: vi.fn() });

    const names = screen.getAllByText(/^(nav\.myList|content\.openShow|content\.more)$/);
    expect(names.map((name) => name.textContent)).toEqual([
      'nav.myList',
      'content.openShow',
      'content.more',
    ]);
  });

  it('open the series of the episode', () => {
    actions(title('episode', 'show_1'), { on: false, toggle: vi.fn() });

    fireEvent.click(button('content.openShow'));

    expect(router.dismissTo).toHaveBeenCalledWith('/show/show_1');
  });

  it('offer no series to a film', () => {
    actions(title('movie'), { on: false, toggle: vi.fn() });

    expect(screen.queryByRole('button', { name: 'content.openShow' })).toBeNull();
  });
});

describe('the More sheet under a title', () => {
  it('holds Mark watched, Play on TV and Report', () => {
    actions(title('movie'), { on: false, toggle: vi.fn() });

    fireEvent.click(button('content.more'));

    expect(screen.getByText('content.markWatched')).toBeTruthy();
    expect(screen.getByText('cast.title')).toBeTruthy();
    expect(screen.getByText('report.action')).toBeTruthy();
  });

  it('skips the entries the page does not offer', () => {
    render(<DetailActions playLabel="Play" onPlay={vi.fn()} item={title('movie')} />);

    fireEvent.click(button('content.more'));

    expect(screen.getByText('cast.title')).toBeTruthy();
    expect(screen.queryByText('content.markWatched')).toBeNull();
    expect(screen.queryByText('report.action')).toBeNull();
  });

  it('marks a film watched, then closes', () => {
    const toggle = vi.fn();
    actions(title('movie'), { on: false, toggle });
    fireEvent.click(button('content.more'));

    fireEvent.click(screen.getByText('content.markWatched'));

    expect(toggle).toHaveBeenCalledOnce();
    expect(screen.queryByText('cast.title')).toBeNull();
  });

  it('adds what the modules offer on an episode after Report', () => {
    held.modules.mockReturnValue([
      { key: 'module:tv.kroma.notes:scene', icon: 'pin', label: 'Scene', onSelect: vi.fn() },
    ]);
    actions(title('episode'), { on: false, toggle: vi.fn() });

    fireEvent.click(button('content.more'));

    expect(held.modules).toHaveBeenCalledWith('episode', 'itm_1');
    const rows = screen.getAllByRole('button').map((row) => row.textContent);
    expect(rows.slice(-2)).toEqual(['report.action', 'Scene']);
  });

  it('offers to mark a watched film unwatched', () => {
    actions(title('movie'), { on: true, toggle: vi.fn() });

    fireEvent.click(button('content.more'));

    expect(screen.getByText('content.markUnwatched')).toBeTruthy();
  });

  it('sends the viewer to report the film', () => {
    const report = vi.fn();
    actions(title('movie'), { on: false, toggle: vi.fn() }, report);
    fireEvent.click(button('content.more'));

    fireEvent.click(screen.getByText('report.action'));

    expect(report).toHaveBeenCalledOnce();
  });
});
